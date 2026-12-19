import { STATIONS, simulate } from "../assets/js/maneuvers.mjs";

for (const preset of ["hohmann", "plane", "climb", "phase", "rendezvous", "coast"]) {
  const { frames, rms, baselineRms } = simulate({ preset });
  const fixes = frames.filter((f) => f.observation && f.t > 3600).slice(0, 3);
  console.log(preset + " · position errors in km", {
    beforeEachFix: fixes.map((f) => f.priorError.toFixed(2)),
    afterEachFix: fixes.map((f) => f.error.toFixed(2)),
    trackerRms: rms.toFixed(2),
    originalOrbitRms: baselineRms.toFixed(2),
  });
}

const meeting = simulate({ preset: "rendezvous" });
const arrival = meeting.frames.filter((f) => f.t >= meeting.events.at(-1).t);
console.log("rendezvous", {
  burnsInKmPerSecond: meeting.events.map((event) => event.deltaV.toFixed(2)),
  farthestFromTargetAfterwardInMeters: (1000 * Math.max(...arrival.map((f) => f.targetDistance))).toFixed(1),
});

const pick = (names, offset = 1) => STATIONS.map((place, i) => ({ ...place, seed: i + offset })).filter((place) => names.includes(place.name));
function transfer(mainSensor, ...names) {
  const { average, seen, chances, frames } = simulate({ mainSensor, stations: pick(names) });
  const first = frames.find((f) => f.observation && f.t > 1800);
  return `${average.toFixed(1)} km average error, ${seen} of ${chances} readings, first one ${first.t / 60 - 30} min after the burn`;
}
// Rerun with other random noise to see how much of a result is luck.
function spread(...names) {
  const runs = Array.from({ length: 200 }, (_, i) => simulate({ mainSensor: "off", stations: pick(names, 100 + 9 * i) }).average);
  const [low, high] = [0.05, 0.95].map((part) => runs.sort((a, b) => a - b)[Math.floor(part * 199)]);
  return `${low.toFixed(1)} to ${high.toFixed(1)} km in 90% of 200 runs`;
}
const everywhere = STATIONS.map((place) => place.name);
console.log("two-burn transfer with ground stations", {
  mainSensorMissesTen: transfer("gap"),
  plusExmouth: transfer("gap", "Exmouth"),
  plusMaui: transfer("gap", "Maui"),
  mauiAlone: transfer("off", "Maui"),
  mauiAloneOtherNoise: spread("Maui"),
  allEightAlone: transfer("off", ...everywhere),
  allEightAloneOtherNoise: spread(...everywhere),
});
