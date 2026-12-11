import { readFileSync } from "node:fs";
import { compare } from "../assets/js/observation-budget.mjs";

// Each model's record has risk (estimated squared position error in km²), error (realized 3D miss in km), and burn (probability of a
// maneuver), in the order of stop, same telescope, second telescope, and radar. The first three residuals are angular offsets from the
// reference in arcseconds. The fourth is a signed range difference in meters. Test orbits use different altitude bands and stations from
// training, and the target is one orbital period after the possible maneuver. Random allocation (uniform) is the square root of the
// expected mean squared error at the same number of readings. Errors cover every pass, including ones where the model deferred a decision.
const samples = JSON.parse(readFileSync(new URL("../assets/data/one-more-look.json", import.meta.url)));
for (const [sample, groups] of Object.entries(samples)) {
  for (const model of ["bank", "gru", "transformer"]) {
    const { gain, uncertainty, uniform } = compare(groups, model, 50);
    console.log(sample, model, gain.looks, "extra readings · 3D error (km)", {
      expectedGain: gain.rmse.toFixed(2),
      uncertainty: uncertainty.rmse.toFixed(2),
      uniform: uniform.toFixed(2),
    });
  }
}

let seed = 347;
function draw() {
  seed = (seed * 16807) % 2147483647;
  return samples.test[Math.floor((seed / 2147483647) * samples.test.length)];
}
function difference(groups) {
  const { uncertainty, gain } = compare(groups, "bank", 50);
  return uncertainty.rmse - gain.rmse;
}

const differences = [];
for (let i = 0; i < 2000; i++) {
  const resampled = Array.from({ length: samples.test.length }, draw);
  differences.push(difference(resampled));
}
differences.sort((a, b) => a - b);
console.log("Test · Bayesian · uncertainty minus expected gain (km)", {
  difference: difference(samples.test).toFixed(2),
  bootstrap95: [differences[49].toFixed(2), differences[1949].toFixed(2)],
});
