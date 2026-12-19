export function preferredLook(risk) {
  return risk.indexOf(Math.min(...risk.slice(1)), 1);
}

function allocate(risks, limit, byGain) {
  const choices = [];
  let index = 0;
  const offers = risks.flatMap((orbit) => {
    const tied = new Map();
    for (const risk of orbit) {
      const look = preferredLook(risk);
      const priority = byGain ? risk[0] - risk[look] : risk[0];
      if (!tied.has(priority)) tied.set(priority, { priority, passes: [] });
      tied.get(priority).passes.push({ index, look });
      choices[index++] = 0;
    }
    return Array.from(tied.values());
  });

  // Indistinguishable histories in the same orbit get the same decision, even at the cutoff.
  offers.sort((a, b) => b.priority - a.priority);
  for (const { passes } of offers) {
    if (!limit) break;
    if (passes.length > limit) continue;
    for (const { index, look } of passes) choices[index] = look;
    limit -= passes.length;
  }
  return choices;
}

function score(passes, choices, confidence) {
  let sum = 0;
  let looks = 0;
  let right = 0;
  let wrong = 0;
  let deferred = 0;
  passes.forEach(({ error, burn, cause }, i) => {
    const action = choices[i];
    if (action) looks++;
    sum += error[action] ** 2;
    const probability = burn[action];
    if (Math.max(probability, 1 - probability) < confidence) deferred++;
    else if (probability >= 0.5 === (cause === "burn")) right++;
    else wrong++;
  });
  return { looks, right, wrong, deferred, rmse: Math.sqrt(sum / passes.length) };
}

export function compare(groups, model, percent, confidence = 0.5) {
  const causes = ["coast", "fault", "burn"];
  const risks = groups.map((orbit) => causes.map((cause) => orbit[cause][model].risk));
  const limit = Math.floor((groups.length * causes.length * percent) / 100);
  const byGain = allocate(risks, limit, true);
  const byUncertainty = allocate(risks, limit, false);

  const passes = groups.flatMap((orbit) => causes.map((cause) => ({ ...orbit[cause][model], cause })));
  const gain = score(passes, byGain, confidence);
  const uncertainty = score(passes, byUncertainty, confidence);
  const fraction = gain.looks / passes.length;
  let uniform = 0;
  for (const { error, risk } of passes) {
    uniform += (1 - fraction) * error[0] ** 2 + fraction * error[preferredLook(risk)] ** 2;
  }
  return { gain, uncertainty, uniform: Math.sqrt(uniform / passes.length) };
}
