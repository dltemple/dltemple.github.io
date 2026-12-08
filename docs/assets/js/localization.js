import { localize } from "./range-localization.js";

const demo = document.querySelector("#beacon");
const canvas = demo.querySelector("canvas");
const handle = demo.querySelector(".station-c");
const ctx = canvas.getContext("2d");
const settings = [...demo.querySelectorAll("input[type=range]")];
const station = demo.querySelector("#stationY");
const heat = document.createElement("canvas");
const palette = ["#11242d", "#257980", "#43ccac", "#f4c15c", "#fff6cb"];
const heatCtx = heat.getContext("2d");
heat.width = 256;
const gradient = heatCtx.createLinearGradient(0, 0, 255, 0);
palette.forEach((color, i) => gradient.addColorStop(i / (palette.length - 1), color));
heatCtx.fillStyle = gradient;
heatCtx.fillRect(0, 0, 256, 1);
const colors = heatCtx.getImageData(0, 0, 256, 1).data;
demo.querySelector(".locator-key i").style.background = "linear-gradient(to right," + palette.join(",") + ")";

let result;
function selected(name) {
  return demo.querySelector('input[name="' + name + '"]:checked').value;
}
function choose(name, value) {
  demo.querySelector('input[name="' + name + '"][value="' + value + '"]').checked = true;
}

function paintDensity(estimate) {
  const { size, extent } = result;
  heat.width = heat.height = size;
  const pixels = heatCtx.createImageData(size, size);
  const [[xx, xy], [, yy]] = estimate.covariance;
  const det = xx * yy - xy * xy;
  for (let row = 0; row < size; row++) {
    const dy = (((row + 0.5) * 2) / size - 1) * extent - estimate.mean[1];
    for (let col = 0; col < size; col++) {
      const dx = (((col + 0.5) * 2) / size - 1) * extent - estimate.mean[0];
      const density = estimate.mass
        ? estimate.mass[row * size + col] / estimate.peak
        : Math.exp((-0.5 * (yy * dx * dx - 2 * xy * dx * dy + xx * dy * dy)) / det);
      const color = 4 * Math.round(255 * Math.sqrt(density));
      const dest = 4 * ((size - 1 - row) * size + col);
      for (let i = 0; i < 4; i++) pixels.data[dest + i] = colors[color + i];
    }
  }
  heatCtx.putImageData(pixels, 0, 0);
}

function draw() {
  const w = canvas.clientWidth;
  const { extent, truth, stations, readings, steps } = result;
  const count = Number(selected("step"));
  const estimate = steps[count][selected("model")];
  const scale = w / (extent * 2);
  const point = ([x, y]) => [(extent + x) * scale, (extent - y) * scale];
  canvas.width = canvas.height = Math.round(w * devicePixelRatio);
  ctx.scale(canvas.width / w, canvas.width / w);
  ctx.drawImage(heat, 0, 0, w, w);
  ctx.font = "600 13px system-ui";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  function segment(x, y, x2, y2) {
    ctx.moveTo(x, y);
    ctx.lineTo(x2, y2);
  }
  ctx.strokeStyle = "#ffffff15";
  ctx.beginPath();
  for (let i = 1; i < 8; i++) {
    segment((w * i) / 8, 0, (w * i) / 8, w);
    segment(0, (w * i) / 8, w, (w * i) / 8);
  }
  ctx.stroke();
  ctx.strokeStyle = "#ffffff80";
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  segment(0, w / 2, w, w / 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = "white";
  ctx.fillText("↑ N", 24, 18);
  ctx.fillText("50 m", w / 8 + 16, w - 28);
  ctx.beginPath();
  segment(16, w - 14, w / 4 + 16, w - 14);
  ctx.stroke();
  for (let i = 0; i < count; i++) {
    ctx.beginPath();
    ctx.arc(...point(stations[i]), readings[i] * scale, 0, 2 * Math.PI);
    ctx.stroke();
  }
  stations.slice(0, 2).forEach((position, i) => {
    const [x, y] = point(position);
    ctx.beginPath();
    ctx.arc(x, y, 12, 0, 2 * Math.PI);
    ctx.fillStyle = i < count ? "white" : palette[0];
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = i < count ? palette[0] : "white";
    ctx.fillText("AB"[i], x, y);
  });
  handle.style.top = point(stations[2])[1] + "px";
  handle.classList.toggle("active", count === 3);
  const [bx, by] = point(truth);
  const [mx, my] = point(estimate.mean);
  ctx.beginPath();
  ctx.moveTo(bx, by - 11);
  ctx.lineTo(bx + 11, by);
  ctx.lineTo(bx, by + 11);
  ctx.lineTo(bx - 11, by);
  ctx.closePath();
  segment(mx - 5, my - 5, mx + 5, my + 5);
  segment(mx - 5, my + 5, mx + 5, my - 5);
  ctx.lineWidth = 5;
  ctx.strokeStyle = palette[0];
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.strokeStyle = "white";
  ctx.stroke();
}

function probability(p) {
  if (p < 0.001) return "<0.1%";
  if (p > 0.999) return ">99.9%";
  return (p * 100).toFixed(1) + "%";
}
function compare() {
  const count = Number(selected("step"));
  const estimates = result.steps[count];
  for (const radio of demo.querySelectorAll("input[name=model]")) {
    const estimate = estimates[radio.value];
    const [name, north, error] = radio.parentElement.querySelectorAll("span");
    north.textContent = probability(estimate.above);
    error.textContent = estimate.error.toFixed(1) + " m";
    const label = name.textContent + ", " + north.textContent + " probability north of the line, distance from mean to beacon " + error.textContent;
    radio.setAttribute("aria-label", label);
    if (radio.checked) {
      const offMap = estimate.mean.some((v) => Math.abs(v) > result.extent);
      const reading = count === 0 ? "Before any readings." : "ABC"[count - 1] + " reads " + result.readings[count - 1].toFixed(1) + " m.";
      const location = estimate.mean.map((v) => Number(v.toFixed(1))).join(", ");
      const status = reading + " Mean (" + location + ") m" + (offMap ? " lies outside the map." : ".");
      demo.querySelector(".locator-status").textContent = status;
      canvas.setAttribute("aria-label", label + ". " + status + " Beacon at (16, 39) m.");
      paintDensity(estimate);
    }
  }
  draw();
}

function update() {
  const options = {};
  for (const input of settings) {
    const v = input.valueAsNumber;
    options[input.id] = v;
    let value = Math.abs(v) + " m";
    if (input.id !== "noise") value = v === 0 ? "On the line" : value + (v > 0 ? " north" : " south");
    input.previousElementSibling.querySelector("span").textContent = value;
    input.setAttribute("aria-valuetext", value);
  }
  result = localize(options);
  compare();
}

demo.addEventListener("input", ({ target }) => {
  if (target.type === "radio") return compare();
  if (target === station) choose("step", 3);
  update();
});
function preset(step, prior) {
  settings.forEach((input) => (input.value = input.defaultValue));
  demo.querySelector("#priorY").value = prior;
  choose("step", step);
  choose("model", "grid");
  update();
}
demo.querySelector("button").onclick = () => preset(2, 0);
document.querySelectorAll("a[data-prior]").forEach((link) => {
  link.href = "#beacon";
  link.onclick = () => preset(3, link.dataset.prior);
});
handle.onpointerdown = (event) => {
  handle.setPointerCapture(event.pointerId);
  choose("step", 3);
  compare();
};
handle.onpointermove = (event) => {
  if (!handle.hasPointerCapture(event.pointerId)) return;
  const bounds = canvas.getBoundingClientRect();
  const y = Math.round(result.extent * (1 - (2 * (event.clientY - bounds.top)) / bounds.height));
  const previous = station.value;
  station.value = Math.abs(y) < 2 ? 0 : y;
  if (station.value !== previous) update();
};

demo.hidden = false;
update();
window.addEventListener("resize", draw);
