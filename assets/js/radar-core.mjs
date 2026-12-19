import { gaussian } from "./normal-draws.mjs";

export function noiseSequences(count) {
  const next = gaussian(12345);
  return Array.from({ length: count }, () => Array.from({ length: 81 }, next));
}

function trueRange(t, turn) {
  if (!turn || t <= 35) return 100 + 3 * t;
  if (t < 45) return 205 + 3 * (t - 35) - 0.3 * (t - 35) ** 2;
  return 205 - 3 * (t - 45);
}

export function simulate(draws, { radarSD, accelerationSD = 0.32, gap, turn = true }) {
  const r = radarSD ** 2;
  const q = accelerationSD ** 2;
  let range = 100;
  let velocity = 0;
  let rangeVariance = 15 ** 2;
  let velocityVariance = 4 ** 2;
  let covariance = 0;

  const samples = draws.map((draw, t) => {
    const truth = trueRange(t, turn);
    const reading = Math.abs(t - 40) < gap / 2 ? null : truth + radarSD * draw;
    if (t > 0) {
      range += velocity;
      rangeVariance += 2 * covariance + velocityVariance + q / 4;
      covariance += velocityVariance + q / 2;
      velocityVariance += q;
    }
    const prediction = { range, velocity, rangeVariance, velocityVariance, covariance };
    let gain = 0;
    if (reading !== null) {
      const innovation = reading - range;
      gain = rangeVariance / (rangeVariance + r);
      const velocityGain = covariance / (rangeVariance + r);
      range += gain * innovation;
      velocity += velocityGain * innovation;
      rangeVariance *= 1 - gain;
      velocityVariance -= velocityGain * covariance;
      covariance *= 1 - gain;
    }
    return { t, truth, reading, prediction, gain, range, velocity, rangeVariance, velocityVariance, covariance };
  });
  smooth(samples);
  return samples;
}

function smooth(samples) {
  const last = samples.at(-1);
  last.smoothed = last.range;
  let velocity = last.velocity;
  for (let t = samples.length - 2; t >= 0; t--) {
    const current = samples[t];
    const next = samples[t + 1];
    const predicted = next.prediction;
    const rangeChange = next.smoothed - predicted.range;
    const velocityChange = velocity - predicted.velocity;
    // Solve P_predicted * w = change, then apply P_filtered * Fᵀ * w for the one-second transition.
    const determinant = predicted.rangeVariance * predicted.velocityVariance - predicted.covariance ** 2;
    const wRange = (predicted.velocityVariance * rangeChange - predicted.covariance * velocityChange) / determinant;
    const wVelocity = (predicted.rangeVariance * velocityChange - predicted.covariance * rangeChange) / determinant;
    current.smoothed = current.range + current.rangeVariance * wRange + current.covariance * (wRange + wVelocity);
    velocity = current.velocity + current.covariance * wRange + current.velocityVariance * (wRange + wVelocity);
  }
}

export function rmse(samples, key) {
  const sum = samples.reduce((total, sample) => total + (sample[key] - sample.truth) ** 2, 0);
  return Math.sqrt(sum / samples.length);
}

export function study(sequences, settings) {
  let filterSquares = 0;
  let smootherSquares = 0;
  let worse = 0;
  let doubled = 0;
  let midpointBias = 0;
  const trials = sequences.map((noise) => {
    const samples = simulate(noise, settings);
    const gap = samples.filter((sample) => sample.reading === null);
    const filter = rmse(gap, "range");
    const smoother = rmse(gap, "smoothed");
    filterSquares += filter ** 2;
    smootherSquares += smoother ** 2;
    if (smoother > filter) worse++;
    if (smoother > 2 * filter) doubled++;
    midpointBias += samples[40].smoothed - samples[40].truth;
    return { filter, smoother };
  });
  return {
    trials,
    filter: Math.sqrt(filterSquares / trials.length),
    smoother: Math.sqrt(smootherSquares / trials.length),
    worse,
    doubled,
    midpointBias: midpointBias / trials.length,
  };
}
