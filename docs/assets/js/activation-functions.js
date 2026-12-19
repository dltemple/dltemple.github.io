(() => {
  const sigmoid = (x) => 1 / (1 + Math.exp(-x));

  function rectifier(x, leak) {
    if (x === 0) return [0, null];
    return x < 0 ? [leak * x, leak] : [x, 1];
  }

  const functions = {
    JaSIN(x, cycles) {
      const b = 1.2;
      if (Math.abs(x) >= 2 * b) return [0, Math.abs(x) === 2 * b ? null : 0];
      const phase = (x * cycles) / b;
      const zero = 2 * Math.round(phase / 2);
      const direction = zero % 4 === 0 ? 1 : -1;
      const corner = Math.abs(Math.abs(phase - zero) - 1) < 1e-12;
      return [direction * b * (phase - zero), corner ? null : direction * cycles];
    },
    FINER(x, omega) {
      const phase = omega * (1 + Math.abs(x)) * x;
      return [Math.sin(phase), omega * (1 + 2 * Math.abs(x)) * Math.cos(phase)];
    },
    Snake(x, a) {
      return [x + Math.sin(a * x) ** 2 / a, 1 + Math.sin(2 * a * x)];
    },
    HTAF(x, gain) {
      const t = Math.tanh(1.5 * x);
      const y = sigmoid(gain * t);
      return [y, 1.5 * gain * (1 - t * t) * y * (1 - y)];
    },
    Tanh(x) {
      const y = Math.tanh(x);
      return [y, 1 - y * y];
    },
    Sigmoid(x) {
      const y = sigmoid(x);
      return [y, y * (1 - y)];
    },
    ReLU: (x) => rectifier(x, 0),
    "Leaky ReLU": (x) => rectifier(x, 0.01),
    ELU: (x) => (x < 0 ? [Math.expm1(x), Math.exp(x)] : [x, 1]),
    Swish(x) {
      const s = sigmoid(x);
      return [x * s, s + x * s * (1 - s)];
    },
  };

  const parameters = {
    JaSIN: { label: "Cycles n", min: 1, max: 4, step: 1, initial: 2 },
    FINER: { label: "Scale ω", min: 0.1, max: 1.5, step: 0.05, initial: 0.6 },
    Snake: { label: "Scale a", min: 0.25, max: 4, step: 0.05, initial: 2 },
    HTAF: { label: "Gain α₁", min: 1, max: 12, step: 0.5, initial: 6 },
  };

  const panel = document.querySelector(".activations");
  const slider = panel.querySelector("#activation-x");
  const charts = panel.querySelectorAll("canvas");
  const selects = [...panel.querySelectorAll("select")];
  const knobs = [...panel.querySelectorAll(".activation-parameter input")];
  const style = getComputedStyle(panel);
  const colors = ["--accent", "--teal"].map((key) => style.getPropertyValue(key).trim());
  const left = 44;
  const right = 16;
  const inputs = Array.from({ length: 1001 }, (_, i) => (i - 500) / 100);
  let curves;
  let axes;

  function format(value) {
    if (value === null) return "undefined";
    if (Math.abs(value) > 1e-14 && Math.abs(value) < 0.0001) return value.toExponential(1).replaceAll("-", "−");
    return String(Number(value.toFixed(4))).replace("-", "−");
  }

  function axis(metric) {
    const values = curves.flatMap((curve) => curve.map((pair) => pair[metric]));
    const low = Math.min(0, ...values);
    const high = Math.max(0, ...values);
    const roughStep = (high - low || 1) / 6;
    const scale = 10 ** Math.floor(Math.log10(roughStep));
    const step = [1, 2, 2.5, 5, 10].find((n) => n * scale >= roughStep) * scale;
    const ticks = [];
    for (let i = Math.ceil(low / step - 0.05); i <= high / step + 0.05; i++) ticks.push(i * step);
    return { low: Math.min(low, ticks[0]), high: Math.max(high || step, ticks.at(-1)), ticks };
  }

  function draw(canvas, metric, sample) {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    const scale = window.devicePixelRatio;
    if (canvas.width !== Math.round(width * scale)) canvas.width = Math.round(width * scale);
    if (canvas.height !== Math.round(height * scale)) canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext("2d");
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(scale, scale);

    const x = inputs[sample];
    const { low, high, ticks } = axes[metric];
    const top = 12;
    const bottom = height - 28;
    const xPixel = (value) => left + ((value + 5) / 10) * (width - left - right);
    const yPixel = (value) => bottom - ((value - low) / (high - low)) * (bottom - top);

    function line(x1, y1, x2, y2) {
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.font = "12px system-ui";
    ctx.fillStyle = style.getPropertyValue("--muted").trim();
    ctx.textBaseline = "middle";
    ctx.textAlign = "right";
    for (const tick of ticks) {
      ctx.strokeStyle = tick === 0 ? "#afa99e" : "#edeae5";
      line(left, yPixel(tick), width - right, yPixel(tick));
      ctx.fillText(format(tick), left - 8, yPixel(tick));
    }
    ctx.textAlign = "center";
    for (let tick = -5; tick <= 5; tick++) {
      ctx.strokeStyle = tick === 0 ? "#afa99e" : "#edeae5";
      line(xPixel(tick), top, xPixel(tick), bottom);
      if (width >= 360 || tick === 0 || Math.abs(tick) % 2 === 1) {
        ctx.fillText(format(tick), xPixel(tick), bottom + 17);
      }
    }

    ctx.strokeStyle = ctx.fillStyle;
    ctx.setLineDash([3, 3]);
    line(xPixel(x), top, xPixel(x), bottom);

    const corners = [];
    curves.forEach((curve, index) => {
      ctx.lineWidth = 2.75;
      ctx.strokeStyle = colors[index];
      ctx.setLineDash(index === 0 ? [] : [7, 4]);
      ctx.beginPath();
      for (let i = 0; i < inputs.length; i++) {
        const value = curve[i][metric];
        if (value === null) {
          const before = curve[i - 1][metric];
          const after = curve[i + 1][metric];
          ctx.lineTo(xPixel(inputs[i]), yPixel(before));
          ctx.moveTo(xPixel(inputs[i]), yPixel(after));
          corners.push({ input: inputs[i], before, after, index });
        } else {
          ctx.lineTo(xPixel(inputs[i]), yPixel(value));
        }
      }
      ctx.stroke();
    });

    function mark(input, value, radius, fill, stroke) {
      ctx.beginPath();
      ctx.arc(xPixel(input), yPixel(value), radius, 0, 2 * Math.PI);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.fill();
      ctx.stroke();
    }

    ctx.setLineDash([]);
    ctx.lineWidth = 1.5;
    for (const { input, before, after, index } of corners) {
      for (const value of [before, after]) mark(input, value, 4 - index, "white", colors[index]);
    }
    curves.forEach((curve, index) => {
      const value = curve[sample][metric];
      if (value !== null) mark(x, value, 7 - 2 * index, colors[index], "white");
      canvas.previousElementSibling.querySelectorAll("span")[index].textContent = format(value);
    });
    ctx.restore();
  }

  function update() {
    const x = slider.valueAsNumber;
    const sample = Math.round(x * 100) + 500;
    slider.nextElementSibling.textContent = format(x);
    const values = curves.map((curve, index) => {
      const [output, slope] = curve[sample];
      return `${selects[index].value} output ${format(output)}, slope ${format(slope)}`;
    });
    slider.setAttribute("aria-valuetext", [format(x), ...values].join(". "));
    charts.forEach((canvas, metric) => draw(canvas, metric, sample));
  }

  function calculate() {
    curves = selects.map((select, index) => {
      const knob = knobs[index];
      const parameter = knob.valueAsNumber;
      knob.nextElementSibling.textContent = format(parameter);
      return inputs.map((x) => functions[select.value](x, parameter));
    });
    axes = [axis(0), axis(1)];
    update();
  }

  function configure(select, index) {
    const parameter = parameters[select.value];
    const knob = knobs[index];
    knob.parentElement.hidden = !parameter;
    if (!parameter) return;
    knob.previousElementSibling.textContent = parameter.label;
    knob.setAttribute("aria-label", `${index === 0 ? "First" : "Second"} function, ${select.value} ${parameter.label}`);
    knob.min = parameter.min;
    knob.max = parameter.max;
    knob.step = parameter.step;
    knob.value = parameter.initial;
  }

  selects.forEach((select, index) => {
    for (const name of Object.keys(functions)) select.add(new Option(name, name));
    select.selectedIndex = index;
    configure(select, index);
    select.addEventListener("change", () => {
      configure(select, index);
      calculate();
    });
    knobs[index].addEventListener("input", calculate);
  });
  charts.forEach((canvas) => {
    function inspect(event) {
      const rect = canvas.getBoundingClientRect();
      const fraction = (event.clientX - rect.left - left) / (rect.width - left - right);
      slider.value = (10 * fraction - 5).toFixed(2);
      update();
    }
    canvas.addEventListener("pointerdown", (event) => {
      canvas.setPointerCapture(event.pointerId);
      inspect(event);
    });
    canvas.addEventListener("pointermove", (event) => {
      if (canvas.hasPointerCapture(event.pointerId)) inspect(event);
    });
  });
  slider.addEventListener("input", update);
  document.querySelectorAll("a[data-input]").forEach((example) => {
    example.href = "#activation-x";
    example.addEventListener("click", (event) => {
      event.preventDefault();
      selects[0].value = example.dataset.first;
      selects[1].value = example.dataset.second;
      selects.forEach(configure);
      slider.value = example.dataset.input;
      calculate();
      slider.focus({ preventScroll: true });
      panel.scrollIntoView({ block: "start" });
    });
  });
  panel.hidden = false;
  calculate();
  const observer = new ResizeObserver(update);
  charts.forEach((canvas) => observer.observe(canvas));
})();
