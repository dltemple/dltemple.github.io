// The camera, air and clock math behind /milky-way-streak/. The page and _scripts/milky-way-streak.mjs share it.
const radians = Math.PI / 180;
const CENTER = [2999.5, 1999.5];
const EXPOSURE = 20;
const DAY = 86400;

export const SUMMIT = { latitude: 20.708, longitude: -156.257, height: 3.05 };
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const apart = (a, b) => Math.acos(Math.min(1, Math.max(-1, dot(a, b)))) / radians;
function normalize([x, y, z]) {
  const length = Math.hypot(x, y, z);
  return [x / length, y / length, z / length];
}
const mix = (a, b, t) => a.map((n, i) => n + (b[i] - n) * t);

export function unit(ra, dec) {
  const cos = Math.cos(dec * radians);
  return [cos * Math.cos(ra * radians), cos * Math.sin(ra * radians), Math.sin(dec * radians)];
}

// Greenwich sidereal time in degrees, from a Julian date.
export function sidereal(date) {
  const days = date - 2451545;
  return (280.46061837 + 360.98564736629 * days + 0.000387933 * (days / 36525) ** 2) % 360;
}

export const overhead = ({ latitude, longitude }, date) => unit(sidereal(date) + longitude, latitude);

function observer(place, date) {
  const up = overhead(place, date);
  const normal = 6378.137 / Math.sqrt(1 - 0.00669438 * up[2] ** 2);
  const out = normal + (place.height ?? 0);
  return [out * up[0], out * up[1], (out - normal * 0.00669438) * up[2]];
}

const turned = (turn, [x, y, z]) => [0, 3, 6].map((i) => turn[i] * x + turn[i + 1] * y + turn[i + 2] * z);

// Radial distortion, plus two terms for a lens that sits slightly off center or tilted.
function distort(lens, x, y) {
  const r2 = x * x + y * y;
  const scale = 1 + lens[1] * r2 + lens[2] * r2 * r2;
  const [p, q] = lens.slice(5);
  return [x * scale + 2 * p * x * y + q * (r2 + 2 * x * x), y * scale + p * (r2 + 2 * y * y) + 2 * q * x * y];
}

// Nine numbers turn the sky to face the camera. Seven more describe the lens.
export function project({ turn, lens }, direction) {
  const [x, y, z] = turned(turn, direction);
  if (z < 0.05) return null;
  const [across, down] = distort(lens, x / z, y / z);
  return [CENTER[0] + lens[3] + lens[0] * across, CENTER[1] + lens[4] + lens[0] * down];
}

export function unproject({ turn, lens }, [px, py]) {
  const x0 = (px - CENTER[0] - lens[3]) / lens[0];
  const y0 = (py - CENTER[1] - lens[4]) / lens[0];
  let x = x0;
  let y = y0;
  for (let i = 0; i < 12; i++) {
    const [x1, y1] = distort(lens, x, y);
    x += x0 - x1;
    y += y0 - y1;
  }
  return normalize([0, 1, 2].map((i) => turn[i] * x + turn[i + 3] * y + turn[i + 6]));
}

// Swing the camera by this many degrees right, down and clockwise.
export function aim({ turn, lens }, pan, tilt, roll) {
  const rows = [turn.slice(0, 3), turn.slice(3, 6), turn.slice(6, 9)];
  for (const [i, j, degrees] of [
    [1, 2, tilt],
    [0, 2, pan],
    [0, 1, -roll],
  ]) {
    const [sin, cos] = [Math.sin(degrees * radians), Math.cos(degrees * radians)];
    const [a, b] = [rows[i], rows[j]];
    rows[i] = a.map((n, k) => n * cos + b[k] * sin);
    rows[j] = b.map((n, k) => n * cos - a[k] * sin);
  }
  return { turn: rows.flat(), lens };
}

// Minutes of arc that air lifts a star at this true height. air = 1 at sea level.
export function lift(height, air = 1) {
  const h = Math.max(height, -1.9);
  return (air * 1.02) / Math.tan((h + 10.3 / (h + 5.11)) * radians);
}

export const heightOf = (direction, zenith) => Math.asin(Math.min(1, Math.max(-1, dot(direction, zenith)))) / radians;

function raise(direction, zenith, degrees) {
  const along = dot(direction, zenith);
  const up = normalize(zenith.map((n, i) => n - along * direction[i]));
  const angle = degrees * radians;
  return direction.map((n, i) => n * Math.cos(angle) + up[i] * Math.sin(angle));
}

export const bend = (direction, zenith, air) => raise(direction, zenith, lift(heightOf(direction, zenith), air) / 60);

// Every direction that sits on the horizon, two degrees apart.
export function horizon(place, date) {
  const up = overhead(place, date);
  const east = normalize([-up[1], up[0], 0]);
  const north = [up[1] * east[2] - up[2] * east[1], up[2] * east[0] - up[0] * east[2], up[0] * east[1] - up[1] * east[0]];
  return Array.from({ length: 181 }, (_, i) => north.map((n, k) => n * Math.cos(2 * i * radians) + east[k] * Math.sin(2 * i * radians)));
}

function solve(matrix, vector) {
  const n = vector.length;
  const rows = matrix.map((row, i) => [...row, vector[i]]);
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let j = i + 1; j < n; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[best][i])) best = j;
    [rows[i], rows[best]] = [rows[best], rows[i]];
    for (let j = i + 1; j < n; j++) {
      const factor = rows[j][i] / rows[i][i];
      for (let k = i; k <= n; k++) rows[j][k] -= factor * rows[i][k];
    }
  }
  const answer = Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    const known = rows[i].slice(i + 1, n).reduce((sum, value, k) => sum + value * answer[i + 1 + k], 0);
    answer[i] = (rows[i][n] - known) / rows[i][i];
  }
  return answer;
}

function nudge({ turn, lens, air }, step) {
  const [a, b, c] = step;
  const spin = [1, -c, b, c, 1, -a, -b, a, 1];
  const rows = [0, 3, 6].map((i) => [0, 1, 2].map((j) => spin[i] * turn[j] + spin[i + 1] * turn[j + 3] + spin[i + 2] * turn[j + 6]));
  const x = normalize(rows[0]);
  const y = normalize(rows[1].map((n, i) => n - dot(rows[1], x) * x[i]));
  const z = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return { turn: [...x, ...y, ...z], lens: lens.map((n, i) => n + step[i + 3]), air: air + step[10] };
}

// Suppose this was straight up. Aim the camera and set the air to suit, then see how far off the stars still are.
export function fitAir(camera, stars, zenith) {
  const steps = [1e-5, 1e-5, 1e-5, 1, 1e-4, 1e-4, 1, 1, 1e-4, 1e-4, 0.01];
  let fit = { ...camera, air: 0.75 };
  const bent = (air) => stars.map((star) => bend(star.direction, zenith, air));
  const predict = (f, directions) => directions.flatMap((direction) => project(f, direction));
  const seen = stars.flatMap((star) => star.spot);
  let directions = bent(fit.air);
  let spots = predict(fit, directions);
  for (let round = 0; round < 4; round++) {
    const columns = steps.map((size, i) => {
      const next = nudge(
        fit,
        steps.map((_, j) => (i === j ? size : 0))
      );
      const moved = predict(next, next.air === fit.air ? directions : bent(next.air));
      return moved.map((n, k) => n - spots[k]);
    });
    const gap = seen.map((n, k) => n - spots[k]);
    const sum = (a, b) => a.reduce((total, n, k) => total + n * b[k], 0);
    const answer = solve(
      columns.map((a) => columns.map((b) => sum(a, b))),
      columns.map((a) => sum(a, gap))
    );
    fit = nudge(
      fit,
      answer.map((n, i) => n * steps[i])
    );
    directions = bent(fit.air);
    spots = predict(fit, directions);
  }
  const square = seen.reduce((total, n, k) => total + (n - spots[k]) ** 2, 0);
  const lifted = stars.map(({ direction, spot }) => {
    const flat = project(fit, direction);
    const higher = project(fit, raise(direction, zenith, 0.01));
    const up = [higher[0] - flat[0], higher[1] - flat[1]];
    const along = (spot[0] - flat[0]) * up[0] + (spot[1] - flat[1]) * up[1];
    return { height: heightOf(direction, zenith), lift: (0.6 * along) / (up[0] ** 2 + up[1] ** 2) };
  });
  return { ...fit, lifted, miss: Math.sqrt(square / stars.length) };
}

export function readStars(data) {
  return data.stars.map(([x, y, ra, dec]) => ({ spot: [x, y], direction: unit(ra, dec) }));
}

// A satellite can cross the line from either end.
function missBy(first, last, ends) {
  const forward = Math.hypot(apart(first, ends[0]), apart(last, ends[1]));
  const backward = Math.hypot(apart(first, ends[1]), apart(last, ends[0]));
  return Math.min(forward, backward) / Math.SQRT2;
}

export function readTraffic(data) {
  const { step, objects } = data.traffic;
  const ends = data.streak.ends.map((end) => unproject(data.camera, end));
  const tracks = objects.map(([name, id, first, path]) => {
    const spots = [];
    for (let i = 0; i < path.length; i += 2) spots.push([path[i], path[i + 1]]);
    const start = first * step;
    return { name, id, start, end: start + (spots.length - 1) * step, spots, sky: spots.map((spot) => unproject(data.camera, spot)) };
  });
  const at = (track, list, seconds) => {
    const k = (seconds - track.start) / step;
    const i = Math.floor(k);
    return i < 0 || i + 1 >= list.length ? null : mix(list[i], list[i + 1], k - i);
  };
  // Where each object would have been drawn if the shutter opened this many seconds into the hour.
  function during(seconds) {
    return tracks.flatMap((track) => {
      if (seconds < track.start || seconds + EXPOSURE >= track.end) return [];
      const from = at(track, track.spots, seconds);
      const to = at(track, track.spots, seconds + EXPOSURE);
      if (!from || !to) return [];
      const missAt = (time) => {
        const first = at(track, track.sky, time);
        const last = at(track, track.sky, time + EXPOSURE);
        return first && last ? missBy(normalize(first), normalize(last), ends) : 180;
      };
      let miss = missAt(seconds);
      if (miss < 1) for (let shift = -0.5; shift <= 0.5; shift += 0.1) miss = Math.min(miss, missAt(seconds + shift));
      return [{ name: track.name, id: track.id, from, to, miss }];
    });
  }
  return { during, length: 3030, from: data.traffic.from };
}

// The stage's best match to the line from any spot on Earth, giving each spot its best timing within six minutes.
export function missFrom(data, place) {
  const { from, step, km } = data.stage;
  const ends = data.streak.sky.map(([ra, dec]) => unit(ra, dec));
  const sight = (k) => {
    const i = Math.min(Math.floor(k), km.length - 2);
    const here = observer(place, from + (k * step) / DAY);
    return normalize(mix(km[i], km[i + 1], k - i).map((n, axis) => n - here[axis]));
  };
  const span = EXPOSURE / step;
  const miss = (k) => missBy(sight(k), sight(k + span), ends);
  const last = km.length - 1 - span;
  const coarse = Array.from({ length: Math.ceil(last / 4) }, (_, i) => miss(4 * i));
  const best = 4 * coarse.indexOf(Math.min(...coarse));
  let [low, high] = [Math.max(0, best - 4), Math.min(last, best + 4)];
  for (let i = 0; i < 20; i++) {
    const third = (high - low) / 3;
    if (miss(low + third) < miss(high - third)) high -= third;
    else low += third;
  }
  const k = (low + high) / 2;
  return { miss: miss(k), from: sight(k), to: sight(k + span), date: from + (k * step) / DAY };
}

export function planetsOn(data, day) {
  const i = Math.min(Math.floor(day), data.planets.jupiter.path.length - 2);
  const zenith = overhead(SUMMIT, data.shutter.photo);
  return ["jupiter", "saturn"].map((name) => {
    const { seen, path } = data.planets[name];
    const direction = bend(normalize(mix(unit(...path[i]), unit(...path[i + 1]), day - i)), zenith, 0.75);
    return { name, seen, spot: project(data.camera, direction), miss: apart(direction, unproject(data.camera, seen)) };
  });
}

export function clock(date) {
  const seconds = Math.round((((date + 0.5 - 10 / 24) % 1) + 1) * DAY) % DAY;
  const pad = (n) => String(Math.floor(n) % 60).padStart(2, "0");
  return `${((Math.floor(seconds / 3600) + 11) % 12) + 1}:${pad(seconds / 60)}:${pad(seconds)} ${seconds < DAY / 2 ? "AM" : "PM"}`;
}
