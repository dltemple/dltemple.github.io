(() => {
  const fps = 60;
  const duration = 10;

  function trajectory(upper, lower, mass1, mass2, gravity, drag) {
    const ratio = mass2 / (mass1 + mass2);

    function dynamics([a, b, u, v]) {
      const sine = Math.sin(a - b);
      const cosine = Math.cos(a - b);
      const upperForce = -gravity * Math.sin(a) - ratio * v * v * sine;
      const lowerForce = -gravity * Math.sin(b) + u * u * sine;
      const upperAccel = (upperForce - ratio * cosine * lowerForce) / (1 - ratio * cosine * cosine);
      const lowerAccel = lowerForce - cosine * upperAccel;
      return [u, v, upperAccel - drag * u, lowerAccel - drag * v];
    }

    function rungeKutta4(state, dt) {
      const k1 = dynamics(state);
      const k2 = dynamics(state.map((x, i) => x + (k1[i] * dt) / 2));
      const k3 = dynamics(state.map((x, i) => x + (k2[i] * dt) / 2));
      const k4 = dynamics(state.map((x, i) => x + k3[i] * dt));
      return state.map((x, i) => x + (dt / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
    }

    // Roundoff in sin(π) would tip a perfectly balanced upright pendulum.
    const stationary = gravity === 0 || (upper % 180 === 0 && lower % 180 === 0);
    const points = [];
    let state = [(upper * Math.PI) / 180, (lower * Math.PI) / 180, 0, 0];
    for (let frame = 0; frame <= duration * fps; frame++) {
      const [a, b] = state;
      const x = Math.sin(a);
      const y = Math.cos(a);
      points.push({ x, y, tipX: x + Math.sin(b), tipY: y + Math.cos(b) });
      if (stationary || frame === duration * fps) continue;
      for (let step = 0; step < 8; step++) state = rungeKutta4(state, 1 / (8 * fps));
    }
    return points;
  }

  const panel = document.querySelector(".pendulum");
  const style = getComputedStyle(panel);
  const rust = style.getPropertyValue("--accent").trim();
  const teal = style.getPropertyValue("--teal").trim();
  const ink = style.getPropertyValue("--ink").trim();
  const line = style.getPropertyValue("--line").trim();
  const stage = document.querySelector("#swings");
  const graph = document.querySelector("#gap");
  const time = document.querySelector("#elapsed");
  const distance = document.querySelector("#distance");
  const play = document.querySelector("#play");
  const seek = document.querySelector("#seek");
  const release = document.querySelector("#release");
  const presets = release.querySelectorAll("button");
  const last = fps * duration;
  const chartLeft = 52;
  const chartRight = 14;

  let reference, offset, gaps, axisMax;
  let frame = 8 * fps;
  let playing = false;
  let preview = true;
  let animation;

  function formatGap(meters) {
    if (meters === 0) return "0 m";
    if (meters < 0.00001) return "<0.01 mm";
    if (meters < 0.01) return (meters * 1000).toFixed(2) + " mm";
    return meters.toFixed(2) + " m";
  }

  function calculate() {
    for (const input of release.querySelectorAll("input")) {
      const text = input.value + input.dataset.unit;
      input.previousElementSibling.value = text;
      input.setAttribute("aria-valuetext", text);
    }
    const value = (id) => release.elements[id].valueAsNumber;
    const model = ["upper-mass", "lower-mass", "gravity", "drag"].map(value);
    reference = trajectory(value("upper"), value("lower"), ...model);
    offset = trajectory(value("upper"), value("lower") + value("offset"), ...model);
    gaps = reference.map(({ tipX, tipY }, i) => Math.hypot(tipX - offset[i].tipX, tipY - offset[i].tipY));
    const peak = Math.max(...gaps);
    axisMax = [0.001, 0.003, 0.01, 0.03, 0.1, 0.3, 1, 2, 4].find((limit) => limit >= peak);
    graph.setAttribute("aria-label", "Tip distance over ten seconds. Largest sampled distance " + formatGap(peak));
    draw();
  }

  function context(canvas) {
    const dpr = window.devicePixelRatio || 1;
    const width = Math.round(canvas.clientWidth * dpr);
    const height = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    return ctx;
  }

  function circle(ctx, x, y, radius, fill) {
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, 2 * Math.PI);
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.stroke();
  }

  function drawSwings() {
    const ctx = context(stage);
    const scale = (Math.min(stage.clientWidth, stage.clientHeight) - 32) / 4;
    ctx.translate(stage.clientWidth / 2, stage.clientHeight / 2);
    ctx.lineWidth = 1;
    ctx.strokeStyle = line;
    circle(ctx, 0, 0, 2 * scale);
    circle(ctx, 0, 0, scale);

    function trail(points, color) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      const length = 3 * fps;
      for (let i = Math.max(1, frame - length + 1); i <= frame; i++) {
        ctx.globalAlpha = 0.8 * (1 - (frame - i) / length);
        ctx.beginPath();
        ctx.moveTo(scale * points[i - 1].tipX, scale * points[i - 1].tipY);
        ctx.lineTo(scale * points[i].tipX, scale * points[i].tipY);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    function rods(point, color, dashed) {
      const { x, y, tipX, tipY } = point;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      if (dashed) ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(scale * x, scale * y);
      ctx.lineTo(scale * tipX, scale * tipY);
      ctx.stroke();
      ctx.setLineDash([]);
      circle(ctx, scale * x, scale * y, 6, dashed ? "white" : color);
      circle(ctx, scale * tipX, scale * tipY, 9, dashed ? "white" : color);
    }
    trail(reference, rust);
    trail(offset, teal);
    rods(reference[frame], rust, false);
    rods(offset[frame], teal, true);
    ctx.strokeStyle = ink;
    circle(ctx, 0, 0, 4, ink);
  }

  function drawGraph() {
    const ctx = context(graph);
    const width = graph.clientWidth - chartLeft - chartRight;
    const baseline = graph.clientHeight - 25;
    const x = (i) => chartLeft + (width * i) / last;
    const y = (gap) => baseline - ((baseline - 16) * gap) / axisMax;
    ctx.lineWidth = 1;
    ctx.strokeStyle = line;
    ctx.fillStyle = ink;
    ctx.font = "13px dm-sans, sans-serif";
    ctx.textAlign = "right";
    for (const gap of [0, axisMax / 2, axisMax]) {
      ctx.beginPath();
      ctx.moveTo(x(0), y(gap));
      ctx.lineTo(x(last), y(gap));
      ctx.stroke();
    }
    const scaleLabel = axisMax < 0.01 ? axisMax * 1000 + " mm" : axisMax + " m";
    ctx.fillText(scaleLabel, chartLeft - 6, 20);
    ctx.fillText("0", chartLeft - 6, baseline + 4);
    ctx.textAlign = "center";
    for (const second of [0, 5, 10]) ctx.fillText(second + " s", x(second * fps), baseline + 20);
    ctx.strokeStyle = ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    gaps.forEach((gap, i) => ctx.lineTo(x(i), y(gap)));
    ctx.stroke();
    ctx.lineTo(x(last), baseline);
    ctx.lineTo(x(0), baseline);
    ctx.fillStyle = ink;
    ctx.globalAlpha = 0.07;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = rust;
    ctx.beginPath();
    ctx.moveTo(x(frame), 16);
    ctx.lineTo(x(frame), baseline);
    ctx.stroke();
    ctx.strokeStyle = "white";
    circle(ctx, x(frame), y(gaps[frame]), 5, rust);
  }

  function draw() {
    drawSwings();
    drawGraph();
    seek.value = frame;
    time.textContent = (frame / fps).toFixed(2) + " s";
    distance.textContent = formatGap(gaps[frame]);
    seek.setAttribute("aria-valuetext", time.textContent + ", tip distance " + distance.textContent);
  }

  function pause() {
    playing = false;
    preview = false;
    cancelAnimationFrame(animation);
    play.textContent = frame === last ? "Replay" : "Play";
  }

  play.onclick = () => {
    if (playing) {
      pause();
      return;
    }
    if (preview || frame === last) frame = 0;
    playing = true;
    preview = false;
    play.textContent = "Pause";
    const start = performance.now() - (frame * 1000) / fps;
    function advance(now) {
      frame = Math.min(last, Math.max(frame, Math.round(((now - start) * fps) / 1000)));
      draw();
      if (frame === last) pause();
      else animation = requestAnimationFrame(advance);
    }
    animation = requestAnimationFrame(advance);
  };

  seek.oninput = () => {
    frame = seek.valueAsNumber;
    pause();
    draw();
  };

  function scrub(event) {
    if (!graph.hasPointerCapture(event.pointerId)) return;
    const fraction = (event.clientX - graph.getBoundingClientRect().left - chartLeft) / (graph.clientWidth - chartLeft - chartRight);
    seek.value = Math.round(fraction * last);
    seek.oninput();
  }
  graph.onpointerdown = (event) => {
    graph.setPointerCapture(event.pointerId);
    scrub(event);
  };
  graph.onpointermove = scrub;

  function reset(preset) {
    frame = 0;
    pause();
    presets.forEach((button) => button.setAttribute("aria-pressed", button === preset));
    calculate();
  }
  release.oninput = () => reset();
  presets.forEach((button) => {
    button.onclick = () => {
      release.reset();
      release.elements.upper.value = button.dataset.angle;
      reset(button);
    };
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden && playing) pause();
  });

  panel.hidden = false;
  calculate();
  new ResizeObserver(draw).observe(stage);
})();
