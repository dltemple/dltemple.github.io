import { noiseSequences, study } from "../assets/js/radar-core.mjs";

const sequences = noiseSequences(1000);
console.log("1,000 trials · 11 missing readings · pooled gap RMSE and mean midpoint error in meters");
for (const radarSD of [14, 2]) {
  for (const turn of [true, false]) {
    const { filter, smoother, worse, doubled, midpointBias, trials } = study(sequences, { radarSD, turn, gap: 11 });
    console.log({
      path: turn ? "turn" : "straight",
      radarSD,
      filter: filter.toFixed(3),
      smoother: smoother.toFixed(3),
      worse,
      moreThanDouble: doubled,
      smootherMidpointBias: midpointBias.toFixed(3),
      firstTrial: trials[0],
    });
  }
}
