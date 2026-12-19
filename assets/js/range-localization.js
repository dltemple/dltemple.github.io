const truth = [16, 39];
const extent = 100;
const size = 200;
const centers = Array.from({ length: size }, (_, i) => ((i + 0.5) * 2 * extent) / size - extent);

function range([x, y], [sx, sy]) {
  return Math.hypot(x - sx, y - sy);
}

function normalCDF(z) {
  // Abramowitz & Stegun 7.1.26 approximates erf, which JavaScript's Math lacks.
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const polynomial = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  return (1 + Math.sign(z) * (1 - polynomial * Math.exp(-x * x))) / 2;
}

function estimate(mean, xx, xy, yy, above = normalCDF(mean[1] / Math.sqrt(yy))) {
  return {
    mean,
    covariance: [
      [xx, xy],
      [xy, yy],
    ],
    error: range(mean, truth),
    above,
  };
}

function extended({ mean, covariance }, station) {
  const prediction = range(mean, station);
  if (prediction === 0) return null;
  const hx = (mean[0] - station[0]) / prediction;
  const hy = (mean[1] - station[1]) / prediction;
  const [cx, cy] = covariance.map(([a, b]) => a * hx + b * hy);
  return { prediction, cx, cy, variance: hx * cx + hy * cy };
}

function unscented({ mean, covariance }, station) {
  // Scaled unscented transform (α = 1, β = 2, κ = 0). The center has
  // zero weight for the mean and weight two for the variance.
  const a = Math.sqrt(2 * covariance[0][0]);
  const b = (2 * covariance[0][1]) / a;
  const c = Math.sqrt(2 * covariance[1][1] - b * b);
  const offsets = [
    [a, b],
    [-a, -b],
    [0, c],
    [0, -c],
  ];
  const radii = offsets.map(([dx, dy]) => range([mean[0] + dx, mean[1] + dy], station));
  const prediction = radii.reduce((sum, radius) => sum + radius, 0) / 4;
  let variance = 2 * (range(mean, station) - prediction) ** 2;
  let cx = 0;
  let cy = 0;
  offsets.forEach(([dx, dy], i) => {
    const delta = radii[i] - prediction;
    variance += (delta * delta) / 4;
    cx += (dx * delta) / 4;
    cy += (dy * delta) / 4;
  });
  return { prediction, cx, cy, variance };
}

function correct(prior, moments, reading, noise) {
  if (!moments) return prior;
  const { prediction, cx, cy, variance } = moments;
  const total = variance + noise ** 2;
  const residual = reading - prediction;
  const kx = cx / total;
  const ky = cy / total;
  const { mean, covariance } = prior;
  return estimate(
    [mean[0] + kx * residual, mean[1] + ky * residual],
    covariance[0][0] - kx * cx,
    covariance[0][1] - kx * cy,
    covariance[1][1] - ky * cy
  );
}

function gridEstimate(weight) {
  const mass = new Float64Array(size * size);
  let total = 0;
  let peak = 0;
  let above = 0;
  let mx = 0;
  let my = 0;
  let xx = 0;
  let xy = 0;
  let yy = 0;
  for (let row = 0; row < size; row++) {
    const y = centers[row];
    for (let col = 0; col < size; col++) {
      const x = centers[col];
      const i = row * size + col;
      const p = weight(x, y, i);
      mass[i] = p;
      total += p;
      peak = Math.max(peak, p);
      if (y > 0) above += p;
      mx += p * x;
      my += p * y;
      xx += p * x * x;
      xy += p * x * y;
      yy += p * y * y;
    }
  }
  for (let i = 0; i < mass.length; i++) mass[i] /= total;
  mx /= total;
  my /= total;
  return {
    ...estimate([mx, my], xx / total - mx * mx, xy / total - mx * my, yy / total - my * my, above / total),
    mass,
    peak: peak / total,
  };
}

export function localize({ priorY = 0, noise = 3, stationY = 65 } = {}) {
  const stations = [
    [-54, 0],
    [54, 0],
    [0, stationY],
  ];
  const offsets = [0.6, -0.9, 0.35];
  const readings = stations.map((station, i) => range(truth, station) + noise * offsets[i]);
  const priorVariance = 20 ** 2;
  const prior = estimate([0, priorY], priorVariance, 0, priorVariance);
  const grid = gridEstimate((x, y) => Math.exp(-(x * x + (y - priorY) ** 2) / (2 * priorVariance)));
  const steps = [{ ekf: prior, ukf: prior, grid }];

  stations.forEach((station, step) => {
    const { ekf, ukf, grid } = steps[step];
    const reading = readings[step];
    steps.push({
      ekf: correct(ekf, extended(ekf, station), reading, noise),
      ukf: correct(ukf, unscented(ukf, station), reading, noise),
      grid: gridEstimate((x, y, i) => {
        const distance = Math.sqrt((x - station[0]) ** 2 + (y - station[1]) ** 2);
        return grid.mass[i] * Math.exp(-0.5 * ((distance - reading) / noise) ** 2);
      }),
    });
  });
  return { truth, stations, readings, extent, size, steps };
}
