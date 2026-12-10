import { EARTH_RADIUS, meridian } from "./maneuvers.mjs";
import { buildCraft } from "./orbit-craft.mjs";
import * as shaders from "./orbit-shaders.mjs";
import { dot } from "./vectors.mjs";

const tau = 2 * Math.PI;
const radians = Math.PI / 180;

// The flight starts at 05:38:47 UTC on September 23, 2019. That sets the Sun and the stars.
const [sunLongitude, sunLatitude] = [-3.558 * radians, 0.032 * radians];
const SUN = [Math.cos(sunLatitude) * Math.cos(sunLongitude), Math.cos(sunLatitude) * Math.sin(sunLongitude), Math.sin(sunLatitude)];
const skyTurn = 183.485 * radians;

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  const parts = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(made, shader);
    return shader;
  });
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS))
    throw new Error([gl.getProgramInfoLog(made), ...parts.map((part) => gl.getShaderInfoLog(part))].join("\n"));
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i++) {
    const { name, type } = gl.getActiveUniform(made, i);
    uniforms[name] = { at: gl.getUniformLocation(made, name), type };
  }
  return { made, uniforms };
}

// Unpack a map in the background. Handing the graphics card a plain image would freeze the page while a large one unpacks.
async function unpack(url) {
  const response = await fetch(url);
  if (!response.ok) return null;
  return createImageBitmap(await response.blob(), { premultiplyAlpha: "none", colorSpaceConversion: "none" });
}

// The share of sunlight that crosses the air, for every height and Sun angle. It never changes, so work it out once.
function sunlightTable() {
  const { AIR } = shaders;
  const [width, height, steps] = [128, 32, 48];
  const top = EARTH_RADIUS + AIR.top;
  const horizon = Math.sqrt(top ** 2 - EARTH_RADIUS ** 2);
  const table = new Float32Array(4 * width * height);
  for (let j = 0; j < height; j++) {
    const level = (horizon * j) / (height - 1);
    const r = Math.hypot(level, EARTH_RADIUS);
    for (let i = 0; i < width; i++) {
      const reach = top - r + ((level + horizon - top + r) * i) / (width - 1);
      const rise = reach ? Math.min(1, (horizon ** 2 - level ** 2 - reach ** 2) / (2 * r * reach)) : 1;
      let [thin, haze, ozone] = [0, 0, 0];
      for (let k = 0; k < steps; k++) {
        const s = (reach * (k + 0.5)) / steps;
        const high = Math.sqrt(r * r + s * s + 2 * r * s * rise) - EARTH_RADIUS;
        thin += Math.exp(-high / 8);
        haze += Math.exp(-high / 1.2);
        ozone += Math.max(0, 1 - Math.abs(high - 25) / 15);
      }
      const stride = reach / steps / 1000;
      AIR.rayleigh.forEach((scatter, k) => {
        table[4 * (j * width + i) + k] = Math.exp(-stride * (scatter * thin + AIR.dustLoss * haze + AIR.ozone[k] * ozone));
      });
    }
  }
  return [width, height, table];
}

// Sunlight on a satellite. It reddens, then goes out, as the Sun sets behind Earth.
function daylight(home) {
  const toward = dot(home, SUN);
  if (toward > 0) return [1, 1, 1];
  const high = (Math.sqrt(dot(home, home) - toward ** 2) - 1) * EARTH_RADIUS;
  if (high < 0) return [0, 0, 0];
  return shaders.AIR.rayleigh.map((scatter) => Math.exp(-scatter * 0.8 * Math.exp(-high / 8)));
}

export function createScene(canvas, redraw) {
  // Without a graphics card this would crawl, so ask the browser to refuse and draw the flat globe instead.
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
  if (!gl) return null;
  const [world, stars, path, craft, plume] = [
    [shaders.wholeScreen, shaders.world],
    [shaders.starPlaces, shaders.starShape],
    [shaders.pathPiece, shaders.pathLook],
    [shaders.craftShape, shaders.craftLook],
    [shaders.plumeShape, shaders.plumeLook],
  ].map((pair) => program(gl, ...pair));

  const units = { uGround: 0, uClouds: 1, uLights: 2, uGalaxy: 3, uAir: 4 };
  const spare = 5;
  const anisotropic = gl.getExtension("EXT_texture_filter_anisotropic");
  const limit = navigator.connection?.saveData ? 2048 : gl.getParameter(gl.MAX_TEXTURE_SIZE);

  function texture(unit, wrap) {
    const made = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, made);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return made;
  }
  texture(units.uAir, gl.CLAMP_TO_EDGE);
  const [width, height, table] = sunlightTable();
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, width, height, 0, gl.RGBA, gl.FLOAT, table);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);

  // Each map starts small. Fetch a sharper one when the view can show it.
  const maps = {
    uGround: { file: "ground", kind: [gl.SRGB8_ALPHA8, gl.RGBA], sizes: [1024, 2048, 4096, 8192] },
    uClouds: { file: "clouds", kind: [gl.R8, gl.RED], sizes: [1024, 2048, 4096, 8192] },
    uLights: { file: "lights", kind: [gl.R8, gl.RED], sizes: [1024, 2048, 4096, 8192] },
    uGalaxy: { file: "milky-way", kind: [gl.SRGB8_ALPHA8, gl.RGBA], sizes: [4096] },
  };
  for (const [name, map] of Object.entries(maps)) {
    map.texture = texture(units[name], gl.REPEAT);
    gl.texImage2D(gl.TEXTURE_2D, 0, map.kind[0], 1, 1, 0, map.kind[1], gl.UNSIGNED_BYTE, new Uint8Array(4));
    map.size = map.wanted = 0;
  }

  async function sharpen(name, detail) {
    const map = maps[name];
    // The largest maps need a lot of memory, so keep them off phones and small windows.
    const largest = Math.min(limit, canvas.width < 1200 || navigator.deviceMemory < 8 ? 4096 : 8192);
    const most = map.sizes.findLast((size) => size <= largest) ?? map.sizes[0];
    const size = map.sizes.find((size) => size >= detail || size === most);
    if (size <= map.wanted) return;
    map.wanted = size;
    const image = await unpack(new URL(`../orbit/${map.file}-${size}.webp`, import.meta.url)).catch(() => null);
    if (!image || gl.isContextLost()) return;

    // Copy it to the graphics card in strips, two per picture. All at once would freeze the page.
    const sharper = texture(spare, gl.REPEAT);
    gl.texStorage2D(gl.TEXTURE_2D, Math.log2(image.width) + 1, map.kind[0], image.width, image.height);
    const rows = 128;
    for (let top = 0; top < image.height; top += rows) {
      if (top % 256 === 0) await new Promise(requestAnimationFrame);
      gl.activeTexture(gl.TEXTURE0 + spare);
      gl.bindTexture(gl.TEXTURE_2D, sharper);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, top);
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, top, image.width, rows, map.kind[1], gl.UNSIGNED_BYTE, image);
      gl.pixelStorei(gl.UNPACK_SKIP_ROWS, 0);
    }
    image.close();
    if (size < map.size) return gl.deleteTexture(sharper);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    if (anisotropic) gl.texParameterf(gl.TEXTURE_2D, anisotropic.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    gl.deleteTexture(map.texture);
    gl.activeTexture(gl.TEXTURE0 + units[name]);
    gl.bindTexture(gl.TEXTURE_2D, sharper);
    map.texture = sharper;
    map.size = size;
    redraw();
  }

  // Each attribute is [numbers, byte offset, type, scaled to 1].
  function mesh(data, stride, attributes) {
    const array = gl.createVertexArray();
    const buffer = gl.createBuffer();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    if (data) gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    attributes.forEach(([size, offset, type = gl.FLOAT, scaled = false], i) => {
      gl.enableVertexAttribArray(i);
      gl.vertexAttribPointer(i, size, type, scaled, stride, offset);
    });
    return { array, buffer };
  }
  const nothing = gl.createVertexArray();
  const body = buildCraft();
  const bodyMesh = mesh(body, 40, [
    [3, 0],
    [3, 12],
    [2, 24],
    [2, 32],
  ]);
  // Each piece of a path reads two neighboring points from one list.
  const pieces = mesh(null, 16, [
    [4, 0],
    [4, 16],
  ]);
  for (const end of [0, 1]) gl.vertexAttribDivisor(end, 1);
  let starMesh;
  let starCount = 0;
  fetch(new URL("../orbit/stars.bin", import.meta.url))
    .then((response) => (response.ok ? response.arrayBuffer() : new ArrayBuffer(0)))
    .then((data) => {
      starMesh = mesh(data, 8, [
        [3, 0, gl.SHORT, true],
        [2, 6, gl.UNSIGNED_BYTE, true],
      ]);
      starCount = data.byteLength / 8;
      redraw();
    })
    .catch(() => {});

  let common;
  function use({ made, uniforms }, values) {
    gl.useProgram(made);
    for (const [name, value] of Object.entries({ ...common, ...values })) {
      if (!uniforms[name]) continue;
      const { at, type } = uniforms[name];
      if (type === gl.SAMPLER_2D) gl.uniform1i(at, value);
      else if (type === gl.FLOAT) gl.uniform1f(at, value);
      else if (type === gl.FLOAT_MAT3) gl.uniformMatrix3fv(at, false, value);
      else gl[type === gl.FLOAT_VEC2 ? "uniform2fv" : "uniform3fv"](at, value);
    }
  }

  function drawPath(camera, center, { points, tint, width = 1, past = 1, future = past, dash = [0, 0], now }) {
    const data = new Float32Array(4 * points.length);
    points.forEach(([x, y, z, t], i) => {
      const from = [x - camera.eye[0], y - camera.eye[1], z - camera.eye[2]];
      data.set([dot(from, camera.right), dot(from, camera.up), dot(from, camera.forward), t], 4 * i);
    });
    gl.bindBuffer(gl.ARRAY_BUFFER, pieces.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.bindVertexArray(pieces.array);
    const uWidth = (width * common.uDensity) / 2;
    use(path, { uTint: tint, uCenter: center, uDash: dash, uNow: now, uWidth, uReach: uWidth + 5 * common.uDensity, uPast: past, uFuture: future });
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, points.length - 1);
  }

  // `from` runs from the eye to the satellite. `scale` is the length of a meter in the same unit. `fill` lifts the shadows.
  function drawCraft(camera, { home, from, scale, axes, burn = 0, long = 9, fill = 1 }) {
    const reach = 8.5 * scale;
    const far = dot(from, camera.forward);
    const sun = axes.map((axis) => dot(axis, SUN));
    const turn = Math.atan2(sun[0], sun[2]);
    const uRange = [Math.max(far - reach - long * scale, reach / 100), far + reach + long * scale];
    const pose = {
      uAttitude: axes.flat(),
      uFrom: from,
      uScale: scale,
      uRange,
      uWing: [Math.sin(turn), Math.cos(turn)],
      uHome: home,
      uBurn: burn,
      uLong: long,
    };
    gl.enable(gl.DEPTH_TEST);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(bodyMesh.array);
    use(craft, { ...pose, uDaylight: daylight(home), uFill: fill });
    gl.drawArrays(gl.TRIANGLES, 0, body.length / 10);
    gl.enable(gl.BLEND);
    if (burn) {
      gl.enable(gl.CULL_FACE);
      gl.cullFace(gl.FRONT);
      gl.depthMask(false);
      gl.bindVertexArray(nothing);
      use(plume, pose);
      gl.drawArrays(gl.TRIANGLES, 0, 36);
      gl.depthMask(true);
      gl.disable(gl.CULL_FACE);
    }
    gl.disable(gl.DEPTH_TEST);
  }

  return {
    draw({ camera, time, density, paths = [], crafts = [], steps = 18 }) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      const away = Math.hypot(...camera.eye);
      const phase = dot(camera.eye, SUN) / away;
      common = {
        ...units,
        uEye: camera.eye,
        uRight: camera.right,
        uUp: camera.up,
        uForward: camera.forward,
        uLens: camera.lens,
        uSun: SUN,
        // Open the shutter a little more when the night side faces us.
        uExposure: 1.45 - 0.35 * phase,
        uStars: 0.65 - 0.45 * phase,
        uTurn: (meridian(time) / tau) % 1,
        uSkyTurn: skyTurn,
        uSize: [canvas.width, canvas.height],
        uDensity: density,
      };
      gl.disable(gl.BLEND);
      gl.disable(gl.DEPTH_TEST);
      gl.bindVertexArray(nothing);
      use(world, { uPixel: (2 * camera.lens[1]) / canvas.height, uSteps: steps, uGlare: daylight(camera.eye) });
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      if (starCount) {
        gl.bindVertexArray(starMesh.array);
        use(stars);
        gl.drawArrays(gl.POINTS, 0, starCount);
      }
      const center = [camera.right, camera.up, camera.forward].map((axis) => -dot(camera.eye, axis));
      for (const line of paths) drawPath(camera, center, { now: time, ...line });
      for (const one of crafts) drawCraft(camera, one);

      // How many map pixels around the equator would match the screen at the nearest ground.
      const detail = (tau * canvas.height) / (2 * camera.lens[1] * Math.max(0.05, away - 1));
      for (const name of ["uGround", "uClouds", "uLights"]) sharpen(name, maps[name].size ? 0.6 * detail : 0);
      sharpen("uGalaxy", 0);
    },
  };
}
