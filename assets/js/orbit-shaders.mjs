import { EARTH_RADIUS } from "./maneuvers.mjs";
import { SHADES } from "./orbit-craft.mjs";

// Air thins out with height. Scattering and absorption are per 1,000 km, for red, green, and blue.
export const AIR = { top: 100, rayleigh: [6.6, 15.4, 31.8], dust: 2, dustLoss: 2.2, ozone: [0.39, 1.13, 0.05] };

const list = (numbers) => `vec3(${numbers.map((n) => n.toFixed(3)).join(", ")})`;

// Light is measured so that a white wall facing the Sun is 1. Distances are in Earth radii unless noted.
const shared = `#version 300 es
precision highp float;
precision highp sampler2D;
const float PI = 3.14159265;
const float KM = ${EARTH_RADIUS.toFixed(1)};
const float TOP = 1. + ${AIR.top.toFixed(1)} / KM;
uniform vec3 uEye, uRight, uUp, uForward, uSun;
uniform vec2 uLens;
uniform float uExposure;

// Distances to where a ray enters and leaves a sphere around Earth's center. Both are -1 when it misses.
vec2 sphere(vec3 from, vec3 ray, float radius) {
  float along = dot(from, ray);
  float inside = radius * radius - dot(from, from) + along * along;
  return inside < 0. ? vec2(-1.) : vec2(-along - sqrt(inside), -along + sqrt(inside));
}

// Roll off the highlights the way film does, then encode for the screen.
vec3 film(vec3 light) {
  light *= uExposure;
  light = clamp(light * (2.51 * light + .03) / (light * (2.43 * light + .59) + .14), 0., 1.);
  return mix(12.92 * light, 1.055 * pow(light, vec3(1. / 2.4)) - .055, step(.0031308, light));
}
`;

const earthMaps = `
uniform sampler2D uGround, uClouds;
uniform float uTurn;
vec2 place(vec3 up) {
  return vec2(fract(atan(up.y, up.x) / (2. * PI) + uTurn + .5), .5 - asin(clamp(up.z, -1., 1.)) / PI);
}
`;

export const wholeScreen = `${shared}
out vec2 vPoint;
void main() {
  vPoint = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  gl_Position = vec4(vPoint, 0., 1.);
}`;

export const world = `${shared}${earthMaps}
uniform sampler2D uLights, uAir, uGalaxy;
uniform vec3 uGlare;
uniform float uSkyTurn, uStars, uPixel, uSteps;
in vec2 vPoint;
out vec4 color;

float grain(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715))));
}

// The sunlight left at this height when the Sun is this far above the horizon.
vec3 sunlight(float height, float rise) {
  float horizon = sqrt(TOP * TOP - 1.);
  float r = 1. + height;
  float level = sqrt(max(0., r * r - 1.));
  float reach = -r * rise + sqrt(max(0., r * r * (rise * rise - 1.) + TOP * TOP));
  vec2 at = vec2((reach - TOP + r) / (level + horizon - TOP + r), level / horizon);
  return texture(uAir, (at * vec2(127., 31.) + .5) / vec2(128., 32.)).rgb * smoothstep(-.006, .006, rise + level / r);
}

float cloud(vec3 up, vec2 dx, vec2 dy) {
  float c = textureGrad(uClouds, place(up), dx, dy).r;
  return c * c;
}

vec3 galaxy(vec3 ray) {
  vec2 at = vec2(fract(.5 - (atan(ray.y, ray.x) + uSkyTurn) / (2. * PI)), .5 - asin(clamp(ray.z, -1., 1.)) / PI);
  vec3 light = textureLod(uGalaxy, at, 0.).rgb;
  return light * (.25 + light) * uStars * .16;
}

vec3 surface(vec3 ray, vec3 up, vec2 dx, vec2 dy) {
  float rise = dot(up, uSun);
  float low = sqrt(1. - rise * rise);
  vec3 side = normalize(uSun - up * rise + 1e-5);
  vec3 sky = vec3(.30, .52, 1.) * .2 * smoothstep(-.1, .12, rise) * sqrt(max(0., rise + .12));
  vec3 direct = sunlight(.0003, rise);

  vec3 ground = textureGrad(uGround, place(up), dx, dy).rgb;
  float water = smoothstep(.002, .014, ground.b - ground.r);
  ground *= mix(vec3(1., 1.05, .86), vec3(.65), water);
  float c = cloud(up, dx, dy);
  float sunward = cloud(normalize(up + side * .0022), dx, dy);
  float shade = cloud(normalize(up + side * min(.0011 * low / max(rise, .02), .012)), dx, dy);
  vec3 light = ground * (direct * max(0., rise) * (1. - .75 * shade) + sky);

  // Sunlight glinting off wind-roughened water.
  vec3 halfway = normalize(uSun - ray);
  float tilt = max(1e-3, dot(halfway, up));
  float facets = exp((1. - 1. / (tilt * tilt)) / .028) / (PI * .028 * pow(tilt, 4.));
  float view = max(.04, dot(up, -ray));
  float mirror = .02 + .98 * pow(1. - max(0., dot(halfway, -ray)), 5.);
  float glint = PI * mirror * facets / (4. * view);
  light += water * direct * smoothstep(0., .08, rise) * glint / (1. + .7 * glint) * (1. - .8 * shade);
  light += water * sky * (.016 + .78 * pow(1. - view, 5.));

  // Cloud tops are brighter on the side that faces the Sun.
  float relief = clamp(1. + (c - sunward) * 1.5 * low / (max(rise, 0.) + .3), .35, 1.7);
  vec3 tops = sunlight(.0012, rise) * pow(max(0., rise + .015), .9) * relief + sky * 1.25;
  light = light * (1. - c) * (1. - .35 * c) + c * 1.05 * tops;

  // City lights with a little glow around them, and moonlight on the rest.
  float dusk = 1. - smoothstep(-.12, .03, rise);
  if (dusk > 0.) {
    float lamps = textureGrad(uLights, place(up), dx, dy).r;
    float glow = textureGrad(uLights, place(up), dx * 5., dy * 5.).r;
    light += dusk * (vec3(1., .66, .34) * lamps * lamps * 1.5 + vec3(1., .5, .2) * glow * glow * .5) * (1. - .85 * c);
    light += dusk * .02 * vec3(.6, .78, 1.) * (ground + c * .7 + .008);
  }
  return light;
}

// Follow the ray through the air, adding the sunlight it scatters toward the eye.
vec3 through(vec3 ray, float from, float to, bool ground, vec3 behind) {
  const vec3 rayleigh = ${list(AIR.rayleigh)} * KM / 1000.;
  const float dust = ${AIR.dust.toFixed(2)} * KM / 1000.;
  const vec3 ozone = ${list(AIR.ozone)} * KM / 1000.;
  float c = dot(ray, uSun);
  float even = 3. / 16. * (1. + c * c);
  const float g = .78;
  float ahead = 3. / 8. * (1. - g * g) * (1. + c * c) / ((2. + g * g) * pow(1. + g * g - 2. * g * c, 1.5));
  float start = .25 + .5 * grain(gl_FragCoord.xy);
  vec3 left = vec3(1.);
  vec3 light = vec3(0.);
  float last = from;
  for (float i = 1.; i <= uSteps; i++) {
    // Take shorter steps near the ground, where the air is thick.
    float x = i / uSteps;
    float next = mix(from, to, ground ? 1. - (1. - x) * (1. - x) : x);
    vec3 p = uEye + ray * mix(last, next, start);
    float stride = next - last;
    last = next;
    float r = length(p);
    float high = max(0., (r - 1.) * KM);
    float thin = exp(-high / 8.);
    float haze = exp(-high / 1.2);
    float rise = dot(p, uSun) / r;
    vec3 loss = rayleigh * thin + dust * ${(AIR.dustLoss / AIR.dust).toFixed(3)} * haze + ozone * max(0., 1. - abs(high - 25.) / 15.);
    vec3 once = (rayleigh * thin * even + dust * haze * ahead) * sunlight(r - 1., rise);
    vec3 again = (rayleigh * thin + dust * haze) * vec3(.06, .08, .1) * smoothstep(-.14, .35, rise);
    vec3 pass = exp(-loss * stride);
    light += left * (once + again) * (1. - pass) / max(loss, 1e-4);
    // Airglow, a faint green shell about 93 km up.
    light += left * vec3(.25, 1., .35) * .05 * exp(-pow((high - 93.) / 4., 2.)) * stride * (1. - smoothstep(-.2, .05, rise));
    left *= pass;
  }
  return behind * left + light;
}

void main() {
  vec3 ray = normalize(uForward + vPoint.x * uLens.x * uRight + vPoint.y * uLens.y * uUp);
  float along = dot(uEye, ray);
  float miss = sqrt(max(0., dot(uEye, uEye) - along * along));
  float near = -along - sqrt(max(0., 1. - miss * miss));
  vec3 up = normalize(uEye + ray * near);

  // Measure the maps' slopes before any branch. Longitude wraps, so drop the jump.
  vec2 at = place(up);
  vec2 dx = dFdx(at);
  vec2 dy = dFdy(at);
  dx.x -= round(dx.x);
  dy.x -= round(dy.x);

  float off = acos(clamp(dot(ray, uSun), -1., 1.));
  vec3 space = galaxy(ray) + vec3(1., .96, .9) * 60. * smoothstep(.0052, .0044, off);
  vec3 light = space;
  vec2 shell = sphere(uEye, ray, TOP);
  if (shell.y > 0.) {
    float from = max(0., shell.x);
    // Blend both answers across the last pixel to keep Earth's edge smooth.
    float cover = along < 0. ? clamp(.5 + (1. - miss) / (uPixel * -along), 0., 1.) : 0.;
    light = vec3(0.);
    if (cover < 1.) light += (1. - cover) * through(ray, from, shell.y, false, space);
    if (cover > 0.) light += cover * through(ray, from, near, true, surface(ray, up, dx, dy));
  }
  // When the Sun is in view, its glare spreads across the lens.
  if (uGlare.g > 0. && off < .9) {
    vec2 spot = vPoint * uLens - vec2(dot(uSun, uRight), dot(uSun, uUp)) / dot(uSun, uForward);
    float spikes = pow(abs(cos(3. * atan(spot.y, spot.x) + .35)), 60.) * .035 / (off + .012) * exp(-off / .055);
    light += uGlare * (.00032 / (off * off + .00003) * smoothstep(.9, .1, off) + spikes);
  }
  color = vec4(film(light) + (grain(gl_FragCoord.yx + 7.) - .5) / 255., 1.);
}`;

export const starPlaces = `${shared}
uniform float uStars, uSkyTurn, uDensity;
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec2 aLook;
out vec3 vLight;
void main() {
  float c = cos(uSkyTurn), s = sin(uSkyTurn);
  vec3 ray = normalize(vec3(c * aPlace.x + s * aPlace.y, c * aPlace.y - s * aPlace.x, aPlace.z));
  float ahead = dot(ray, uForward);
  float magnitude = aLook.x * 10.2 - 1.5;
  float index = aLook.y * 2.55 - .4;
  float power = pow(10., -.4 * magnitude) * 14.;
  vec3 tint = index < .4 ? mix(vec3(.62, .75, 1.), vec3(1.), clamp((index + .3) / .7, 0., 1.)) : mix(vec3(1.), vec3(1., .66, .38), clamp((index - .4) / 1.4, 0., 1.));
  vLight = tint * min(power, 9.) * uStars;
  gl_PointSize = clamp(1.9 + .5 * log2(1. + 4. * power), 1.9, 5.) * uDensity;
  gl_Position = ahead < 0. || sphere(uEye, ray, 1.003).y > 0. ? vec4(2., 2., 2., 1.) : vec4(dot(ray, uRight) / uLens.x, dot(ray, uUp) / uLens.y, 0., ahead);
}`;

export const starShape = `${shared}
in vec3 vLight;
out vec4 color;
void main() {
  vec2 p = 2. * gl_PointCoord - 1.;
  color = vec4(film(vLight * exp(-4.5 * dot(p, p)) / uExposure), 0.);
}`;

// Draw each piece of a path as its own thin rectangle. Ends arrive as seen from the eye: right, up, ahead, and the time.
export const pathPiece = `${shared}
layout(location = 0) in vec4 aStart;
layout(location = 1) in vec4 aEnd;
uniform vec2 uSize;
uniform float uReach;
out vec3 vPlace;
out float vTime, vAcross;
void main() {
  // Cut the piece off just in front of the eye. Beyond that point its edges would cross.
  const float front = 2e-6;
  vec4 a = aStart, b = aEnd;
  if (a.z < front) a = mix(a, b, (front - a.z) / (b.z - a.z));
  else if (b.z < front) b = mix(b, a, (front - b.z) / (a.z - b.z));
  vec2 run = (b.xy / b.z - a.xy / a.z) / uLens * uSize;
  vec2 across = length(run) > 1e-5 ? normalize(vec2(-run.y, run.x)) : vec2(0.);
  vec4 here = gl_VertexID > 1 ? b : a;
  vAcross = float(gl_VertexID & 1) * 2. - 1.;
  vPlace = here.xyz;
  vTime = here.w;
  gl_Position = vec4(here.xy / uLens + across * vAcross * uReach * 2. / uSize * here.z, 0., here.z);
  if (max(aStart.z, aEnd.z) < front) gl_Position = vec4(2., 2., 2., 1.);
}`;

export const pathLook = `${shared}
uniform vec3 uTint, uCenter;
uniform vec2 uDash;
uniform float uNow, uWidth, uReach, uPast, uFuture;
in vec3 vPlace;
in float vTime, vAcross;
out vec4 color;
void main() {
  // Hide the parts that pass behind Earth, and dim them through the air at its edge.
  float far = length(vPlace);
  vec3 ray = vPlace / far;
  float along = dot(uCenter, ray);
  float miss = sqrt(max(0., dot(uCenter, uCenter) - along * along));
  float seen = far < along ? 1. : smoothstep(1., 1.006, miss);
  float dash = uDash.x > 0. ? smoothstep(0., .08, uDash.y - abs(fract(vTime / uDash.x) - .5)) : 1.;
  float strength = vTime <= uNow ? uPast * mix(.45, 1., exp((vTime - uNow) / 2400.)) : uFuture;
  float off = abs(vAcross) * uReach;
  float core = 1. - smoothstep(uWidth - .7, uWidth + .7, off);
  float glow = exp(-off * off / (uReach * uReach * .14)) * .22;
  color = vec4(uTint * (core + glow), core * .9) * strength * dash * seen;
}`;

export const craftShape = `${shared}
layout(location = 0) in vec3 aPlace;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aSkin;
layout(location = 3) in vec2 aKind;
uniform mat3 uAttitude;
uniform vec3 uFrom;
uniform vec2 uWing, uRange;
uniform float uScale;
out vec3 vPlace, vBody, vNormal;
out vec2 vSkin;
flat out float vMade;
vec3 wing(vec3 v) {
  return vec3(uWing.y * v.x + uWing.x * v.z, v.y, uWing.y * v.z - uWing.x * v.x);
}
void main() {
  vBody = aKind.y > .5 ? wing(aPlace) : aPlace;
  vNormal = aKind.y > .5 ? wing(aNormal) : aNormal;
  vSkin = aSkin;
  vMade = aKind.x;
  vPlace = uFrom + uAttitude * vBody * uScale;
  float ahead = dot(vPlace, uForward);
  float depth = (ahead * (uRange.y + uRange.x) - 2. * uRange.x * uRange.y) / (uRange.y - uRange.x);
  gl_Position = vec4(dot(vPlace, uRight) / uLens.x, dot(vPlace, uUp) / uLens.y, depth, ahead);
}`;

export const craftLook = `${shared}${earthMaps}
uniform mat3 uAttitude;
uniform vec3 uHome, uDaylight;
uniform vec2 uWing;
uniform float uBurn, uFill;
in vec3 vPlace, vBody, vNormal;
in vec2 vSkin;
flat in float vMade;
out vec4 color;
const vec3 shadeAt[4] = vec3[4](${SHADES.map((s) => list(s.slice(0, 3))).join(", ")});
const vec3 shadeSize[4] = vec3[4](${SHADES.map((s) => list(s.slice(3))).join(", ")});

vec3 scatter(vec3 p) {
  p = fract(p * vec3(.1031, .1030, .0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

// Crinkled foil: every point takes the tilt of its nearest crumple.
vec3 crumple(vec3 p) {
  vec3 cell = floor(p), best = vec3(0.);
  float nearest = 9., second = 9.;
  for (int i = 0; i < 27; i++) {
    vec3 near = cell + vec3(i % 3, (i / 3) % 3, i / 9) - 1.;
    vec3 random = scatter(near);
    float away = distance(near + random, p);
    if (away < nearest) {
      second = nearest;
      nearest = away;
      best = scatter(near + 91.) - .5 + (p - near - random) * .55;
    } else second = min(second, away);
  }
  return best * smoothstep(0., .25, second - nearest);
}

// What a mirror on the satellite would show: Earth below, lit by the Sun, or black space.
vec3 around(vec3 ray, float blur) {
  vec2 hit = sphere(uHome, ray, 1.);
  float edge = smoothstep(-.02 - blur * .02, .02 + blur * .02, 1. - length(uHome - ray * dot(uHome, ray))) * step(dot(uHome, ray), 0.);
  if (edge <= 0.) return vec3(0.);
  vec3 up = normalize(uHome + ray * (hit.x > 0. ? hit.x : -dot(uHome, ray)));
  float rise = dot(up, uSun);
  vec3 ground = textureLod(uGround, place(up), blur).rgb;
  float c = textureLod(uClouds, place(up), blur).r;
  return edge * (mix(ground, vec3(1.), c * c) * max(0., rise) + vec3(.05, .09, .18) * smoothstep(-.1, .5, rise));
}

float lit(vec3 from, vec3 ray) {
  for (int i = 0; i < 4; i++) {
    bool wing = i == 1 || i == 2;
    vec3 p = wing ? vec3(uWing.y * from.x - uWing.x * from.z, from.y, uWing.y * from.z + uWing.x * from.x) : from;
    vec3 d = wing ? vec3(uWing.y * ray.x - uWing.x * ray.z, ray.y, uWing.y * ray.z + uWing.x * ray.x) : ray;
    vec3 a = (shadeAt[i] - shadeSize[i] - p) / d;
    vec3 b = (shadeAt[i] + shadeSize[i] - p) / d;
    vec3 enter = min(a, b), leave = max(a, b);
    float first = max(max(enter.x, enter.y), enter.z);
    float last = min(min(leave.x, leave.y), leave.z);
    if (last > max(first, 0.) && first > .02) return 0.;
  }
  return 1.;
}

void main() {
  int made = int(vMade + .5);
  vec3 normal = normalize(vNormal);
  vec3 toEye = -normalize(vPlace);
  float footprint = length(fwidth(vBody));
  vec3 dull = vec3(0.), shine = vec3(.04);
  float rough = .5;
  if (made == 0) {
    vec3 bump = crumple(vBody * 5.) * .5 + crumple(vBody * 13. + 5.) * .5;
    normal = normalize(normal + bump * .55 * smoothstep(.3, .04, footprint));
    dull = vec3(.46, .25, .065);
    shine = vec3(.95, .62, .24);
    rough = mix(.24, .5, smoothstep(.03, .3, footprint));
  } else if (made == 1) {
    vec2 cell = vSkin / vec2(.26, .1014);
    vec2 line = abs(fract(cell) - .5), soft = fwidth(cell) * .75;
    float wires = max(smoothstep(.485 - soft.x, .485 + soft.x, line.x), smoothstep(.465 - soft.y, .465 + soft.y, line.y));
    wires *= mix(.1, 1., smoothstep(.9, .2, max(soft.x, soft.y)));
    float vary = scatter(vec3(floor(cell), 3.)).x;
    dull = mix(mix(vec3(.005, .009, .034), vec3(.011, .018, .062), vary), vec3(.17, .18, .20), wires);
    shine = vec3(.055);
    rough = .09;
  } else if (made == 2) {
    dull = vec3(.80, .80, .78);
    rough = .55;
  } else if (made == 3) {
    dull = vec3(.022);
    rough = .45;
  } else if (made == 4) {
    shine = vec3(.72, .73, .75);
    rough = .32;
  } else {
    shine = vec3(.40, .37, .35);
    rough = .30;
  }

  vec3 facing = normalize(uAttitude * normal);
  if (dot(facing, toEye) < 0. && made != 0) facing = -facing;
  vec3 sun = uDaylight * lit(vBody + vNormal * .01, uSun * uAttitude);
  float toSun = max(0., dot(facing, uSun));
  float view = max(.05, dot(facing, toEye));
  vec3 halfway = normalize(uSun + toEye);
  float tight = rough * rough;
  float spread = pow(max(0., dot(facing, halfway)), 2.) * (tight * tight - 1.) + 1.;
  float gloss = tight * tight / (4. * spread * spread * max(.1, pow(dot(uSun, halfway), 2.)) * (rough + .5));
  vec3 fresnel = shine + (1. - shine) * pow(1. - view, 5.) * (1. - rough);

  vec3 down = -normalize(uHome);
  float size = 1. / dot(uHome, uHome);
  vec3 light = dull * (sun * toSun + around(down, 9.) * size * (.5 + .5 * dot(facing, down)));
  light += sun * toSun * min(gloss, 40.) * shine;
  light += around(reflect(-toEye, facing), 1. + 9. * rough) * fresnel;
  light += (dull + shine * .4) * vec3(.014, .018, .026) * uFill;
  if (made == 5) light += uBurn * vec3(1.6, .75, .35) * smoothstep(-1.2, -1.9, vBody.x) * .8;
  color = vec4(film(light), 1.);
}`;

// The engine's exhaust: gas that spreads and thins as it leaves the nozzle.
export const plumeShape = `${shared}
uniform mat3 uAttitude;
uniform vec3 uFrom;
uniform vec2 uRange;
uniform float uScale, uLong;
out vec3 vPlace;
void main() {
  int face = gl_VertexID / 6;
  vec2 corner = vec2[6](vec2(-1, -1), vec2(1, -1), vec2(1, 1), vec2(-1, -1), vec2(1, 1), vec2(-1, 1))[gl_VertexID % 6];
  float side = face < 3 ? 1. : -1.;
  vec3 p = face % 3 == 0 ? vec3(side, corner * vec2(side, 1.)) : face % 3 == 1 ? vec3(corner.y, side, corner.x * side) : vec3(corner * vec2(side, 1.), side);
  vec3 body = vec3(-1.85 - uLong * (.5 + .5 * p.x), p.yz * uLong * .45);
  vPlace = uFrom + uAttitude * body * uScale;
  float ahead = dot(vPlace, uForward);
  float depth = (ahead * (uRange.y + uRange.x) - 2. * uRange.x * uRange.y) / (uRange.y - uRange.x);
  gl_Position = vec4(dot(vPlace, uRight) / uLens.x, dot(vPlace, uUp) / uLens.y, depth, ahead);
}`;

export const plumeLook = `${shared}
uniform mat3 uAttitude;
uniform vec3 uFrom;
uniform float uScale, uLong, uBurn;
in vec3 vPlace;
out vec4 color;
void main() {
  // Find where this line of sight passes closest to the exhaust's centerline.
  vec3 from = -uFrom * uAttitude / uScale;
  vec3 ray = normalize(vPlace * uAttitude);
  float across = max(1e-4, dot(ray.yz, ray.yz));
  float along = -dot(from.yz, ray.yz) / across;
  vec3 p = from + ray * along;
  float past = -1.85 - p.x;
  if (along < 0. || past > uLong) discard;
  float slant = max(.3, sqrt(across));
  float wide = .19 + .26 * max(past, 0.);
  float fade = smoothstep(-.12, .05, past) * exp(-2.6 * past / uLong) * (1. - smoothstep(.5, 1., past / uLong));
  float gas = .16 / wide * exp(-dot(p.yz, p.yz) / (wide * wide)) / slant;
  float core = exp(-dot(p.yz, p.yz) / .03) * exp(-1.1 * max(past, 0.)) / slant;
  vec3 light = fade * (gas * mix(vec3(.42, .60, 1.), vec3(.85, .88, 1.), exp(-past)) + core * vec3(1., .90, .76));
  color = vec4(film(light * uBurn / uExposure), 0.);
}`;
