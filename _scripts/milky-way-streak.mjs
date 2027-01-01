// Recompute the numbers on /milky-way-streak/ from the saved measurements, using the page's own code.
import { readFileSync } from "node:fs";
import { SUMMIT, apart, clock, fitAir, missFrom, overhead, planetsOn, readStars, readTraffic, unit } from "../assets/js/sky.mjs";

const data = JSON.parse(readFileSync(new URL("../assets/data/milky-way-streak.json", import.meta.url)));
const MINUTE = 1 / 1440;

const [a, b] = data.streak.sky.map(([ra, dec]) => unit(ra, dec));
console.log("Line:", apart(a, b).toFixed(2) + "° in a 20-second exposure");

const days = data.planets.jupiter.path.map((_, day) => Math.max(...planetsOn(data, day).map((planet) => planet.miss)));
const best = days.indexOf(Math.min(...days));
const date = new Date(Date.parse(data.planets.from) + (best - 1) * 86400000).toISOString().slice(0, 10);
console.log("Planets: both within", days[best].toFixed(2) + "° on the evening of", date);

const stars = readStars(data);
const fit = (latitude, date) => fitAir(data.camera, stars, overhead({ ...SUMMIT, latitude }, date + 10 / 86400));
let place = [20, data.shutter.camera];
for (let [north, time] = [1, 20 * MINUTE]; north > 0.001; north /= 2, time /= 2) {
  for (let moved = true; moved; ) {
    const options = [-1, 0, 1].flatMap((i) => [-1, 0, 1].map((j) => [place[0] + i * north, place[1] + j * time]));
    const next = options.reduce((low, option) => (fit(...option).miss < fit(...low).miss ? option : low), place);
    moved = next !== place;
    place = next;
  }
}
const { miss, air } = fit(...place);
const thinness = (100 * air).toFixed(0);
console.log(
  `Stars: ${stars.length}, ${miss.toFixed(2)} px RMS at ${place[0].toFixed(2)}° north, ${clock(place[1])}, ${thinness}% of sea-level refraction`
);
const wrong = fit(SUMMIT.latitude, data.shutter.camera);
console.log("At the camera's clock:", wrong.lifted.filter((star) => star.height < -0.6).length, "visible stars would be below the horizon");

const traffic = readTraffic(data);
console.log(`Catalog: ${data.traffic.listed} listed, ${data.traffic.checked} modeled, ${data.traffic.objects.length} saved tracks`);
function closest(from, to) {
  const found = new Map();
  for (let s = Math.max(0, from); s <= Math.min(traffic.length, to); s++) {
    for (const object of traffic.during(s)) if (object.miss < (found.get(object.id)?.miss ?? 180)) found.set(object.id, object);
  }
  return [...found.values()]
    .sort((x, y) => x.miss - y.miss)
    .slice(0, 2)
    .map((object) => `${object.name} #${object.id} ${object.miss.toFixed(2)}°`)
    .join(", ");
}
for (const [label, date] of [
  ["camera's", data.shutter.camera],
  ["stars'", data.shutter.stars],
]) {
  const middle = Math.round((date - traffic.from) * 86400);
  console.log(`Within 3 minutes of the ${label} clock:`, closest(middle - 180, middle + 180));
}
console.log("Across the full chart:", closest(0, traffic.length));

for (const [name, spot] of Object.entries({
  Haleakalā: SUMMIT,
  Kīhei: { latitude: 20.76, longitude: -156.45 },
  "Mauna Kea": { latitude: 19.82, longitude: -155.47, height: 4.2 },
  Honolulu: { latitude: 21.31, longitude: -157.86 },
})) {
  const match = missFrom(data, spot);
  console.log(`From ${name}: misses by ${match.miss.toFixed(2)}° at ${clock(match.date)}`);
}
