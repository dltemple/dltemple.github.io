import { EARTH_RADIUS } from "./maneuvers.mjs";

const tau = Math.PI * 2;
const radians = Math.PI / 180;
const mint = "#77f8de";
const amber = "#ffbe60";
const silver = "#cfdbf3";
const siderealDay = 86164;

function createEarth(redraw) {
  const surface = document.createElement("canvas");
  const context = surface.getContext("2d");
  const image = new Image();
  let map, globe, source, light, haze, elevation, offset;
  image.onload = () => {
    surface.width = image.naturalWidth;
    surface.height = image.naturalHeight;
    context.drawImage(image, 0, 0);
    map = context.getImageData(0, 0, surface.width, surface.height);
    redraw();
  };
  image.src = new URL("../img/blue-marble.jpg", import.meta.url).href;

  // Invert the orthographic projection once. Earth's rotation then shifts only longitude.
  function prepare(size, tilt) {
    elevation = tilt;
    surface.width = surface.height = size;
    globe = context.createImageData(size, size);
    source = new Int32Array(size * size).fill(-1);
    light = new Float32Array(size * size);
    haze = new Float32Array(size * size);
    const sin = Math.sin(tilt);
    const cos = Math.cos(tilt);
    for (let i = 0; i < source.length; i++) {
      const x = (2 * (i % size) + 1) / size - 1;
      const y = 1 - (2 * Math.floor(i / size) + 1) / size;
      const depth = 1 - x * x - y * y;
      if (depth <= 0) continue;
      const z = Math.sqrt(depth);
      const latitude = Math.asin(y * cos + z * sin);
      const longitude = Math.atan2(x, z * cos - y * sin);
      const u = Math.floor((0.5 + longitude / tau) * map.width) % map.width;
      const v = Math.min(map.height - 1, Math.floor((0.5 - latitude / Math.PI) * map.height));
      source[i] = v * map.width + u;
      const daylight = Math.max(0, -0.58 * x + 0.42 * y + 0.69 * z);
      light[i] = 0.11 + 1.12 * Math.sqrt(daylight);
      haze[i] = light[i] * (0.32 + 1.6 * (1 - z) ** 3);
      globe.data[4 * i + 3] = 255;
    }
    offset = null;
  }

  return function drawEarth(ctx, radius, tilt, angle, time, density) {
    const glow = ctx.createRadialGradient(0, 0, radius * 0.98, 0, 0, radius * 1.15);
    glow.addColorStop(0, "#153359");
    glow.addColorStop(0.12, "#68c8ff");
    glow.addColorStop(0.21, "#318fff45");
    glow.addColorStop(1, "#318fff00");
    ctx.fillStyle = glow;
    ctx.fillRect(-1.15 * radius, -1.15 * radius, 2.3 * radius, 2.3 * radius);
    if (!map) return;
    const size = Math.min(512, Math.ceil(2 * radius * density));
    if (globe?.width !== size || elevation !== tilt) prepare(size, tilt);
    const turns = (angle + 7 * radians) / tau - time / siderealDay;
    const shift = Math.floor((turns - Math.floor(turns)) * map.width);
    if (offset !== shift) {
      offset = shift;
      for (let i = 0; i < source.length; i++) {
        const pixel = source[i];
        if (pixel < 0) continue;
        const wrap = (pixel % map.width) + offset >= map.width ? map.width : 0;
        const j = (pixel + offset - wrap) * 4;
        globe.data[4 * i] = 4 + map.data[j] * light[i] + 24 * haze[i];
        globe.data[4 * i + 1] = 12 + map.data[j + 1] * light[i] + 76 * haze[i];
        globe.data[4 * i + 2] = 27 + map.data[j + 2] * light[i] + 130 * haze[i];
      }
      context.putImageData(globe, 0, 0);
    }
    ctx.drawImage(surface, -radius, -radius, 2 * radius, 2 * radius);
  };
}

export function createOrbitView(canvas, onRotate) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const earth = createEarth(render);
  let simulation, index, lap, positions, radius, width, height, density;
  let angle = 20 * radians;
  let tilt = 53 * radians;

  function project() {
    const sin = Math.sin(angle);
    const cos = Math.cos(angle);
    const up = Math.sin(tilt);
    const front = Math.cos(tilt);
    let maxX = EARTH_RADIUS;
    let maxY = EARTH_RADIUS;

    function point([x, y, z]) {
      const near = x * sin - y * cos;
      const right = x * cos + y * sin;
      const down = near * up - z * front;
      maxX = Math.max(maxX, Math.abs(right));
      maxY = Math.max(maxY, Math.abs(down));
      return { x: right, y: down, back: near * front + z * up < 0 };
    }

    const { frames } = simulation;
    positions = {
      truth: frames.map((f) => point(f.truth)),
      estimate: frames.map((f) => point(f.estimate)),
      baseline: frames.map((f) => point(f.baseline)),
    };
    // Draw only the first lap of the circular baseline so the dashes stay distinct.
    const period = (tau * Math.hypot(...frames[0].baseline)) / frames[0].speed;
    lap = frames.findIndex((frame) => frame.t >= period);
    const scale = Math.min((width / 2 - 14) / maxX, (height / 2 - 14) / maxY);
    radius = EARTH_RADIUS * scale;
    for (const path of Object.values(positions)) {
      for (const p of path) {
        p.x *= scale;
        p.y *= scale;
        p.hidden = p.back && Math.hypot(p.x, p.y) < radius;
      }
    }
  }

  function trail(path, start, end, color, weight, dash, back) {
    ctx.beginPath();
    const first = path[start];
    ctx.moveTo(first.x, first.y);
    for (let i = start + 1; i <= end; i++) {
      const p = path[i];
      if (p.back === back) ctx.lineTo(p.x, p.y);
      else ctx.moveTo(p.x, p.y);
    }
    ctx.setLineDash(dash);
    ctx.lineWidth = weight;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function marker(p, color, shape, size) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.beginPath();
    if (shape === "circle") ctx.arc(0, 0, size, 0, tau);
    else {
      if (shape === "diamond") ctx.rotate(Math.PI / 4);
      ctx.rect(-size, -size, 2 * size, 2 * size);
    }
    if (p.hidden) ctx.globalAlpha = 0.65;
    ctx.strokeStyle = "#061325";
    ctx.lineWidth = 4;
    ctx.stroke();
    if (shape !== "diamond" && !p.hidden) {
      ctx.fillStyle = color;
      ctx.fill();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  function render() {
    if (!simulation || !(width > 28 && height > 28)) return;
    if (!positions) project();
    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.fillStyle = "#071326";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#cfdbf370";
    for (let i = 0; i < 135; i++) {
      const size = i % 7 ? 1 : 1.5;
      ctx.fillRect(((i * 0.618034) % 1) * width, ((i * i * 0.414214) % 1) * height, size, size);
    }
    ctx.translate(width / 2, height / 2);
    ctx.lineJoin = "round";
    const { truth, estimate, baseline } = positions;
    const actual = truth[index];
    const tracked = estimate[index];
    const frame = simulation.frames[index];
    for (const back of [true, false]) {
      if (!back) earth(ctx, radius, tilt, angle, frame.t, density);
      trail(truth, index, truth.length - 1, mint + "70", 1.5, [], back);
      trail(baseline, 0, lap, silver + "c0", 1.5, [6, 5], back);
      trail(truth, 0, index, mint, 2.4, [], back);
      trail(estimate, Math.max(0, index - 30), index, amber, 1.8, [3, 3], back);
    }
    if (Math.hypot(actual.x - tracked.x, actual.y - tracked.y) > 12) {
      trail([actual, tracked], 0, 1, amber, 1.5, [2, 3], tracked.back);
    }
    const size = width < 400 ? 3.6 : 4.6;
    const burn = simulation.events.findLast((event) => event.t <= frame.t);
    if (burn?.acceleration || (burn?.kick && frame.t < burn.t + 360)) {
      const progress = burn.kick ? (frame.t - burn.t) / 360 : 0;
      ctx.beginPath();
      ctx.arc(actual.x, actual.y, size + 11 + 14 * progress, 0, tau);
      ctx.strokeStyle = mint;
      ctx.globalAlpha = (actual.hidden ? 0.5 : 0.9) * (1 - progress);
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    marker(baseline[index], silver, "square", size * 0.8);
    marker(tracked, amber, "diamond", size + 2);
    marker(actual, mint, "circle", size);
  }

  function refresh() {
    positions = null;
    render();
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    density = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
    refresh();
  }

  function rotate(horizontal, vertical) {
    angle += radians * horizontal;
    tilt = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, tilt + radians * vertical));
    refresh();
    onRotate?.();
  }

  let drag;
  canvas.addEventListener("pointerdown", (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    drag = event;
  });
  canvas.addEventListener("pointermove", (event) => {
    if (event.pointerId !== drag?.pointerId || !canvas.hasPointerCapture(event.pointerId)) return;
    rotate((180 * (drag.clientX - event.clientX)) / width, (180 * (event.clientY - drag.clientY)) / height);
    drag = event;
  });
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    draw(data, frameIndex) {
      if (simulation !== data) positions = null;
      simulation = data;
      index = frameIndex;
      render();
    },
    setView(name, preset) {
      const oblique = preset === "plane" ? [80, 17] : [20, 53];
      const [longitude, elevation] = { oblique, overhead: [0, 90], side: [0, 0] }[name];
      angle = longitude * radians;
      tilt = elevation * radians;
      refresh();
    },
    rotate,
  };
}
