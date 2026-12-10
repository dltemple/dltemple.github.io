import { meridian } from "./maneuvers.mjs";
import { dot } from "./vectors.mjs";

const tau = 2 * Math.PI;

// Draw Earth without a graphics card: an even, softly lit globe seen from far away.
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
  image.src = new URL("../orbit/ground-1024.webp", import.meta.url).href;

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
    const turns = (angle + meridian(time)) / tau - 0.25;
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

// Draws the same scene as orbit-scene.mjs, from the same description, with a plain canvas.
export function createFlat(canvas, redraw) {
  const ctx = canvas.getContext("2d", { alpha: false });
  const earth = createEarth(redraw);
  return {
    flat: true,
    draw({ camera, time, density, paths, crafts }) {
      const [width, height] = [canvas.width / density, canvas.height / density];
      const away = Math.hypot(...camera.eye);
      const scale = height / (2 * camera.lens[1] * away);
      const out = camera.forward.map((n) => -n);
      const show = (p) => [dot(p, camera.right) * scale, -dot(p, camera.up) * scale];
      ctx.setTransform(density, 0, 0, density, 0, 0);
      ctx.fillStyle = "#071326";
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = "#cfdbf370";
      for (let i = 0; i < 135; i++) {
        const size = i % 7 ? 1 : 1.5;
        ctx.fillRect(((i * 0.618034) % 1) * width, ((i * i * 0.414214) % 1) * height, size, size);
      }
      ctx.translate(width / 2 - dot(camera.eye, camera.right) * scale, height / 2 + dot(camera.eye, camera.up) * scale);
      ctx.lineJoin = "round";
      for (const back of [true, false]) {
        if (!back) earth(ctx, scale, Math.asin(out[2]), Math.atan2(camera.right[1], camera.right[0]), time, density);
        for (const { points, tint, width: weight = 1, past = 1, future = past, dash } of paths) {
          ctx.strokeStyle = `rgb(${tint.map((n) => Math.round(255 * n))})`;
          ctx.lineWidth = weight;
          ctx.setLineDash(dash ? [5, 4] : []);
          for (const before of [true, false]) {
            ctx.globalAlpha = before ? past : future;
            ctx.beginPath();
            points.forEach((p, i) => {
              if (i && before === p[3] <= time && back === dot(p, out) < 0) ctx.lineTo(...show(p));
              else ctx.moveTo(...show(p));
            });
            ctx.stroke();
          }
        }
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "white";
        for (const { home } of crafts) {
          if (back === dot(home, out) >= 0) continue;
          ctx.beginPath();
          ctx.arc(...show(home), 3.5, 0, tau);
          ctx.fill();
        }
      }
    },
  };
}
