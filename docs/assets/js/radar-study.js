import { noiseSequences, simulate, study } from "./radar-core.mjs";
import { createPlayback } from "./playback.mjs";

const panel = document.querySelector(".radar-trials");
const get = (id) => document.getElementById(id);
const scatter = get("trial-scatter");
const flight = get("trial-path");
const trial = get("trial-index");
const time = get("flight-second");
const play = get("flight-play");
const sequences = noiseSequences(1000);
const style = getComputedStyle(panel);
const color = (name) => style.getPropertyValue("--" + name).trim();
const ink = color("ink");
const teal = color("teal");
const accent = color("accent");
const violet = color("smoother");
const muted = color("muted");
const grid = color("line");
const meters = (n) => n.toFixed(1) + " m";
let settings;
let result;
let index = 0;
let samples;
let points;
const playback = createPlayback(play, 100, (second) => {
  time.value = second;
  inspect();
});
let replay = true;

function chart(canvas, maxX, minY, maxY, xLabel, yLabel) {
  const { width, height } = canvas.getBoundingClientRect();
  const ratio = window.devicePixelRatio;
  canvas.width = Math.round(width * ratio);
  canvas.height = Math.round(height * ratio);
  const ctx = canvas.getContext("2d");
  ctx.scale(ratio, ratio);
  const x = (v) => 38 + (v / maxX) * (width - 56);
  const y = (v) => 27 + ((maxY - v) / (maxY - minY)) * (height - 75);

  function line(x1, y1, x2, y2, stroke) {
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
  function dot(px, py, radius, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(px, py, radius, 0, 2 * Math.PI);
    ctx.fill();
  }

  ctx.font = "13px dm-sans, sans-serif";
  ctx.fillStyle = muted;
  ctx.textBaseline = "middle";
  ctx.fillText(yLabel, x(0), 10);
  ctx.textAlign = "center";
  ctx.fillText(xLabel, x(maxX / 2), height - 9);
  for (const part of [0, 0.5, 1]) {
    const vx = maxX * part;
    const vy = minY + (maxY - minY) * part;
    line(x(0), y(vy), x(maxX), y(vy), grid);
    ctx.textAlign = "right";
    ctx.fillText(vy, x(0) - 8, y(vy));
    ctx.textAlign = "center";
    ctx.fillText(vx, x(vx), y(minY) + 16);
  }
  return { ctx, x, y, line, dot };
}

function drawScatter() {
  const largest = Math.max(...result.trials.map((r) => Math.max(r.filter, r.smoother)));
  const limit = 2 * Math.ceil(largest / 2);
  const { ctx, x, y, line, dot } = chart(scatter, limit, 0, limit, "Filter RMSE (m)", "Smoother RMSE (m)");
  line(x(0), y(0), x(limit), y(limit), muted);
  ctx.globalAlpha = 0.55;
  points = result.trials.map(({ filter, smoother }) => {
    const px = x(filter);
    const py = y(smoother);
    dot(px, py, 2, smoother > filter ? accent : teal);
    return { px, py };
  });
  ctx.globalAlpha = 1;
  const { px, py } = points[index];
  dot(px, py, 7, ink);
  dot(px, py, 5, "white");
  dot(px, py, 3, ink);
  ctx.textAlign = "right";
  ctx.fillText("Trial " + (index + 1), x(limit), 10);
}

function drawFlight() {
  const values = samples.flatMap((s) => [s.truth, s.reading ?? s.truth, s.range, s.smoothed]);
  const low = Math.floor(Math.min(...values) / 50) * 50;
  const high = Math.ceil(Math.max(...values) / 50) * 50;
  const { ctx, x, y, line, dot } = chart(flight, 80, low, high, "Time (s)", "Range (m)");
  const start = x(40 - settings.gap / 2);
  ctx.fillStyle = "#f3efe5";
  ctx.fillRect(start, y(high), x(40 + settings.gap / 2) - start, y(low) - y(high));
  const current = samples[time.valueAsNumber];
  line(x(current.t), y(low), x(current.t), y(high), muted);
  for (const s of samples) {
    if (s.reading !== null) dot(x(s.t), y(s.reading), 2, teal);
  }
  ctx.lineWidth = 2;
  ctx.lineJoin = "round";
  for (const [key, stroke, dash] of [
    ["truth", ink, [6, 3]],
    ["range", accent, []],
    ["smoothed", violet, [2, 2]],
  ]) {
    ctx.beginPath();
    for (const s of samples) ctx.lineTo(x(s.t), y(s[key]));
    ctx.strokeStyle = stroke;
    ctx.setLineDash(dash);
    ctx.stroke();
    dot(x(current.t), y(current[key]), 3.5, stroke);
  }
}

function inspect() {
  const { t, reading, truth, range, smoothed } = samples[time.valueAsNumber];
  time.setAttribute("aria-valuetext", t + " seconds");
  time.nextElementSibling.textContent = t + " s";
  const radar = reading === null ? "No reading" : "Radar " + meters(reading);
  get("trial-reading").textContent = radar + " · True range " + meters(truth) + " · Filter " + meters(range) + " · Smoother " + meters(smoothed);
  drawFlight();
}

function selectTrial(i) {
  playback.pause();
  replay = true;
  index = i;
  trial.value = i + 1;
  samples = simulate(sequences[i], settings);
  const { filter, smoother } = result.trials[i];
  get("trial-result").textContent = "Gap RMSE · Filter " + filter.toFixed(2) + " m · Smoother " + smoother.toFixed(2) + " m";
  drawScatter();
  inspect();
}

function update() {
  settings = {
    turn: get("flight-path").value === "turn",
    gap: Number(get("flight-gap").value),
    radarSD: Number(get("flight-noise").value),
  };
  result = study(sequences, settings);
  get("pooled-filter").textContent = meters(result.filter);
  get("pooled-smoother").textContent = meters(result.smoother);
  get("trials-worse").textContent = result.worse + " / 1,000";
  get("trials-doubled").textContent = result.doubled + " / 1,000";
  const direction = result.midpointBias < 0 ? "underestimates" : "overestimates";
  get("trial-bias").textContent = "At 40 s, the smoother " + direction + " the range by " + meters(Math.abs(result.midpointBias)) + " on average.";
  selectTrial(index);
}

scatter.onclick = (event) => {
  const rect = scatter.getBoundingClientRect();
  const distances = points.map(({ px, py }) => Math.hypot(event.clientX - rect.left - px, event.clientY - rect.top - py));
  selectTrial(distances.indexOf(Math.min(...distances)));
};
trial.oninput = () => {
  if (trial.value && trial.validity.valid) selectTrial(trial.valueAsNumber - 1);
};
trial.onblur = () => {
  trial.value = index + 1;
};
play.onclick = () => {
  playback.toggle(replay || time.valueAsNumber === 80 ? 0 : time.valueAsNumber, 80);
  replay = false;
};
time.oninput = () => {
  playback.pause();
  replay = false;
  inspect();
};
panel.querySelector(".trial-settings").onchange = update;
get("flight-reset").onclick = () => {
  get("flight-path").value = "turn";
  get("flight-gap").value = "11";
  get("flight-noise").value = "14";
  time.value = time.defaultValue;
  index = 0;
  update();
};

panel.hidden = false;
update();
new ResizeObserver(() => {
  drawScatter();
  drawFlight();
}).observe(scatter);
