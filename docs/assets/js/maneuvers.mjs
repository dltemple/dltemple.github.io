import { gaussian } from "./normal-draws.mjs";

export const EARTH_RADIUS = 6371;
const mu = 398600.4418;
const radius = 8500;
const circularSpeed = Math.sqrt(mu / radius);
const start = 1800;
const duration = 21600;
const step = 30;
const cadence = 240;
const tau = 2 * Math.PI;
const radians = Math.PI / 180;
const lowest = Math.sin(10 * radians);

export const STATIONS = [
  { name: "Maui", latitude: 20.7, longitude: -156.3 },
  { name: "New Mexico", latitude: 33.8, longitude: -106.7 },
  { name: "Chile", latitude: -30.2, longitude: -70.8 },
  { name: "Ascension", latitude: -7.9, longitude: -14.4 },
  { name: "Kenya", latitude: -3, longitude: 40.2 },
  { name: "Diego Garcia", latitude: -7.4, longitude: 72.5 },
  { name: "Exmouth", latitude: -21.8, longitude: 114.1 },
  { name: "Kwajalein", latitude: 9.4, longitude: 167.5 },
];

function add(x, y, scale = 1) {
  return x.map((v, i) => v + scale * y[i]);
}

// Earth's longitude, in radians, under the x axis. It falls as Earth turns east.
export const meridian = (t) => 97 * radians - (tau * t) / 86164;

export function groundPosition({ latitude, longitude }, t) {
  const east = longitude * radians - meridian(t);
  const out = EARTH_RADIUS * Math.cos(latitude * radians);
  return [out * Math.cos(east), out * Math.sin(east), EARTH_RADIUS * Math.sin(latitude * radians)];
}

function canSee(station, t, satellite) {
  const ground = groundPosition(station, t);
  const sight = add(satellite, ground, -1);
  const up = sight.reduce((sum, n, i) => sum + n * ground[i], 0) / EARTH_RADIUS;
  return up > lowest * Math.hypot(...sight);
}

// Each sensor has its own noise, which stays the same from one flight to the next.
const noiseFor = new Map();
function noiseDraws(seed) {
  if (!noiseFor.has(seed)) noiseFor.set(seed, Array.from({ length: (3 * duration) / cadence }, gaussian(12345 + 1000003 * seed)));
  return noiseFor.get(seed);
}

function impulse(t, name, label, kick) {
  return { t, name, label, kick, deltaV: Math.hypot(...kick) };
}

// Set each ellipse's period first so every impulse lands on an exact sample.
const semiMajor = (period) => Math.cbrt(mu * (period / tau) ** 2);
const speedAt = (r, a) => Math.sqrt(mu * (2 / r - 1 / a));

function planRendezvous() {
  const up = 6720;
  const down = 7560;
  const meet = start + up + down;
  const climb = semiMajor(2 * up);
  const descent = semiMajor(2 * down);
  const top = 2 * climb - radius;
  const height = 2 * descent - top;
  const tilt = 30 * radians;
  const tilted = (speed) => [0, speed * Math.cos(tilt), speed * Math.sin(tilt)];
  const speed = Math.sqrt(mu / height);
  const angle = (-meet * speed) / height;
  const [x, along] = [Math.cos(angle), Math.sin(angle)];
  return {
    events: [
      impulse(start, "Burn 1", "Climb", [0, speedAt(radius, climb) - circularSpeed, 0]),
      impulse(start + up, "Burn 2", "Tilt the orbit at the top", add(tilted(-speedAt(top, descent)), [0, speedAt(top, climb), 0])),
      impulse(meet, "Meet", "Match the other satellite", tilted(speed - speedAt(height, descent))),
    ],
    target: [height * x, ...tilted(height * along).slice(1), -speed * along, ...tilted(speed * x).slice(1)],
  };
}

function plan(preset) {
  if (preset === "coast") return { events: [] };
  if (preset === "rendezvous") return planRendezvous();
  if (preset === "plane") {
    const tilt = 28 * radians;
    const kick = [0, circularSpeed * (Math.cos(tilt) - 1), circularSpeed * Math.sin(tilt)];
    return { events: [impulse(start, "Burn 1", "Tilt the orbital plane", kick)] };
  }
  if (preset === "climb") {
    return {
      events: [
        { t: start, name: "Thrust", label: "Start prograde thrust", acceleration: 1.2 / 7200, deltaV: 1.2 },
        { t: start + 7200, name: "Cutoff", label: "Stop thrust", acceleration: 0, deltaV: 0 },
      ],
    };
  }
  if (preset !== "phase" && preset !== "hohmann") throw new Error("Unknown maneuver");
  const period = preset === "phase" ? 9600 : 11520;
  const a = semiMajor(period);
  const apoapsis = 2 * a - radius;
  const boost = speedAt(radius, a) - circularSpeed;
  const finish =
    preset === "phase"
      ? impulse(start + period, "Burn 2", "Return to the original orbit", [0, -boost, 0])
      : impulse(start + period / 2, "Burn 2", "Circularize at apogee", [0, speedAt(apoapsis, a) - Math.sqrt(mu / apoapsis), 0]);
  return { events: [impulse(start, "Burn 1", "Raise apogee", [0, boost, 0]), finish] };
}

function rates([x, y, z, vx, vy, vz], thrust) {
  const g = -mu / Math.hypot(x, y, z) ** 3;
  const a = thrust / Math.hypot(vx, vy, vz);
  return [vx, vy, vz, g * x + a * vx, g * y + a * vy, g * z + a * vz];
}

function advance(state, thrust = 0) {
  const k1 = rates(state, thrust);
  const k2 = rates(add(state, k1, step / 2), thrust);
  const k3 = rates(add(state, k2, step / 2), thrust);
  const k4 = rates(add(state, k3, step), thrust);
  return state.map((x, i) => x + (step / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

function correct(state, reading, elapsed, noise) {
  const residual = add(reading, state, -1);
  const surprise = noise === 0 ? 1 : Math.min(1, Math.max(0, (Math.hypot(...residual) / noise - 4) / 4));
  const alpha = 0.5 + 0.5 * surprise;
  const beta = 0.25 + 0.75 * surprise;
  return [...add(state.slice(0, 3), residual, alpha), ...add(state.slice(3), residual, beta / elapsed)];
}

// mainSensor is "gap" (misses ten readings), "always" or "off". Each station needs a place on Earth and a seed.
export function simulate({ preset = "hohmann", mainSensor = "gap", noise = 5, stations = [] } = {}) {
  if (!Number.isFinite(noise) || noise < 0) throw new RangeError("Position noise must be nonnegative.");
  const { events, target } = plan(preset);
  const angle = (-start * circularSpeed) / radius;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const initial = [radius * c, radius * s, 0, -circularSpeed * s, circularSpeed * c, 0];
  let actual = initial;
  let prediction = initial;
  let tracked = initial;
  let other = target;
  let thrust = 0;
  let previousLook = 0;
  const frames = [];
  const gaps = [];

  for (let t = 0; t <= duration; t += step) {
    if (t > 0) {
      actual = advance(actual, thrust);
      prediction = advance(prediction);
      tracked = advance(tracked);
      other = other && advance(other);
    }
    const event = events.find((burn) => burn.t === t);
    if (event?.kick) actual = add(actual, [0, 0, 0, ...event.kick]);
    if (event?.acceleration !== undefined) thrust = event.acceleration;

    const truth = actual.slice(0, 3);
    const baseline = prediction.slice(0, 3);
    const distance = (state) => Math.hypot(...add(truth, state, -1));
    const prior = tracked.slice(0, 3);
    const watching = stations.filter((station) => canSee(station, t, truth));
    let observation = null;
    let readings = 0;
    if (t > 0 && t % cadence === 0) {
      const seeds = watching.map((station) => station.seed);
      if (mainSensor === "always" || (mainSensor === "gap" && (t < 1440 || t > 3600))) seeds.push(0);
      readings = seeds.length;
      if (readings) {
        const index = 3 * (t / cadence - 1);
        const total = seeds.reduce((sum, seed) => add(sum, noiseDraws(seed).slice(index, index + 3)), [0, 0, 0]);
        observation = add(truth, total, noise / readings);
        tracked = correct(tracked, observation, t - previousLook, noise);
        previousLook = t;
        if (gaps.at(-1)?.length === 1) gaps.at(-1).push(t);
      } else if (gaps.at(-1)?.length !== 1) gaps.push([t]);
    }
    frames.push({
      t,
      truth,
      baseline,
      estimate: tracked.slice(0, 3),
      observation,
      readings,
      watching,
      prior,
      priorError: distance(prior),
      error: distance(tracked),
      baselineError: distance(baseline),
      target: other?.slice(0, 3),
      targetDistance: other && distance(other),
      altitude: Math.hypot(...truth) - EARTH_RADIUS,
      speed: Math.hypot(...actual.slice(3)),
    });
  }
  if (gaps.at(-1)?.length === 1) gaps.at(-1).push(duration);
  const looks = frames.filter((frame) => frame.t > 0 && frame.t % cadence === 0);
  const rms = (key) => Math.sqrt(frames.reduce((sum, frame) => sum + frame[key] ** 2, 0) / frames.length);
  return {
    frames,
    events,
    gaps,
    seen: looks.filter((frame) => frame.observation).length,
    chances: looks.length,
    average: frames.reduce((sum, frame) => sum + frame.error, 0) / frames.length,
    rms: rms("error"),
    baselineRms: rms("baselineError"),
  };
}
