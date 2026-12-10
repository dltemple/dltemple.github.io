import { EARTH_RADIUS, groundPosition, meridian } from "./maneuvers.mjs";
import { createFlat } from "./orbit-flat.mjs";
import { createScene } from "./orbit-scene.mjs";
import { blend, cross, dot, unit } from "./vectors.mjs";

const tau = Math.PI * 2;
const radians = Math.PI / 180;
const meter = 1 / (1000 * EARTH_RADIUS);
const span = 15.6; // the satellite's width, in meters
const colors = { mint: "#77f8de", amber: "#ffbe60", silver: "#cfdbf3", violet: "#c58bff" };
const light = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const clamp = (n, low, high) => Math.max(low, Math.min(high, n));
const smooth = (n) => clamp(n, 0, 1) ** 2 * (3 - 2 * clamp(n, 0, 1));

function createPainter(canvas, redraw) {
  try {
    const scene = createScene(canvas, redraw);
    if (scene) return scene;
  } catch (error) {
    console.warn(error);
  }
  // A canvas that has tried WebGL can't switch to 2D, so start over with a new one.
  const fresh = canvas.cloneNode();
  canvas.replaceWith(fresh);
  return createFlat(fresh, redraw);
}

// onRotate runs after a drag. onPick gets a station that was clicked, or the latitude and longitude of a bare spot.
// onFlat runs if this device can only draw the simple globe, which has no ride-along view.
export function createOrbitView(canvas, { onRotate, onPick, onFlat }) {
  const ctx = canvas.getContext("2d");
  const backdrop = document.createElement("canvas");
  backdrop.setAttribute("aria-hidden", "true");
  canvas.before(backdrop);
  let painter = createPainter(backdrop, redraw);
  let flight, lines, courses, laps, time, index, gliding, width, height, density, camera, request;
  let markers = [];
  let labels = [];
  const touches = new Map();
  let riding = false;
  let angle = 20 * radians;
  let tilt = 53 * radians;
  let zoom = 1;
  // Where the camera sits when it rides along: to the side of the satellite's path, and above the horizon.
  let yaw, dip;

  if (painter.flat) onFlat();
  backdrop.addEventListener("webglcontextlost", () => {
    const fresh = backdrop.cloneNode();
    screen().replaceWith(fresh);
    painter = createFlat(fresh, redraw);
    riding = false;
    onFlat();
    resize();
  });

  const screen = () => canvas.previousSibling;

  function redraw() {
    request ??= requestAnimationFrame((now) => {
      request = undefined;
      keepUp(now);
      render();
    });
  }

  // While things move, draw fewer pixels if the graphics can't keep up. A still picture always gets them all.
  let [share, pace, last] = [1, 16, 0];
  function keepUp(now) {
    const gap = now - last;
    last = now;
    const moving = gliding || touches.size > 0;
    if (moving && gap < 250) pace += (gap - pace) / 20;
    if (pace > 34 && share > 0.4) [share, pace] = [0.7 * share, 16];
    const size = [width, height].map((n) => Math.round(n * density * (moving ? share : 1)));
    if (screen().width !== size[0]) [screen().width, screen().height] = size;
  }

  // Keep positions in Earth radii, with the time beside each one.
  function load(data) {
    flight = data;
    const { frames } = data;
    const line = (key) => frames.map((f) => [...f[key].map((n) => n / EARTH_RADIUS), f.t]);
    lines = { truth: line("truth"), estimate: line("estimate"), baseline: line("baseline") };
    if (frames[0].target) lines.target = line("target");
    // Which way each satellite is heading. Skip over frames at the same instant, just before and after a reading.
    const course = (points) =>
      points.map(([, , , t], k) => {
        let [a, b] = [k, k];
        while (a > 0 && points[a][3] === t) a--;
        while (b < points.length - 1 && points[b][3] === t) b++;
        return unit(blend([1, points[b]], [-1, points[a]]));
      });
    courses = { truth: course(lines.truth), target: lines.target && course(lines.target) };
    // Draw one lap of each circular orbit so the dashes stay distinct.
    const lap = (points) => {
      const turn = points.map((p) => dot(p, points[0]));
      const half = turn.findIndex((n) => n < 0);
      const end = turn.findIndex((n, i) => i > half && n > 0);
      const full = turn.findIndex((n, i) => i > end && n < turn[i - 1]);
      return full < 0 ? points : points.slice(0, full + 1);
    };
    laps = { baseline: lap(lines.baseline), target: lines.target && lap(lines.target) };
  }

  // The frame to show. During playback, also how far along we are to the next one.
  function locate() {
    const { frames } = flight;
    if (!gliding) return [index, 0];
    const i = clamp(
      frames.findLastIndex((f) => f.t <= time),
      0,
      frames.length - 2
    );
    return [i, clamp((time - frames[i].t) / (frames[i + 1].t - frames[i].t || 1), 0, 1)];
  }

  function wideCamera() {
    const [ca, sa, ct, st] = [Math.cos(angle), Math.sin(angle), Math.cos(tilt), Math.sin(tilt)];
    const out = [sa * ct, -ca * ct, st];
    const right = [ca, sa, 0];
    const up = [-sa * st, ca * st, ct];
    const tangent = painter.flat ? 0.004 : 0.25;
    const lens = [(tangent * width) / height, tangent];
    const margin = Math.min(30, 0.07 * Math.min(width, height));
    const room = [lens[0] * (1 - (2 * margin) / width), lens[1] * (1 - (2 * margin) / height)];
    // Find the closest spot that fits Earth and every path, and slide sideways to center them.
    const everything = [...Object.values(lines).flat(), right, up, blend([-1, right]), blend([-1, up])];
    const fits = [right, up].map((axis, k) => {
      let [high, low] = [-Infinity, Infinity];
      for (const p of everything) {
        const [across, near] = [dot(p, axis), room[k] * dot(p, out)];
        high = Math.max(high, across + near);
        low = Math.min(low, across - near);
      }
      return { back: (high - low) / (2 * room[k]), slide: (high + low) / 2 };
    });
    const back = Math.max(1.15, Math.max(...fits.map((fit) => fit.back)) / zoom);
    const eye = blend([back, out], [fits[0].slide / zoom, right], [fits[1].slide / zoom, up]);
    return { eye, right, up, forward: blend([-1, out]), lens };
  }

  // `beside` is the way to a second satellite, in meters, when there's one close enough to share the picture.
  function rideCamera(home, { front, side, up: away }, beside) {
    const down = Math.acos(1 / Math.hypot(...home)) + dip;
    const forward = blend([Math.cos(down) * Math.cos(yaw), front], [Math.cos(down) * Math.sin(yaw), side], [-Math.sin(down), away]);
    const right = unit(cross(forward, away));
    const up = cross(right, forward);
    const tangent = width < 500 ? 0.42 : 0.364;
    const far = clamp((beside ? 44 : 24) / zoom, 11, 90);
    const from = beside ? blend([far, forward], [-0.5, beside]) : blend([far, forward], [-0.06 * far, up]);
    return { eye: blend([1, home], [-meter, from]), right, up, forward, lens: [(tangent * width) / height, tangent], from };
  }

  // The part of the path on this side of Earth. Up close, earlier laps would run right past the camera.
  function stretch(i) {
    const home = unit(lines.truth[i].slice(0, 3));
    const gone = (p) => dot(p, home) < -0.6 * Math.hypot(...p.slice(0, 3));
    const after = lines.truth.findIndex((p, k) => k > i && gone(p));
    return [lines.truth.findLastIndex((p, k) => k < i && gone(p)) + 1, after < 0 ? lines.truth.length : after];
  }

  // The local directions at a point on the orbit: along the path, across it, and away from Earth.
  function directions(key, i, share, home) {
    const ahead = blend([1 - share, courses[key][i]], [share, courses[key][Math.min(i + 1, courses[key].length - 1)]]);
    const up = unit(home);
    const side = unit(cross(up, ahead));
    return { front: cross(side, up), side, up };
  }

  // Point the engine for each burn a few minutes early, and swing back afterward.
  function attitude({ front, up }) {
    let forward = front;
    for (const { t, kick } of flight.events) {
      const turned = kick ? smooth((time - t + 420) / 300) * (1 - smooth((time - t - 360) / 300)) : 0;
      if (turned) forward = unit(blend([1 - turned, front], [turned, unit(kick)], [2 * turned * (1 - turned), up]));
    }
    const top = unit(blend([1, up], [-dot(up, forward), forward]));
    return [forward, cross(top, forward), top];
  }

  function burning() {
    const event = flight.events.findLast((burn) => burn.t <= time);
    if (event?.acceleration) return 0.8;
    return event?.kick ? 1 - smooth((time - event.t - 180) / 180) : 0;
  }

  function project(p) {
    const from = blend([1, p], [-1, camera.eye]);
    const ahead = dot(from, camera.forward);
    const far = Math.hypot(...from);
    const along = -dot(camera.eye, from) / far;
    return {
      x: (width / 2) * (1 + dot(from, camera.right) / (ahead * camera.lens[0])),
      y: (height / 2) * (1 - dot(from, camera.up) / (ahead * camera.lens[1])),
      ahead,
      hidden: ahead < 0 || (along > 0 && along < far && dot(camera.eye, camera.eye) - along ** 2 < 1),
    };
  }

  function marker({ x, y, hidden, ahead }, color, shape, size, label) {
    const top = y;
    if (ahead < 0 || x < -20 || y < -20 || x > width + 20 || y > height + 20) return;
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = hidden ? 0.45 : 1;
    ctx.beginPath();
    if (shape === "circle") ctx.arc(0, 0, size, 0, tau);
    else {
      if (shape === "diamond") ctx.rotate(Math.PI / 4);
      ctx.rect(-size, -size, 2 * size, 2 * size);
    }
    ctx.strokeStyle = "#020814b0";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    if (label) {
      if (shape === "diamond") ctx.rotate(-Math.PI / 4);
      ctx.font = "13px dm-sans, sans-serif";
      ctx.textBaseline = "middle";
      ctx.textAlign = x > width - 130 ? "right" : "left";
      const side = ctx.textAlign === "right" ? -1 : 1;
      // Move a label down if it would cover another one.
      while (labels.some((spot) => Math.abs(spot.x - x) < 190 && Math.abs(spot.y - y) < 26)) y += 13;
      labels.push({ x, y });
      ctx.translate(0, y - top);
      ctx.fillStyle = "#020814b8";
      ctx.beginPath();
      ctx.roundRect(side * (size + 7), -12, side * (ctx.measureText(label).width + 14), 24, 6);
      ctx.fill();
      ctx.fillStyle = color;
      ctx.fillText(label, side * (size + 14), 1);
    }
    ctx.restore();
  }

  function drawStation({ station, x, y }) {
    const size = width < 400 ? 4.5 : 5.5;
    ctx.beginPath();
    ctx.moveTo(x, y - size * 1.2);
    ctx.lineTo(x + size, y + size * 0.7);
    ctx.lineTo(x - size, y + size * 0.7);
    ctx.closePath();
    ctx.strokeStyle = "#061325";
    ctx.lineWidth = 4;
    ctx.stroke();
    ctx.strokeStyle = "white";
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = station.on ? 1 : 0.6;
    ctx.stroke();
    if (station.on) {
      ctx.fillStyle = "white";
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function render() {
    if (!flight || !(width > 28 && height > 28)) return;
    const [i, share] = locate();
    const here = (key) => blend([1 - share, lines[key][i]], [share, lines[key][share ? i + 1 : i]]);
    const now = { truth: here("truth"), estimate: here("estimate"), baseline: here("baseline"), target: lines.target && here("target") };
    const local = directions("truth", i, share, now.truth);
    // Park the target beside the satellite once they meet. They would overlap otherwise.
    const gap = now.target && blend([1 / meter, now.target], [-1 / meter, now.truth]);
    const beside = gap && Math.hypot(...gap) < 3000 && blend([1, gap], [6, local.front], [-17, local.side], [2, local.up]);
    camera = riding ? rideCamera(now.truth, local, beside || undefined) : wideCamera();
    const burn = burning();
    const axes = attitude(local);

    // Stop each path exactly at the satellite, even between frames.
    const [first, last] = riding ? stretch(i) : [0, lines.truth.length];
    const through = [...lines.truth.slice(first, i + 1), [...now.truth, time], ...lines.truth.slice(i + 1, last)];
    const recent = [...lines.estimate.slice(Math.max(0, i - 30), i + 1), [...now.estimate, time]];
    const faint = riding ? 0.4 : 1;
    const paths = [
      { points: laps.baseline, tint: light(colors.silver), width: 1.5, past: 0.75 * faint, dash: [240, 0.28] },
      { points: through, tint: light(colors.mint), width: 2.2, past: 1, future: 0.42 },
      { points: recent, tint: light(colors.amber), width: 1.8, past: 1, dash: [120, 0.3] },
    ];
    if (laps.target) paths.splice(1, 0, { points: laps.target, tint: light(colors.violet), width: 1.5, past: 0.7 * faint });

    const frame = flight.frames[i];
    markers = flight.stations.map((station) => {
      const place = groundPosition(station, time).map((n) => n / EARTH_RADIUS);
      if (frame.watching.includes(station)) {
        paths.push({
          points: [
            [...place, 0],
            [...now.truth, 0],
          ],
          tint: [1, 1, 1],
          width: 1.2,
          past: 0.75,
        });
      }
      return { station, ...project(place) };
    });

    const crafts = [];
    const spots = Object.fromEntries(
      Object.entries(now)
        .filter(([, p]) => p)
        .map(([key, p]) => [key, project(p)])
    );
    if (riding) {
      crafts.push({ home: now.truth, from: camera.from, scale: 1, axes, burn });
      if (beside) {
        const axes = [local.front, cross(local.up, local.front), local.up];
        crafts.unshift({ home: now.target, from: blend([1, camera.from], [1, beside]), scale: 1, axes });
      }
    } else {
      const size = width < 500 ? 46 : 78;
      const add = (key, pose, fire = 0) => {
        const from = blend([1, now[key]], [-1, camera.eye]);
        const scale = (size * 2 * camera.lens[1] * spots[key].ahead) / (span * height);
        if (!spots[key].hidden) crafts.push({ home: now[key], from, scale, axes: pose, burn: fire, fill: 9 });
      };
      if (now.target) {
        const { front, up } = directions("target", i, share, now.target);
        add("target", [front, cross(up, front), up]);
      }
      add("truth", axes, burn);
    }
    painter.draw({ camera, time, density: screen().width / width, paths, crafts, steps: width < 500 ? 12 : 18 });

    ctx.setTransform(density, 0, 0, density, 0, 0);
    ctx.clearRect(0, 0, width, height);
    labels = [];
    markers.filter((spot) => !spot.hidden).forEach(drawStation);
    const far = (key) => Math.hypot(...blend([1, now[key]], [-1, now.truth])) * EARTH_RADIUS;
    const size = width < 500 ? 4 : 5;
    const ring = width < 500 ? 15 : 20;
    if (riding) {
      const named = (key, name, color, shape) => {
        if (far(key) > 1) marker(spots[key], color, shape, size + 1, `${name}, ${Math.round(far(key)).toLocaleString("en-US")} km away`);
      };
      named("baseline", "Original orbit", colors.silver, "square");
      if (now.target) named("target", "Target", colors.violet, "circle");
      named("estimate", "Tracker", colors.amber, "diamond");
      return;
    }
    const event = flight.events.findLast((burn) => burn.t <= time);
    if (event?.acceleration || (event?.kick && time < event.t + 360)) {
      const progress = event.kick ? (time - event.t) / 360 : 0;
      marker(
        spots.truth,
        colors.mint +
          Math.round(255 * (1 - progress))
            .toString(16)
            .padStart(2, "0"),
        "circle",
        ring + 7 + 16 * progress
      );
    }
    marker(spots.baseline, colors.silver, "square", size * 0.7);
    if (now.target) marker(spots.target, colors.violet, "circle", ring);
    marker(spots.truth, colors.mint, "circle", ring);
    marker(spots.estimate, colors.amber, "diamond", size + 1);
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    density = Math.min(2, window.devicePixelRatio || 1);
    for (const layer of [canvas, screen()]) {
      layer.width = Math.round(width * density);
      layer.height = Math.round(height * density);
    }
    render();
  }

  function rotate(horizontal, vertical) {
    if (riding) {
      yaw -= radians * horizontal;
      dip = clamp(dip + radians * vertical, -80 * radians, 60 * radians);
    } else {
      angle += radians * horizontal;
      tilt = clamp(tilt + radians * vertical, -Math.PI / 2, Math.PI / 2);
      onRotate?.();
    }
    redraw();
  }

  function enlarge(factor) {
    zoom = clamp(zoom * factor, riding ? 0.3 : 0.7, riding ? 2.2 : 7);
    redraw();
  }

  function pick({ offsetX, offsetY }) {
    const gap = (spot) => Math.hypot(spot.x - offsetX, spot.y - offsetY);
    const closest = markers.filter((spot) => !spot.hidden).sort((a, b) => gap(a) - gap(b))[0];
    if (closest && gap(closest) < 18) return onPick(closest.station);
    const { eye, right, up, forward, lens } = camera;
    const ray = unit(blend([1, forward], [((2 * offsetX) / width - 1) * lens[0], right], [(1 - (2 * offsetY) / height) * lens[1], up]));
    const along = dot(eye, ray);
    const inside = 1 - dot(eye, eye) + along ** 2;
    if (inside <= 0 || along > 0) return;
    const ground = blend([1, eye], [-along - Math.sqrt(inside), ray]);
    const longitude = (Math.atan2(ground[1], ground[0]) + meridian(time)) / radians;
    onPick({ latitude: Math.asin(clamp(ground[2], -1, 1)) / radians, longitude: ((((longitude + 180) % 360) + 360) % 360) - 180 });
  }

  // One finger or the mouse turns the view. Two fingers, or a trackpad pinch, move closer.
  let press;
  const spread = () => {
    const [a, b] = [...touches.values()];
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  };
  canvas.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    canvas.setPointerCapture(event.pointerId);
    touches.set(event.pointerId, event);
    press = touches.size === 1 ? event : null;
  });
  canvas.addEventListener("pointermove", (event) => {
    const last = touches.get(event.pointerId);
    if (!last) return;
    if (touches.size === 1) {
      rotate((180 * (last.clientX - event.clientX)) / width, (180 * (event.clientY - last.clientY)) / height);
      touches.set(event.pointerId, event);
    } else if (touches.size === 2) {
      const before = spread();
      touches.set(event.pointerId, event);
      enlarge(spread() / before);
    }
  });
  canvas.addEventListener("pointerup", (event) => {
    if (press && Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) < 6) pick(event);
    press = null;
  });
  for (const type of ["pointerup", "pointercancel"]) {
    canvas.addEventListener(type, (event) => {
      touches.delete(event.pointerId);
      redraw();
    });
  }
  canvas.addEventListener(
    "wheel",
    (event) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      enlarge(Math.exp(-event.deltaY / 150));
    },
    { passive: false }
  );
  new ResizeObserver(resize).observe(canvas);
  resize();

  return {
    // Pass a time during playback to draw the moments between frames.
    draw(data, frame, at) {
      if (flight !== data) load(data);
      index = frame;
      gliding = at !== undefined;
      time = at ?? data.frames[frame].t;
      redraw();
    },
    setView(name, preset) {
      riding = name === "ride";
      zoom = 1;
      if (riding) [yaw, dip] = [-38 * radians, 7 * radians];
      else {
        const oblique = { plane: [80, 17], rendezvous: [48, 24] }[preset] ?? [20, 53];
        const [longitude, elevation] = { oblique, overhead: [0, 90], side: [0, 0] }[name];
        angle = longitude * radians;
        tilt = elevation * radians;
      }
      redraw();
    },
    rotate,
    enlarge,
  };
}
