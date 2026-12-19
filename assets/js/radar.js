(async () => {
  const { noiseSequences, simulate, rmse } = await import("./radar-core.mjs");
  const demo = document.querySelector(".radar");
  const canvas = demo.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const second = demo.querySelector("#radar-second");
  const noise = demo.querySelector("#radar-noise");
  const accel = demo.querySelector("#radar-accel");
  const blackout = demo.querySelector("#radar-blackout");
  const hindsight = demo.querySelector("#radar-hindsight");
  const end = Number(second.max);
  const css = getComputedStyle(demo);
  const color = (name) => css.getPropertyValue("--" + name).trim();
  const ink = color("ink");
  const teal = color("teal");
  const accent = color("accent");
  const violet = color("smoother");
  const muted = color("muted");
  const left = 40;
  const right = 18;

  const [draws] = noiseSequences(1);
  let samples;
  function drawChart() {
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    const top = 32;
    const bottom = height - 31;
    const x = (t) => left + ((width - left - right) * t) / end;
    const y = (distance) => bottom - ((bottom - top) * (distance - 50)) / 200;

    function line(x1, y1, x2, y2) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    function point(sample, key, radius, fill) {
      ctx.beginPath();
      ctx.arc(x(sample.t), y(sample[key]), radius, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.fill();
    }

    function trace(key, stroke, dash) {
      ctx.beginPath();
      samples.forEach((sample) => ctx.lineTo(x(sample.t), y(sample[key])));
      ctx.setLineDash(dash);
      ctx.strokeStyle = stroke;
      ctx.stroke();
    }

    ctx.fillStyle = "#f3efe5";
    ctx.fillRect(x(35), top, x(45) - x(35), bottom - top);
    ctx.font = "13px dm-sans, sans-serif";
    ctx.fillStyle = muted;
    ctx.strokeStyle = "#e4e2d9";
    ctx.textBaseline = "middle";
    ctx.fillText("Range (m)", 0, 12);
    ctx.textAlign = "right";
    for (let i = 50; i <= 250; i += 50) {
      ctx.fillText(i, left - 8, y(i));
      line(x(0), y(i), x(end), y(i));
    }
    ctx.textAlign = "center";
    ctx.fillText(blackout.checked ? "Radar gap" : "Wind shift", x(40), 12);
    for (let t = 0; t <= end; t += 20) ctx.fillText(t + " s", x(t), bottom + 19);

    const selected = samples[second.value];
    ctx.strokeStyle = muted;
    line(x(selected.t), top, x(selected.t), bottom);
    for (const sample of samples) {
      if (sample.reading !== null) point(sample, "reading", width < 380 ? 2 : 2.7, teal);
    }
    ctx.lineWidth = 2.5;
    ctx.lineJoin = "round";
    trace("truth", ink, [6, 4]);
    trace("range", accent, []);
    if (hindsight.checked) {
      ctx.lineCap = "round";
      trace("smoothed", violet, [1, 5]);
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = "white";
    ctx.lineWidth = 2;
    if (selected.reading !== null) {
      point(selected, "reading", 5, teal);
      ctx.stroke();
    }
    point(selected, "range", 6, accent);
    ctx.stroke();
    if (hindsight.checked) {
      point(selected, "smoothed", 4, violet);
      ctx.stroke();
    }
  }

  function setValue(input, label, value) {
    input.setAttribute("aria-valuetext", value);
    demo.querySelector(label).textContent = value;
  }

  function meters(n) {
    return n.toFixed(1) + " m";
  }

  function inspect() {
    const { t, prediction, reading, range, gain, truth, smoothed } = samples[second.value];
    setValue(second, "#radar-time-value", t + " s");
    const step =
      reading === null
        ? `No reading. The filter predicts ${meters(range)}.`
        : `The filter predicts ${meters(prediction.range)}. Radar reads ${meters(reading)}. A gain of ${(100 * gain).toFixed(
            1
          )}% gives an estimate of ${meters(range)}.`;
    const revision = hindsight.checked ? ` The smoother estimates ${meters(smoothed)}.` : "";
    demo.querySelector("#radar-step").textContent = step + revision + ` The true range is ${meters(truth)}.`;
    drawChart();
  }

  function update() {
    const radarSD = Number(noise.value);
    const accelerationSD = Number((10 ** Number(accel.value)).toPrecision(2));
    samples = simulate(draws, { radarSD, accelerationSD, gap: blackout.checked ? 11 : 0 });
    setValue(noise, "#radar-noise-value", radarSD + " m");
    setValue(accel, "#radar-accel-value", accelerationSD + " m/s²");
    const observed = samples.filter((s) => s.reading !== null);
    demo.querySelector("#radar-raw-error").textContent = meters(rmse(observed, "reading"));
    demo.querySelector("#radar-filter-error").textContent = meters(rmse(observed, "range"));
    demo.querySelector("#radar-smooth-error").textContent = meters(rmse(observed, "smoothed"));
    if (blackout.checked) {
      const gap = samples.filter((s) => s.reading === null);
      demo.querySelector("#radar-filter-gap").textContent = meters(rmse(gap, "range"));
      demo.querySelector("#radar-smooth-gap").textContent = meters(rmse(gap, "smoothed"));
    }
    inspect();
  }

  function inspectAt(event) {
    const bounds = canvas.getBoundingClientRect();
    const fraction = (event.clientX - bounds.left - left) / (bounds.width - left - right);
    second.value = Math.round(fraction * end);
    inspect();
  }

  canvas.onpointerdown = (event) => {
    canvas.setPointerCapture(event.pointerId);
    inspectAt(event);
  };
  canvas.onpointermove = (event) => {
    if (canvas.hasPointerCapture(event.pointerId)) inspectAt(event);
  };
  second.oninput = inspect;
  noise.oninput = accel.oninput = update;
  blackout.onchange = update;
  hindsight.onchange = inspect;
  demo.querySelector("button").onclick = () => {
    for (const input of [noise, accel, second]) input.value = input.defaultValue;
    blackout.checked = hindsight.checked = false;
    update();
  };

  demo.hidden = false;
  update();
  window.addEventListener("resize", drawChart);
  document.fonts.ready.then(drawChart);
})();
