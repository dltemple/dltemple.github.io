import { simulate } from "../assets/js/maneuvers.mjs";

for (const preset of ["hohmann", "plane", "climb", "phase", "coast"]) {
  const { frames, rms, baselineRms, blackout } = simulate({ preset });
  const fixes = frames.filter((f) => f.observation && f.t > blackout[1]).slice(0, 3);
  console.log(preset + " · position errors in km", {
    beforeEachFix: fixes.map((f) => f.priorError.toFixed(2)),
    afterEachFix: fixes.map((f) => f.error.toFixed(2)),
    trackerRms: rms.toFixed(2),
    originalOrbitRms: baselineRms.toFixed(2),
  });
}
