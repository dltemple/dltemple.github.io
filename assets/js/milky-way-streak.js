import * as astro from "./sky.mjs?v=2";

const gold = "#ffbe60";
const mint = "#77f8de";
const silver = "#cfdbf3";
const coral = "#ff8f80";
const slate = "#8fa3c0";
const rule = "#34435b";
const MINUTE = 1 / 1440;
const MONTHS = ["Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const get = (id) => document.getElementById(id);
const readout = (id) => get(id).closest(".night").querySelector(".night-readout");
// Lets the page respond to taps and scrolling between long calculations.
const breathe = () => new Promise((done) => setTimeout(done));
const degrees = (n) => (n < 10 ? n.toFixed(2) : n.toFixed(0)) + "°";

function surface(canvas, draw) {
  const ctx = canvas.getContext("2d");
  let request;
  function paint() {
    const { clientWidth: width, clientHeight: height } = canvas;
    if (!width || !height) return;
    canvas.width = Math.round(width * devicePixelRatio);
    canvas.height = Math.round(height * devicePixelRatio);
    ctx.scale(devicePixelRatio, devicePixelRatio);
    ctx.font = "13px dm-sans, sans-serif";
    ctx.lineJoin = "round";
    draw(ctx, width, height);
  }
  new ResizeObserver(paint).observe(canvas);
  return () => {
    cancelAnimationFrame(request);
    request = requestAnimationFrame(paint);
  };
}

// Draw over a .sky photo using the photo's own pixels.
function over(id, draw) {
  const frame = get(id);
  return surface(frame.querySelector("canvas"), (ctx, width, height) => {
    const style = getComputedStyle(frame);
    const [x, y, w] = ["--x", "--y", "--w"].map((name) => parseFloat(style.getPropertyValue(name)));
    const scale = width / w;
    draw(ctx, (spot) => spot && [(spot[0] - x) * scale, (spot[1] - y) * scale], { width, height, scale });
  });
}

function stroke(ctx, points, color, { width = 2, dash = [], alpha = 1 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  let drawing = false;
  for (const point of points) {
    if (!point) drawing = false;
    else if (drawing) ctx.lineTo(...point);
    else ctx.moveTo(...point);
    drawing = !!point;
  }
  ctx.stroke();
  ctx.restore();
}

function ring(ctx, [x, y], radius, color, width = 2) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.stroke();
}

function dot(ctx, [x, y], radius, color) {
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, 2 * Math.PI);
  ctx.fillStyle = color;
  ctx.fill();
}

function label(ctx, text, [x, y], color = "#f2f7ff", align = "left") {
  ctx.save();
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#071326";
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.restore();
}

// Bracket the line in the photo without covering it.
function bracket(ctx, at, ends) {
  const [a, b] = ends.map(at);
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [x, y] = [(b[1] - a[1]) / length, (a[0] - b[0]) / length];
  const shift = (point, by) => [point[0] + x * by, point[1] + y * by];
  stroke(
    ctx,
    [shift(a, -7), shift(a, -13), shift(b, -13), shift(b, -7)].map((p) => [2 * p[0] - p[0], p[1]]),
    gold
  );
}

// Axes for a small chart. Pass log: true for powers of ten.
function axes(ctx, width, height, { x, y, left = 36, right = 12, bottom = 22, top = 10 }) {
  const part = ([low, high], n, log) => (log ? Math.log(n / low) / Math.log(high / low) : (n - low) / (high - low));
  const across = (n) => left + part(x.range, n) * (width - left - right);
  const up = (n) => height - bottom - part(y.range, n, y.log) * (height - bottom - top);
  ctx.fillStyle = silver;
  for (const [n, text] of y.ticks) {
    stroke(
      ctx,
      [
        [left, up(n)],
        [width - right, up(n)],
      ],
      rule,
      { width: 1 }
    );
    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    ctx.fillText(text, left - 6, up(n));
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  for (const [n, text] of x.ticks) ctx.fillText(text, across(n), height - 6);
  return { across, up };
}

function glide(input, target) {
  const from = input.valueAsNumber;
  const began = performance.now();
  const length = reducedMotion.matches ? 0 : 900;
  function step(now) {
    const t = length ? Math.min(1, (now - began) / length) : 1;
    input.value = from + (target - from) * (1 - (1 - t) ** 3);
    input.dispatchEvent(new Event("input"));
    if (t < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

function showBrightness({ streak }) {
  const input = get("line-second");
  const value = () => {
    const k = streak.seconds.findIndex((second) => second >= input.valueAsNumber - 0.01);
    return streak.light[k];
  };
  const paint = surface(get("line-chart"), (ctx, width, height) => {
    const plot = axes(ctx, width, height, {
      x: { range: [-3, 23], ticks: [0, 5, 10, 15, 20].map((n) => [n, n + " s"]) },
      y: { range: [0, 1.5], ticks: [] },
      left: 0,
      right: 0,
    });
    for (const [level, text, below] of [
      [0, "Dark", -11],
      [1, "Usual brightness", 17],
    ]) {
      stroke(
        ctx,
        [
          [0, plot.up(level)],
          [width, plot.up(level)],
        ],
        rule,
        { width: 1 }
      );
      label(ctx, text, [plot.across(0.8), plot.up(level) + below], silver);
    }
    stroke(
      ctx,
      streak.seconds.map((second, i) => [plot.across(second), plot.up(Math.max(0, streak.light[i]))]),
      gold
    );
    const bump = streak.light.indexOf(Math.max(...streak.light));
    label(ctx, "A star beside the line", [plot.across(streak.seconds[bump]) + 12, plot.up(streak.light[bump]) + 4], silver);
    const x = plot.across(input.valueAsNumber);
    stroke(
      ctx,
      [
        [x, 0],
        [x, plot.up(0)],
      ],
      silver,
      { width: 1 }
    );
    dot(ctx, [x, plot.up(value())], 5, gold);
  });
  input.oninput = () => {
    const seconds = input.valueAsNumber.toFixed(1) + " s";
    input.setAttribute("aria-valuetext", seconds);
    get("line-chart").closest(".night").querySelector("output").textContent = seconds;
    readout("line-second").innerHTML = `<b>${Math.round(100 * value())}%</b> of its usual brightness.`;
    paint();
  };
  input.oninput();
}

function showStarMap(data) {
  const START = { pan: -13, tilt: 8, roll: -18 };
  const zenith = astro.overhead(astro.SUMMIT, data.shutter.photo);
  const stars = data.catalog.map(([ra, dec, magnitude]) => {
    const direction = astro.unit(ra, dec);
    const [x, y] = astro.project(data.camera, direction) ?? [-1, -1];
    const visible = magnitude < 4.2 && x > 0 && x < 6000 && y > 0 && y < 4000 && astro.heightOf(direction, zenith) > 5;
    return { direction, magnitude, visible };
  });
  const total = stars.filter((star) => star.visible).length;
  const roll = get("aim-roll");
  const button = get("aim-solve");
  const canvas = get("aim-sky").querySelector("canvas");
  let { pan, tilt } = START;
  let solved = false;
  let spots = [];
  let pixels = 1;
  let request;

  const paint = over("aim-sky", (ctx, at, { scale }) => {
    pixels = scale;
    const color = solved ? mint : silver;
    for (const figure of data.figures)
      stroke(
        ctx,
        figure.map((i) => at(spots[i])),
        color,
        { width: 1.5, alpha: 0.75 }
      );
    spots.forEach((spot, i) => {
      if (spot && stars[i].magnitude < 4.2) ring(ctx, at(spot), 7 - stars[i].magnitude, color, 1.5);
    });
    for (const [i, name] of Object.entries(data.names)) {
      if (!spots[i]) continue;
      const [x, y] = at(spots[i]);
      label(ctx, name, [x + 12, y], color);
    }
    if (solved) bracket(ctx, at, data.streak.ends);
  });

  function update() {
    const camera = astro.aim(data.camera, pan, tilt, roll.valueAsNumber);
    spots = stars.map((star) => astro.project(camera, star.direction));
    const lined = spots.filter((spot, i) => stars[i].visible && spot && data.dots.some(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) < 30)).length;
    roll.setAttribute("aria-valuetext", roll.value + " degrees");
    get("aim").querySelector("output").textContent = roll.value + "°";
    button.textContent = solved ? "Start over" : "Line it up for me";
    canvas.style.touchAction = solved ? "auto" : "none";
    const score = `<b class="${solved ? "" : "bad"}">${lined} of ${total}</b>`;
    readout("aim-roll").innerHTML = solved
      ? `${score} bright stars line up. The camera was pointing at the center of the Milky Way.`
      : `${score} bright stars line up.`;
    paint();
  }
  function settle() {
    const from = { pan, tilt, roll: roll.valueAsNumber };
    const began = performance.now();
    const length = reducedMotion.matches ? 0 : 900;
    solved = true;
    const step = (now) => {
      const left = length ? (1 - Math.min(1, (now - began) / length)) ** 3 : 0;
      pan = from.pan * left;
      tilt = from.tilt * left;
      roll.value = from.roll * left;
      update();
      if (left) request = requestAnimationFrame(step);
    };
    request = requestAnimationFrame(step);
  }
  function move(right, down) {
    if (solved) return;
    pan += right;
    tilt += down;
    if (Math.hypot(pan, tilt) < 1.5 && Math.abs(roll.valueAsNumber) < 3) settle();
    else update();
  }

  let drag = null;
  canvas.onpointerdown = (event) => {
    canvas.setPointerCapture(event.pointerId);
    drag = [event.clientX, event.clientY];
  };
  canvas.onpointermove = (event) => {
    if (!drag) return;
    const perPixel = 180 / Math.PI / data.camera.lens[0] / pixels;
    move((event.clientX - drag[0]) * perPixel, (event.clientY - drag[1]) * perPixel);
    drag = [event.clientX, event.clientY];
  };
  canvas.onpointerup = canvas.onpointercancel = () => (drag = null);
  canvas.onkeydown = (event) => {
    const arrows = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] };
    if (!Object.hasOwn(arrows, event.key)) return;
    event.preventDefault();
    move(...arrows[event.key]);
  };
  function reset() {
    cancelAnimationFrame(request);
    solved = false;
    ({ pan, tilt } = START);
    roll.value = START.roll;
    update();
  }
  roll.oninput = () => {
    if (solved) solved = false;
    move(0, 0);
  };
  button.onclick = () => (solved ? reset() : settle());
  reset();
}

function showPlanets(data) {
  const input = get("planet-day");
  const days = data.planets.jupiter.path.map((_, day) => astro.planetsOn(data, day));
  input.max = days.length - 1;
  const worst = days.map((planets) => Math.max(...planets.map((planet) => planet.miss)));
  const dateOf = (day) => new Date(Date.parse(data.planets.from) + (day - 1) * 86400000);
  const format = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", timeZone: "UTC" });
  const now = () => days[input.valueAsNumber];

  const paintSky = over("planet-sky", (ctx, at) => {
    for (const [i, name] of ["Jupiter", "Saturn"].entries()) {
      stroke(
        ctx,
        days.map((planets) => at(planets[i].spot)),
        mint,
        { width: 1.5, alpha: 0.45 }
      );
      const { seen, spot } = now()[i];
      ring(ctx, at(seen), 5, gold);
      ring(ctx, at(spot), 11, mint, 2.5);
      const [x, y] = at(spot);
      label(ctx, name, [x, y - 22], mint, "center");
    }
  });
  const paintChart = surface(get("planet-chart"), (ctx, width, height) => {
    const plot = axes(ctx, width, height, {
      x: {
        range: [1, days.length - 1],
        ticks: MONTHS.map((month, i) => [(Date.UTC(2019, 5 + i, 15) - Date.parse(data.planets.from)) / 86400000 + 1, month]),
      },
      y: { range: [0, 20], ticks: [0, 5, 10, 15, 20].map((n) => [n, n + "°"]) },
    });
    stroke(
      ctx,
      worst.slice(1).map((miss, i) => [plot.across(i + 1), plot.up(miss)]),
      mint
    );
    const x = plot.across(input.valueAsNumber);
    stroke(
      ctx,
      [
        [x, 0],
        [x, plot.up(0)],
      ],
      silver,
      { width: 1 }
    );
    dot(ctx, [x, plot.up(worst[input.valueAsNumber])], 5, mint);
  });
  input.oninput = () => {
    const [jupiter, saturn] = now();
    const date = format.format(dateOf(input.valueAsNumber));
    const tone = Math.max(jupiter.miss, saturn.miss) < 0.1 ? "" : "bad";
    input.setAttribute("aria-valuetext", date);
    readout("planet-day").innerHTML = `<strong>${date}, 2019.</strong> Jupiter misses its dot by <b class="${tone}">${degrees(
      jupiter.miss
    )}</b> and Saturn by <b class="${tone}">${degrees(saturn.miss)}</b>.`;
    paintSky();
    paintChart();
  };
  input.oninput();
}

function showAir(data) {
  const time = get("place-time");
  const latitude = get("place-latitude");
  const stars = astro.readStars(data);
  const evening = data.shutter.camera - 76.63 * MINUTE;
  const THIN_AIR = 0.73;
  const below = (star) => star.height < -0.6;
  let fit;
  let place;
  let date;
  let request;

  const paintSky = over("low-sky", (ctx, at, { width, height }) => {
    const zenith = astro.overhead(place, date);
    const line = astro.horizon(place, date).map((direction) => at(astro.project(fit, astro.bend(direction, zenith, fit.air))));
    stroke(ctx, line, mint, { dash: [7, 6], width: 1.5 });
    const edge = line.filter((point) => point && point[0] > 0 && point[0] < width).sort((a, b) => a[0] - b[0])[0];
    if (edge && edge[1] < height - 16) label(ctx, "Horizon", [10, edge[1] + 16], mint);
    stars.forEach((star, i) => ring(ctx, at(star.spot), 6, below(fit.lifted[i]) ? coral : gold, below(fit.lifted[i]) ? 2.5 : 1.2));
  });
  const paintChart = surface(get("air-chart"), (ctx, width, height) => {
    const plot = axes(ctx, width, height, {
      x: {
        range: [-9, 24],
        ticks: [
          [0, "Horizon"],
          [10, "10° up"],
          [20, "20°"],
        ],
      },
      y: { range: [0, 31], ticks: [0, 10, 20, 30].map((n) => [n, n + "′"]) },
      bottom: 28,
      top: 34,
    });
    label(ctx, "How far air lifted each star (arcminutes)", [10, 16], silver);
    stroke(
      ctx,
      [
        [plot.across(0), 30],
        [plot.across(0), plot.up(0)],
      ],
      rule,
      { width: 1 }
    );
    const heights = Array.from({ length: 130 }, (_, i) => -1.4 + i * 0.2);
    for (const [air, color] of [
      [1, slate],
      [THIN_AIR, mint],
    ]) {
      stroke(
        ctx,
        heights.map((h) => (astro.lift(h, air) < 31 ? [plot.across(h), plot.up(astro.lift(h, air))] : null)),
        color
      );
    }
    for (const star of fit.lifted) {
      if (star.height < 24 && star.height > -9)
        dot(ctx, [plot.across(star.height), plot.up(Math.min(31, Math.max(0, star.lift)))], 2.6, below(star) ? coral : gold);
    }
  });
  function update() {
    place = { ...astro.SUMMIT, latitude: latitude.valueAsNumber };
    date = evening + time.valueAsNumber * MINUTE;
    fit = astro.fitAir(data.camera, stars, astro.overhead(place, date));
    const hour = astro.clock(date).replace(/:\d\d /, " ");
    const north = latitude.valueAsNumber.toFixed(1) + "° north";
    const hidden = fit.lifted.filter(below).length;
    get("place")
      .querySelectorAll("output")
      .forEach((output, i) => (output.textContent = [hour, north][i]));
    time.setAttribute("aria-valuetext", hour);
    latitude.setAttribute("aria-valuetext", north);
    const tone = fit.miss < 0.8 ? "" : "bad";
    readout("place-time").innerHTML =
      (hidden
        ? `<b class="bad">${hidden} stars</b> in my photo would’ve been below the horizon. `
        : "Every star in my photo is above the horizon. ") + `The typical star misses by <b class="${tone}">${fit.miss.toFixed(2)} pixels</b>.`;
    paintSky();
    paintChart();
  }
  time.oninput = latitude.oninput = () => {
    cancelAnimationFrame(request);
    request = requestAnimationFrame(update);
  };
  get("place-camera").onclick = () => glide(time, 76);
  get("place-best").onclick = () => {
    glide(time, 38);
    glide(latitude, data.latitude);
  };
  update();
}

async function showTraffic(data) {
  const input = get("overhead-time");
  const traffic = astro.readTraffic(data);
  input.max = traffic.length;
  const nearest = (second) => traffic.during(second).reduce((best, object) => (object.miss < best.miss ? object : best), { miss: 180 });
  const misses = [];
  for (let second = 0; second <= traffic.length; second++) {
    if (second % 100 === 0) await breathe();
    misses.push(nearest(second).miss);
  }
  const secondOf = (date) => Math.round((date - traffic.from) * 86400);
  let objects = [];
  let best;

  const paintSky = over("overhead-sky", (ctx, at) => {
    for (const object of objects) {
      if (object === best) continue;
      stroke(ctx, [at(object.from), at(object.to)], slate, { width: 2, alpha: 0.85 });
    }
    bracket(ctx, at, data.streak.ends);
    const line = [at(best.from), at(best.to)];
    stroke(ctx, line, mint, { width: 3.5 });
    const [x, y] = line[0][1] < line[1][1] ? line[0] : line[1];
    label(ctx, best.name, [x + 10, y - 12], mint);
  });
  const paintChart = surface(get("overhead-chart"), (ctx, width, height) => {
    const plot = axes(ctx, width, height, {
      x: {
        range: [0, traffic.length],
        ticks: [30, 40, 50, 60, 70, 80].map((m) => [
          secondOf(data.shutter.camera + (m - 76.63) * MINUTE),
          m < 60 ? `7:${m}` : `8:${String(m - 60).padStart(2, "0")}`,
        ]),
      },
      y: {
        range: [0.03, 60],
        log: true,
        ticks: [
          [0.1, "0.1°"],
          [1, "1°"],
          [10, "10°"],
        ],
      },
    });
    const [from, to] = [-180, 180].map((seconds) => plot.across(secondOf(data.shutter.stars) + seconds));
    ctx.fillStyle = "#ffbe6026";
    ctx.fillRect(from, 0, to - from, height - 22);
    label(ctx, "Time from the stars ± 3 min", [to + 8, 9], gold);
    stroke(
      ctx,
      misses.map((miss, second) => [plot.across(second), plot.up(Math.min(60, miss))]),
      mint,
      { width: 1.5 }
    );
    const x = plot.across(input.valueAsNumber);
    stroke(
      ctx,
      [
        [x, 0],
        [x, height - 22],
      ],
      silver,
      { width: 1 }
    );
    dot(ctx, [x, plot.up(Math.min(60, misses[input.valueAsNumber]))], 5, mint);
  });
  input.oninput = () => {
    const second = input.valueAsNumber;
    const hour = astro.clock(traffic.from + second / 86400);
    objects = traffic.during(second);
    best = objects.reduce((low, object) => (object.miss < low.miss ? object : low));
    input.setAttribute("aria-valuetext", hour);
    readout("overhead-time").innerHTML = `<strong>${hour}.</strong> ${objects.length} tracks near the frame. The closest, ${best.name} (${
      best.id
    }), misses the line by <b class="${best.miss < 0.1 ? "" : "bad"}">${degrees(best.miss)}</b>.`;
    paintSky();
    paintChart();
  };
  get("overhead-camera").onclick = () => glide(input, secondOf(data.shutter.camera));
  get("overhead-match").onclick = () => glide(input, misses.indexOf(Math.min(...misses)));
  input.value = secondOf(data.shutter.camera);
  input.oninput();
}

function showMap(data) {
  const PLACES = {
    Haleakalā: astro.SUMMIT,
    Kīhei: { latitude: 20.76, longitude: -156.45 },
    "Mauna Kea": { latitude: 19.82, longitude: -155.47, height: 4.2 },
    Honolulu: { latitude: 21.31, longitude: -157.86 },
    Līhuʻe: { latitude: 21.98, longitude: -159.37 },
  };
  const WEST = -160.5;
  const NORTH = 22.5;
  const SPAN = [5.95, 3.84];
  const canvas = get("where-map");
  const heat = document.createElement("canvas");
  let place = PLACES["Honolulu"];
  let match;

  function warm() {
    [heat.width, heat.height] = [54, 35];
    const ctx = heat.getContext("2d");
    for (let row = 0; row < heat.height; row++) {
      for (let column = 0; column < heat.width; column++) {
        const longitude = WEST + ((column + 0.5) / heat.width) * SPAN[0];
        const latitude = NORTH - ((row + 0.5) / heat.height) * SPAN[1];
        const { miss } = astro.missFrom(data, { latitude, longitude, height: 3 });
        ctx.fillStyle = `rgb(119 248 222 / ${Math.max(0, 0.85 - miss / 1.2)})`;
        ctx.fillRect(column, row, 1, 1);
      }
    }
  }
  const paintMap = surface(canvas, (ctx, width, height) => {
    const at = (longitude, latitude) => [((longitude - WEST) / SPAN[0]) * width, ((NORTH - latitude) / SPAN[1]) * height];
    ctx.fillStyle = "#0b1a30";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#31445f";
    for (const outline of data.islands) {
      ctx.beginPath();
      for (let i = 0; i < outline.length; i += 2) ctx.lineTo(...at(outline[i], outline[i + 1]));
      ctx.fill();
    }
    if (heat.width === 54) ctx.drawImage(heat, 0, 0, width, height);
    const [, level] = at(0, data.latitude);
    stroke(
      ctx,
      [
        [0, level],
        [width, level],
      ],
      silver,
      { width: 1.5 }
    );
    for (const [name, spot] of [
      ["Kauaʻi", [-159.55, 22.33]],
      ["Oʻahu", [-158.0, 21.8]],
      ["Maui", [-156.0, 21.08]],
      ["Hawaiʻi", [-155.4, 19.45]],
    ])
      label(ctx, name, at(...spot), slate, "center");
    const pin = at(place.longitude, place.latitude);
    ring(ctx, pin, 8, "#071326", 5);
    ring(ctx, pin, 8, gold, 2.5);
    dot(ctx, pin, 2.5, gold);
  });
  const paintSky = over("where-sky", (ctx, at) => {
    const zenith = astro.overhead(place, match.date);
    const line = [match.from, match.to].map((direction) => at(astro.project(data.camera, astro.bend(direction, zenith, 0.75))));
    bracket(ctx, at, data.streak.ends);
    stroke(ctx, line, mint, { width: 3, alpha: 0.9 });
  });
  function choose(next) {
    place = next;
    match = astro.missFrom(data, place);
    const name = Object.keys(PLACES).find((key) => PLACES[key] === place);
    for (const button of get("where-places").children) button.setAttribute("aria-pressed", button.textContent === name);
    const spot = name ?? `${place.latitude.toFixed(2)}° north, ${(-place.longitude).toFixed(2)}° west`;
    readout("where-map").innerHTML = `From <strong>${spot}</strong>, the object misses the line by <b class="${
      match.miss < 0.1 ? "" : "bad"
    }">${degrees(match.miss)}</b>.`;
    paintMap();
    paintSky();
  }
  get("where-places").replaceChildren();
  for (const [name, spot] of Object.entries(PLACES)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = name;
    button.onclick = () => choose(spot);
    get("where-places").append(button);
  }
  canvas.onclick = ({ offsetX, offsetY }) => {
    choose({ longitude: WEST + (offsetX / canvas.clientWidth) * SPAN[0], latitude: NORTH - (offsetY / canvas.clientHeight) * SPAN[1] });
  };
  choose(place);
  new IntersectionObserver(
    ([entry], observer) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      setTimeout(() => {
        warm();
        paintMap();
      });
    },
    { rootMargin: "400px" }
  ).observe(canvas);
}

function showSecond({ before, all }) {
  const input = get("second-time");
  const choices = { "All 49 sightings": all, "Only the 14 before the photo": before };
  let orbit = all;
  const paint = over("second-sky", (ctx, at, { width }) => {
    const path = orbit.path.map(at);
    for (const spot of path) dot(ctx, spot, width < 500 ? 1.6 : 2.4, mint);
    label(ctx, "Shutter opens", [path[0][0] + 14, path[0][1]], silver);
    label(ctx, "Shutter closes", [path[20][0] + 14, path[20][1]], silver);
    ring(ctx, path[input.valueAsNumber], width < 500 ? 8 : 12, mint, 2.5);
  });
  input.oninput = () => {
    const second = input.valueAsNumber;
    const text = `${second} s`;
    input.setAttribute("aria-valuetext", text);
    input.parentElement.querySelector("output").textContent = text;
    readout("second-time").innerHTML = `This orbit puts it <b>${orbit.km[second].toLocaleString()} km</b> away and <b>${orbit.height[second].toFixed(
      1
    )}°</b> above the horizon.`;
    paint();
  };
  get("second-orbits").replaceChildren();
  for (const [text, choice] of Object.entries(choices)) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = text;
    button.setAttribute("aria-pressed", choice === orbit);
    button.onclick = () => {
      orbit = choice;
      for (const other of get("second-orbits").children) other.setAttribute("aria-pressed", other === button);
      input.oninput();
    };
    get("second-orbits").append(button);
  }
  input.oninput();
}

async function load(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(response.statusText);
  return response.json();
}

try {
  const [data, second] = await Promise.all([load(get("streak-data").href), load(get("second-data").href)]);
  for (const panel of document.querySelectorAll(".night")) panel.hidden = false;
  for (const show of [showBrightness, showStarMap, showPlanets, showAir, showTraffic, showMap]) {
    await show(data);
    await breathe();
  }
  showSecond(second);
} catch (error) {
  get("streak-failure").hidden = false;
  for (const panel of document.querySelectorAll(".night[hidden]")) panel.style.display = "none";
  throw error;
}
