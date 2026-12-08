import { simulate } from "./maneuvers.mjs";
import { createOrbitView } from "./orbit-view.mjs";
import { createPlayback } from "./playback.mjs";

const get = (id) => document.getElementById(id);
const maneuver = get("maneuver");
const angle = get("orbit-angle");
const globe = get("orbit-view");
const view = createOrbitView(globe, () => {
  angle.value = "custom";
});
const slider = get("orbit-time");
const play = get("orbit-play");
const playback = createPlayback(play, 40, show);
const chart = get("orbit-errors");
const errors = get("orbit-error").querySelectorAll("b");
const events = get("orbit-events");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const km = (n) => number.format(n >= 100 ? Math.round(n) : n) + " km";
const flights = {
  hohmann:
    "The first burn puts the satellite on an ellipse. At the far end, a second burn makes the orbit circular again, 7,178 km up. This is a Hohmann transfer.",
  plane: "One burn tilts the orbit by 28°. The altitude stays the same. Try the edge-on view.",
  climb: "The engine pushes in the direction of travel for two hours. Watch the tracker keep adjusting as the satellite climbs.",
  phase: "The satellite takes one longer lap. It rejoins its original orbit 83° behind where it would have been.",
  coast: "The satellite stays on its starting orbit. Any drift in the estimate comes from noise in the readings.",
};
let flight;
let frame;
let previewEnd;
let chartWidth;
let chartHeight;

function drawChart() {
  if (!chartWidth) return;
  const ctx = chart.getContext("2d");
  const x = (t) => 40 + ((chartWidth - 52) * t) / flight.frames.at(-1).t;
  const y = (error) => chartHeight - 24 - (Math.log10(Math.max(1, error)) * (chartHeight - 28)) / 4.5;
  ctx.clearRect(0, 0, chartWidth, chartHeight);
  if (flight.blackout) {
    const [start, last] = flight.blackout;
    ctx.fillStyle = "#eebf6420";
    ctx.fillRect(x(start), 0, x(last + flight.cadence) - x(start), y(1));
  }
  ctx.font = "12px dm-sans, sans-serif";
  ctx.fillStyle = "#bac8dd";
  ctx.textAlign = "right";
  for (const [i, label] of ["≤1", "10", "100", "1k", "10k"].entries()) {
    const level = y(10 ** i);
    ctx.fillText(label, 33, level + 4);
    ctx.fillStyle = "#adc4e130";
    ctx.fillRect(x(0), level, chartWidth - 52, 1);
    ctx.fillStyle = "#bac8dd";
  }
  ctx.textAlign = "center";
  for (const minute of [0, 180, 360]) ctx.fillText(minute === 180 ? "180 min" : minute, x(60 * minute), chartHeight - 4);
  ctx.fillRect(x(frame.t), 0, 1, y(1));
  for (const [field, color, dash] of [
    ["baselineError", "#cfdbf3", [4, 3]],
    ["error", "#ffbe60", []],
  ]) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const point of flight.frames) ctx.lineTo(x(point.t), y(point[field]));
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x(frame.t), y(frame[field]), 4, 0, 2 * Math.PI);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function show(index) {
  slider.value = index;
  frame = flight.frames[index];
  view.draw(flight, index);
  drawChart();
  const minute = frame.t / 60 + " min";
  let status = "Between readings";
  if (frame.t === 0) status = "Start";
  if (flight.blackout && frame.t >= flight.blackout[0] && frame.t < flight.blackout[1] + flight.cadence) status = "Readings hidden";
  if (frame.observation) status = frame.before ? "Before reading" : "After reading";
  const burn = flight.events.find((event) => frame.t === event.t);
  if (burn) status = burn.label;
  slider.setAttribute("aria-valuetext", minute + ", " + status);
  get("orbit-minute").textContent = minute;
  errors[0].textContent = km(frame.error);
  errors[1].textContent = km(frame.baselineError);
  const speed = burn?.kick ? "Δv " + number.format(Math.round(1000 * burn.deltaV)) + " m/s" : frame.speed.toFixed(2) + " km/s";
  get("orbit-status").textContent = status + " · " + km(frame.altitude) + " high · " + speed;
  for (const button of events.children) button.setAttribute("aria-pressed", Number(button.value) === index);
}

function jump(index) {
  playback.pause();
  show(index);
}

function landmark(label, index, description) {
  const button = document.createElement("button");
  const when = document.createElement("small");
  when.textContent = flight.frames[index].t / 60 + " min";
  button.append(when, label);
  button.setAttribute("aria-label", when.textContent + ", " + description);
  button.value = index;
  button.onclick = () => jump(index);
  events.append(button);
}

function update() {
  const preset = maneuver.value;
  if (angle.value === "oblique" && !frame) view.setView(angle.value, preset);
  flight = simulate({ preset, blackout: get("orbit-gap").checked, noise: Number(get("orbit-noise").value) });
  get("orbit-description").textContent = flights[preset];
  const firstBurn = flight.events[0]?.t ?? 0;
  const readings = flight.frames.filter((f) => f.observation && f.t > (flight.blackout?.[1] ?? firstBurn)).slice(0, 3);
  const [first, second, third] = readings.map((f) => f.t / 60);
  const misses = readings.map((f) => km(f.priorError)).join(" → ");
  get("orbit-recovery").textContent = `Just before the readings at ${first}, ${second}, and ${third} min, the tracker missed by ${misses}.`;

  // Give the prediction and correction separate stops at the same instant.
  flight.frames = flight.frames.flatMap((f) => (f.observation ? [{ ...f, before: true, estimate: f.prior, error: f.priorError }, f] : [f]));
  slider.max = flight.frames.length - 1;
  events.replaceChildren();
  const [start, end] = flight.events;
  const atBurn = (event) => flight.frames.findIndex((f) => f.t === event.t);
  previewEnd = flight.frames.indexOf(readings[0]) - 1;
  if (start) landmark(preset === "climb" ? "Thrust" : "Burn 1", atBurn(start), start.label);
  landmark("Before", previewEnd, "Before the reading");
  landmark("After", previewEnd + 1, "After the reading");
  if (end) landmark(preset === "climb" ? "Cutoff" : "Burn 2", atBurn(end), end.label);

  const position = frame && flight.frames.findIndex((f) => f.t === frame.t && (!f.observation || !!f.before === !!frame.before));
  jump(position ?? previewEnd);
}

const preset = new URLSearchParams(location.search).get("maneuver");
if (Object.hasOwn(flights, preset)) maneuver.value = preset;

maneuver.onchange = () => {
  frame = null;
  update();
  const url = new URL(location.href);
  url.searchParams.set("maneuver", maneuver.value);
  history.replaceState(null, "", url);
};
get("orbit-gap").onchange = update;
get("orbit-noise").onchange = update;
angle.onchange = () => view.setView(angle.value, maneuver.value);
globe.onkeydown = (event) => {
  const arrows = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] };
  if (!Object.hasOwn(arrows, event.key)) return;
  event.preventDefault();
  view.rotate(...arrows[event.key]);
};
slider.oninput = () => jump(slider.valueAsNumber);
play.onclick = () => {
  preview = false;
  const end = flight.frames.length - 1;
  playback.toggle(slider.valueAsNumber === end ? 0 : slider.valueAsNumber, end);
};
chart.onclick = (event) => {
  const time = (flight.frames.at(-1).t * (event.offsetX - 40)) / (chartWidth - 52);
  const index = flight.frames.findIndex((f) => f.t >= time);
  jump(index < 0 ? flight.frames.length - 1 : index);
};

get("orbit-console").hidden = false;
update();
new ResizeObserver(() => {
  chartWidth = chart.clientWidth;
  chartHeight = chart.clientHeight;
  const density = window.devicePixelRatio;
  chart.width = Math.round(chartWidth * density);
  chart.height = Math.round(chartHeight * density);
  chart.getContext("2d").scale(density, density);
  drawChart();
}).observe(chart);

let preview = !reducedMotion.matches;
new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) playback.pause();
  else if (preview && !document.hidden) {
    preview = false;
    if (slider.valueAsNumber === previewEnd) playback.toggle(Math.max(0, previewEnd - 90), previewEnd);
  }
}).observe(get("orbit-console"));
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) {
    preview = false;
    playback.pause();
  }
});
