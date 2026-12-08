import { gaussian } from "./normal-draws.mjs";

export const EARTH_RADIUS = 6371;
const mu = 398600.4418;
const radius = 8500;
const circularSpeed = Math.sqrt(mu / radius);
const start = 1800;
const duration = 21600;
const step = 30;
const cadence = 240;
const noiseDraws = Array.from({ length: (3 * duration) / cadence }, gaussian(12345));

function add(x, y, scale = 1) {
  return x.map((v, i) => v + scale * y[i]);
}

function impulse(t, label, kick) {
  return { t, label, kick, deltaV: Math.hypot(...kick) };
}

function maneuvers(preset) {
  if (preset === "coast") return [];
  if (preset === "plane") {
    const tilt = (28 * Math.PI) / 180;
    return [impulse(start, "Tilt the orbital plane", [0, circularSpeed * (Math.cos(tilt) - 1), circularSpeed * Math.sin(tilt)])];
  }
  if (preset === "climb") {
    return [
      { t: start, label: "Start prograde thrust", acceleration: 1.2 / 7200, deltaV: 1.2 },
      { t: start + 7200, label: "Stop thrust", acceleration: 0, deltaV: 0 },
    ];
  }
  if (preset !== "phase" && preset !== "hohmann") throw new Error("Unknown maneuver");
  // Set the ellipse period first so both impulses land on exact samples.
  const period = preset === "phase" ? 9600 : 11520;
  const semiMajor = Math.cbrt(mu * (period / (2 * Math.PI)) ** 2);
  const apoapsis = 2 * semiMajor - radius;
  const speedAt = (r) => Math.sqrt(mu * (2 / r - 1 / semiMajor));
  const boost = speedAt(radius) - circularSpeed;
  const finish =
    preset === "phase"
      ? impulse(start + period, "Return to the original orbit", [0, -boost, 0])
      : impulse(start + period / 2, "Circularize at apogee", [0, speedAt(apoapsis) - Math.sqrt(mu / apoapsis), 0]);
  return [impulse(start, "Raise apogee", [0, boost, 0]), finish];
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

export function simulate({ preset = "hohmann", blackout = true, noise = 5 } = {}) {
  if (!Number.isFinite(noise) || noise < 0) throw new RangeError("Position noise must be nonnegative.");
  const events = maneuvers(preset);
  const gap = blackout ? [1440, 3600] : null;
  const angle = (-start * circularSpeed) / radius;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const initial = [radius * c, radius * s, 0, -circularSpeed * s, circularSpeed * c, 0];
  let actual = initial;
  let prediction = initial;
  let tracked = initial;
  let thrust = 0;
  let previousLook = 0;
  const frames = [];

  for (let t = 0; t <= duration; t += step) {
    if (t > 0) {
      actual = advance(actual, thrust);
      prediction = advance(prediction);
      tracked = advance(tracked);
    }
    const event = events.find((burn) => burn.t === t);
    if (event?.kick) actual = add(actual, [0, 0, 0, ...event.kick]);
    if (event?.acceleration !== undefined) thrust = event.acceleration;

    const truth = actual.slice(0, 3);
    const baseline = prediction.slice(0, 3);
    const distance = (state) => Math.hypot(...add(truth, state, -1));
    const prior = tracked.slice(0, 3);
    let observation = null;
    if (t > 0 && t % cadence === 0 && (!gap || t < gap[0] || t > gap[1])) {
      const index = 3 * (t / cadence - 1);
      observation = add(truth, noiseDraws.slice(index, index + 3), noise);
      tracked = correct(tracked, observation, t - previousLook, noise);
      previousLook = t;
    }
    frames.push({
      t,
      truth,
      baseline,
      estimate: tracked.slice(0, 3),
      observation,
      prior,
      priorError: distance(prior),
      error: distance(tracked),
      baselineError: distance(baseline),
      altitude: Math.hypot(...truth) - EARTH_RADIUS,
      speed: Math.hypot(...actual.slice(3)),
    });
  }
  const rms = (key) => Math.sqrt(frames.reduce((sum, frame) => sum + frame[key] ** 2, 0) / frames.length);
  return { frames, events, blackout: gap, cadence, rms: rms("error"), baselineRms: rms("baselineError") };
}
