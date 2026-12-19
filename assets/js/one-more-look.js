import { compare, preferredLook } from "./observation-budget.mjs";

const get = (id) => document.getElementById(id);
const km = (value) => value.toFixed(2) + " km";

function showPairs(groups) {
  const viewer = get("sighting");
  const orbit = get("orbit-number");
  const buttons = [...viewer.querySelectorAll(".sighting-options button")];
  let index = orbit.valueAsNumber - 1;

  function showLook(action) {
    const pair = groups[index];
    buttons.forEach((b, i) => b.setAttribute("aria-pressed", i === action));
    for (const cause of ["fault", "burn"]) {
      const panel = get("score-" + cause);
      const result = pair[cause];
      const offset = result.residual[action].toFixed(1);
      panel.querySelector(".offset").textContent = action === 3 ? "Range offset " + offset + " m" : "Angular offset " + offset + "″";
      const p = result.bank.burn[action] * 100;
      const display = p > 99.9 ? ">99.9" : p < 0.1 ? "<0.1" : p.toFixed(1);
      panel.querySelector(".chance").textContent = display + "%";
      panel.querySelector(".probability i").style.width = p + "%";
      panel.querySelector(".miss").textContent = km(result.bank.error[action]);
    }
    const best = preferredLook(pair.fault.bank.risk);
    const choice = buttons[best].querySelector("b").textContent.toLowerCase();
    get("model-choice").textContent = action
      ? "Before seeing the reading, the Bayesian filter chose " + (best === 3 ? "" : "the ") + choice + "."
      : "The Bayesian filter gives the same odds in both cases. Try any one reading.";
  }

  function showOrbit() {
    const pair = groups[index];
    get("alert-reading").textContent =
      "The fifth sighting is " + pair.fault.residual[0].toFixed(1) + " arcseconds off the reference orbit in both cases.";
    pair.seconds.forEach((seconds, i) => {
      buttons[i + 1].querySelector("small").textContent = seconds.toFixed(1) + " s later";
    });
    showLook(0);
  }
  orbit.max = groups.length;
  orbit.oninput = () => {
    if (!orbit.validity.valid || !orbit.value) return;
    index = orbit.valueAsNumber - 1;
    showOrbit();
  };
  orbit.onblur = () => {
    orbit.value = index + 1;
  };
  get("another-orbit").onclick = () => {
    index = (index + 1) % groups.length;
    orbit.value = index + 1;
    showOrbit();
  };
  buttons.forEach((button, i) => {
    button.onclick = () => showLook(i);
  });
  showOrbit();
  viewer.hidden = false;
}

function showBudgets(samples) {
  const panel = get("look-budget");
  const canvas = get("budget-chart");
  const slider = get("reading-budget");
  const ctx = canvas.getContext("2d");
  const labels = [...panel.querySelectorAll(".budget-key dd")];
  const colors = labels.map((label) => getComputedStyle(label).color);
  const step = Number(slider.step);
  let curve;

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.scale(dpr, dpr);
    const x = (percent) => 44 + ((width - 66) * percent) / 100;
    const y = (error) => height - 28 - ((height - 42) * (error - 20)) / 25;
    ctx.font = "13px dm-sans, sans-serif";
    ctx.fillStyle = "#645f55";
    ctx.strokeStyle = "#dad6cb";
    ctx.textAlign = "right";
    for (let error = 20; error <= 45; error += 5) {
      ctx.beginPath();
      ctx.moveTo(x(0), y(error));
      ctx.lineTo(x(100), y(error));
      ctx.stroke();
      ctx.fillText(error + (error === 45 ? " km" : ""), x(0) - 4, y(error) + 4);
    }
    ctx.textAlign = "center";
    for (const percent of [0, 25, 50, 75, 100]) ctx.fillText(percent + "%", x(percent), height - 4);
    const cursor = slider.valueAsNumber;
    ctx.strokeStyle = "#514f49";
    ctx.beginPath();
    ctx.moveTo(x(cursor), y(45));
    ctx.lineTo(x(cursor), y(20));
    ctx.stroke();

    for (const [i, style] of [[], [4, 3], [2, 3]].entries()) {
      ctx.strokeStyle = colors[i];
      ctx.setLineDash(style);
      ctx.lineWidth = i === 0 ? 3.5 : 2;
      ctx.beginPath();
      curve.forEach((point, j) => ctx.lineTo(x(j * step), y(point.scores[i])));
      ctx.stroke();
      ctx.fillStyle = colors[i];
      ctx.beginPath();
      ctx.arc(x(cursor), y(curve[cursor / step].scores[i]), i === 0 ? 6 : 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function updateBudget() {
    const { gain, scores } = curve[slider.valueAsNumber / step];
    const count = gain.looks + " / 768";
    slider.setAttribute("aria-valuetext", count + " passes");
    panel.querySelector(".reading-budget b").textContent = count;
    labels.forEach((label, i) => {
      label.textContent = km(scores[i]);
    });
    get("look-decisions").textContent = gain.right + " right · " + gain.wrong + " wrong · " + gain.deferred + " deferred";
    draw();
  }

  function updateModel() {
    const groups = samples[get("budget-sample").value];
    curve = [];
    for (let percent = 0; percent <= 100; percent += step) {
      const { gain, uncertainty, uniform } = compare(groups, get("budget-model").value, percent, Number(get("look-confidence").value));
      curve.push({ gain, scores: [gain.rmse, uncertainty.rmse, uniform] });
    }
    updateBudget();
  }

  slider.oninput = updateBudget;
  for (const select of panel.querySelectorAll("select")) select.onchange = updateModel;
  canvas.onclick = (event) => {
    const { left, width } = canvas.getBoundingClientRect();
    slider.value = (100 * (event.clientX - left - 44)) / (width - 66);
    updateBudget();
  };
  panel.hidden = false;
  updateModel();
  new ResizeObserver(draw).observe(canvas);
}

async function loadExamples() {
  let data;
  try {
    const response = await fetch(get("look-data").href);
    if (!response.ok) throw new Error(response.statusText);
    data = await response.json();
  } catch {
    get("look-unavailable").hidden = false;
    for (const panel of document.querySelectorAll(".sighting[hidden]")) panel.style.display = "none";
    return;
  }
  showPairs(data.test);
  showBudgets(data);
}
loadExamples();
