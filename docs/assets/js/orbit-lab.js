import { STATIONS, simulate } from "./maneuvers.mjs";
import { createOrbitView } from "./orbit-view.mjs";
import { createPlayback } from "./playback.mjs?v=2";

const get = (id) => document.getElementById(id);
const maneuver = get("maneuver");
const mainSensor = get("orbit-main");
const angle = get("orbit-angle");
const globe = get("orbit-view");
const view = createOrbitView(globe, {
  onRotate: () => {
    angle.value = "custom";
  },
  onPick: (spot) => toggleStation(spot.name ? spot : buildStation(spot)),
  onFlat: () => angle.querySelector("[value=ride]").remove(),
});
const slider = get("orbit-time");
const play = get("orbit-play");
// Fly slower up close, where the ground rushes by.
const playback = createPlayback(
  play,
  () => (riding() ? 110 : 40),
  show,
  (share, start, end) => {
    const [from, to] = [flight.frames[start].t, flight.frames[end].t];
    if (to > from) view.draw(flight, start, from + share * (to - from));
  }
);
const chart = get("orbit-errors");
const errors = get("orbit-error").querySelectorAll("b");
const events = get("orbit-events");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const riding = () => angle.value === "ride";
const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 });
const km = (n) => number.format(n >= 100 ? Math.round(n) : n) + " km";
const list = new Intl.ListFormat("en-US");
const slug = (name) => name.toLowerCase().replaceAll(" ", "-");
const query = new URLSearchParams(location.search);
const requested = (query.get("stations") ?? "").split("_");
const stations = STATIONS.map((place, i) => ({ ...place, seed: i + 1, on: requested.includes(slug(place.name)) }));
let seeds = stations.length;
const flights = {
  hohmann:
    "The first burn puts the satellite on an ellipse. At the far end, a second burn makes the orbit circular again, 7,178 km up. This is a Hohmann transfer.",
  plane: "One burn tilts the orbit by 28°. The altitude stays the same. Try the edge-on view.",
  climb: "The engine pushes in the direction of travel for two hours. Watch the tracker keep adjusting as the satellite climbs.",
  phase: "The satellite takes one longer lap. It rejoins its original orbit 83° behind where it would have been.",
  rendezvous:
    "The satellite climbs to meet another one on a higher, tilted orbit. It tilts at the top, where it’s moving slowest, then brakes to match its speed.",
  coast: "The satellite stays on its starting orbit. Any drift in the estimate comes from noise in the readings.",
};
let flight;
let earlier;
let frame;
let chartWidth;
let chartHeight;

function drawChart() {
  if (!chartWidth) return;
  const ctx = chart.getContext("2d");
  const x = (t) => 40 + ((chartWidth - 52) * t) / flight.frames.at(-1).t;
  const y = (error) => chartHeight - 24 - (Math.log10(Math.max(1, error)) * (chartHeight - 28)) / 4.5;
  ctx.clearRect(0, 0, chartWidth, chartHeight);
  ctx.fillStyle = "#eebf6420";
  for (const [from, to] of flight.gaps) ctx.fillRect(x(from), 0, x(to) - x(from), y(1));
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
  function line(frames, field, color, dash = []) {
    ctx.strokeStyle = color;
    ctx.setLineDash(dash);
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    for (const point of frames) ctx.lineTo(x(point.t), y(point[field]));
    ctx.stroke();
  }
  if (earlier) line(earlier.frames, "error", "#ffbe6066");
  for (const [field, color, dash] of [
    ["baselineError", "#cfdbf3", [4, 3]],
    ...(frame.target ? [["targetDistance", "#c58bff"]] : []),
    ["error", "#ffbe60"],
  ]) {
    line(flight.frames, field, color, dash);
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
  if (flight.gaps.some(([from, to]) => frame.t >= from && frame.t < to)) status = "No readings";
  if (frame.observation) status = (frame.before ? "Before " : "After ") + (frame.readings > 1 ? frame.readings + " readings" : "reading");
  const burn = flight.events.find((event) => frame.t === event.t);
  if (burn) status = burn.label;
  slider.setAttribute("aria-valuetext", minute + ", " + status);
  get("orbit-minute").textContent = minute;
  errors[0].textContent = km(frame.error);
  errors[1].textContent = km(frame.baselineError);
  errors[2].textContent = frame.target ? km(frame.targetDistance) : "";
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

function showStations() {
  const list = get("orbit-stations");
  list.replaceChildren(
    ...stations.map((station) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = station.name;
      button.setAttribute("aria-pressed", station.on);
      button.onclick = () => {
        const place = stations.indexOf(station);
        toggleStation(station);
        list.children[Math.min(place, stations.length - 1)].focus();
      };
      return button;
    })
  );
}

function buildStation({ latitude, longitude }) {
  const side = (n, positive, negative) => Math.round(Math.abs(n)) + "° " + (n < 0 ? negative : positive);
  seeds += 1;
  const station = { name: side(latitude, "N", "S") + ", " + side(longitude, "E", "W"), latitude, longitude, seed: seeds, on: false, placed: true };
  stations.push(station);
  return station;
}

function toggleStation(station) {
  station.on = !station.on;
  if (station.placed && !station.on) stations.splice(stations.indexOf(station), 1);
  showStations();
  saveLink();
  update((station.on ? "Adding " : "Removing ") + station.name);
}

function saveLink() {
  const url = new URL(location.href);
  const on = stations.filter((station) => station.on && !station.placed).map((station) => slug(station.name));
  url.searchParams.set("maneuver", maneuver.value);
  url.searchParams.delete("stations");
  url.searchParams.delete("view");
  if (on.length) url.searchParams.set("stations", on.join("_"));
  if (riding()) url.searchParams.set("view", "ride");
  history.replaceState(null, "", url);
}

// Pass what changed to compare the new flight with the one before it.
function update(change) {
  playback.pause();
  if (!change) frame = null;
  const preset = maneuver.value;
  if (angle.value === "oblique" && !frame) view.setView(angle.value, preset);
  earlier = change ? flight : null;
  flight = simulate({
    preset,
    mainSensor: mainSensor.value,
    noise: Number(get("orbit-noise").value),
    stations: stations.filter((station) => station.on),
  });
  flight.stations = stations;
  get("orbit-description").textContent = flights[preset];
  get("orbit-console").classList.toggle("has-target", !!flight.frames[0].target);

  const average = km(flight.average);
  const moved = earlier && km(earlier.average) !== average;
  const verb = earlier && flight.average < earlier.average ? "cut" : "raised";
  let summary = `On average, the tracker is off by ${average}.`;
  if (earlier)
    summary = moved
      ? `${change} ${verb} the average tracker error from ${km(earlier.average)} to ${average}.`
      : `${change} left the average tracker error at ${average}.`;
  get("orbit-average").textContent = `${summary} It gets a reading ${flight.seen} out of ${flight.chances} times.`;

  const since = flight.events[0]?.t ?? flight.gaps[0]?.[0] ?? 0;
  const readings = flight.frames.filter((f) => f.observation && f.t > since).slice(0, 3);
  const times = list.format(readings.map((f) => String(f.t / 60)));
  const misses = readings.map((f) => km(f.priorError)).join(" → ");
  get("orbit-recovery").textContent = readings.length
    ? `Just before the reading${readings.length > 1 ? "s" : ""} at ${times} min, the tracker missed by ${misses}.`
    : "No sensor sees the satellite" + (flight.events.length ? " after it burns." : ".");

  // Give the prediction and correction separate stops at the same instant.
  flight.frames = flight.frames.flatMap((f) => (f.observation ? [{ ...f, before: true, estimate: f.prior, error: f.priorError }, f] : [f]));
  slider.max = flight.frames.length - 1;
  const beforeReading = readings.length ? flight.frames.indexOf(readings[0]) - 1 : flight.frames.length - 1;
  const landmarks = flight.events.map((event) => [event.name, flight.frames.findIndex((f) => f.t === event.t), event.label]);
  if (readings.length) landmarks.push(["Before", beforeReading, "Before the reading"], ["After", beforeReading + 1, "After the reading"]);
  events.replaceChildren();
  for (const mark of landmarks.sort((a, b) => a[1] - b[1])) landmark(...mark);

  const position = frame && flight.frames.findIndex((f) => f.t === frame.t && (!f.observation || !!f.before === !!frame.before));
  const opening = riding() ? flight.frames.findIndex((f) => f.t === (flight.events[0]?.t ?? 1800) + 120) : beforeReading;
  show(position ?? opening);
}

const preset = query.get("maneuver");
if (Object.hasOwn(flights, preset)) maneuver.value = preset;

angle.value = query.get("view") === "ride" && angle.querySelector("[value=ride]") ? "ride" : "oblique";
if (riding()) view.setView("ride");

maneuver.onchange = () => {
  update();
  saveLink();
};
mainSensor.onchange = () => update("Changing the main sensor");
get("orbit-noise").onchange = () => update("Changing the noise");
angle.onchange = () => {
  playback.pause();
  view.setView(angle.value, maneuver.value);
  saveLink();
};
for (const [id, factor] of [
  ["orbit-closer", 1.35],
  ["orbit-farther", 1 / 1.35],
])
  get(id).onclick = () => view.enlarge(factor);
globe.onkeydown = (event) => {
  if (event.key === "+" || event.key === "=") return view.enlarge(1.2);
  if (event.key === "-") return view.enlarge(1 / 1.2);
  const arrows = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, 10], ArrowDown: [0, -10] };
  if (!Object.hasOwn(arrows, event.key)) return;
  event.preventDefault();
  view.rotate(...arrows[event.key]);
};
slider.oninput = () => jump(slider.valueAsNumber);
play.onclick = () => {
  const end = flight.frames.length - 1;
  playback.toggle(slider.valueAsNumber === end ? 0 : slider.valueAsNumber, end);
};
chart.onclick = (event) => {
  const time = (flight.frames.at(-1).t * (event.offsetX - 40)) / (chartWidth - 52);
  const index = flight.frames.findIndex((f) => f.t >= time);
  jump(index < 0 ? flight.frames.length - 1 : index);
};

const stacked = matchMedia("(max-width: 850px)");
function orderControls() {
  const stage = globe.closest(".orbit-stage");
  const ground = get("orbit-stations").closest(".orbit-ground");
  const sensors = mainSensor.closest(".orbit-sensors");
  const active = document.activeElement;
  if (stacked.matches) stage.after(ground, sensors);
  else stage.before(sensors, ground);
  if (active !== document.activeElement) active.focus();
}
if (stacked.matches) orderControls();
stacked.addEventListener("change", orderControls);

get("orbit-console").hidden = false;
showStations();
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

new IntersectionObserver(([entry]) => {
  if (!entry.isIntersecting) playback.pause();
}).observe(get("orbit-console"));
reducedMotion.addEventListener("change", () => {
  if (reducedMotion.matches) playback.pause();
});
