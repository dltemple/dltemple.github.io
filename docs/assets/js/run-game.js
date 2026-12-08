(() => {
  const root = document.querySelector("#run-game");
  const get = (id) => root.querySelector("#guess-" + id);
  const game = JSON.parse(document.getElementById("experiment-data").textContent).game;
  const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const clock = (seconds) => {
    const n = Math.round(seconds);
    return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  };
  function features({ pace, elevation }) {
    return {
      opening: mean(pace.slice(0, 3)),
      target: mean(pace.slice(3, 6)),
      hill: mean(elevation.slice(3, 6)) - mean(elevation.slice(0, 3)),
    };
  }

  const training = game.training.map(features);
  const center = {};
  for (const key of ["opening", "target", "hill"]) center[key] = mean(training.map((row) => row[key]));
  const covariance = (a, b) => mean(training.map((row) => (row[a] - center[a]) * (row[b] - center[b])));
  const paceVariance = covariance("opening", "opening");
  const paceSlope = paceVariance ? covariance("opening", "target") / paceVariance : 0;
  const cross = covariance("opening", "hill");
  const hillOnPace = paceVariance ? cross / paceVariance : 0;
  // Penalize only the standardized hill coefficient, with lambda 1 on mean squared error.
  const denominator = 2 * covariance("hill", "hill") - cross * hillOnPace;
  const hillSlope = denominator ? (covariance("hill", "target") - cross * paceSlope) / denominator : 0;
  function predict({ opening, hill }) {
    const x = opening - center.opening;
    const line = center.target + x * paceSlope;
    return {
      constant: center.target,
      hold: opening,
      line,
      terrain: line + hillSlope * (hill - center.hill - x * hillOnPace),
    };
  }

  const names = {
    first: "You, first",
    final: "You, final",
    constant: "Always " + clock(center.target),
    hold: "Hold pace",
    line: "Pace model",
    terrain: "Pace + hills",
  };
  const modelKeys = ["constant", "hold", "line", "terrain"];
  const miss = (run, key) => Math.abs(run.predictions[key] - run.target);
  const averageMiss = (runs, key) => mean(runs.map((run) => miss(run, key)));
  get("storage").textContent = "Your guesses stay in this browser.";
  function storageWarning() {
    get("storage").textContent = "Browser storage is unavailable. Reloading can erase your guesses.";
  }
  function rounds(set) {
    return game[set].map((row, i) => {
      const key = ["guess-v1", set, i, row.pace, row.elevation].join("|");
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem(key));
      } catch {
        storageWarning();
      }
      const data = features(row);
      const predictions = predict(data);
      if (Number.isInteger(saved?.first) && saved.first > 0) {
        predictions.first = saved.first;
        if (Number.isInteger(saved.final) && saved.final > 0) predictions.final = saved.final;
      }
      return { ...row, ...data, predictions, key, clue: !!saved?.clue, number: i + 1 };
    });
  }
  const sets = { test: rounds("test"), future: rounds("future") };
  const input = get("pace");
  let runs;
  let current;

  function rankMisses() {
    const key = get("sort").value;
    const played = runs.filter((run) => run.predictions.final);
    played.sort((a, b) => miss(b, key) - miss(a, key));
    const select = get("revisit");
    select.replaceChildren(new Option("Review a run", ""));
    for (const run of played) {
      select.add(new Option("Run " + run.number + " · " + miss(run, key).toFixed(1) + " s/mi", run.number));
    }
  }
  function scorecard() {
    const played = runs.filter((run) => run.predictions.final);
    const paired = played.filter((run) => run.clue);
    get("all").textContent = "All (" + runs.length + ")";
    get("played").textContent = "Played (" + played.length + ")";
    get("paired").textContent = "Clue (" + paired.length + ")";
    const body = root.querySelector("tbody");
    body.replaceChildren();
    for (const [key, label] of Object.entries(names)) {
      const tr = body.insertRow();
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = label;
      tr.append(heading);
      for (const subset of [runs, played, paired]) {
        const available = subset.length && (subset !== runs || modelKeys.includes(key) || played.length === runs.length);
        tr.insertCell().textContent = available ? averageMiss(subset, key).toFixed(1) : "–";
      }
    }
    function effect(before, after) {
      const delta = averageMiss(paired, after) - averageMiss(paired, before);
      if (Math.abs(delta) < 0.05) return "stayed level";
      return (delta < 0 ? "fell " : "rose ") + Math.abs(delta).toFixed(1) + " s/mi";
    }
    get("change").textContent = paired.length
      ? "On runs where you took the clue, your average miss " +
        effect("first", "final") +
        ". With hills, the model’s average miss " +
        effect("line", "terrain") +
        "."
      : "Play a run with the hills clue to see how it changes your score.";
    get("history").hidden = !played.length;
    rankMisses();
  }

  function show(run, reveal = false) {
    current = run;
    const { predictions, clue, target } = run;
    const done = !!predictions.final;
    get("progress").textContent = "Run " + run.number + " of " + runs.length;
    get("form").hidden = done;
    get("result").hidden = !done;
    get("clue").hidden = clue;
    input.value = predictions.first ? clock(predictions.first) : "";
    input.setCustomValidity("");
    get("caption").textContent =
      "Opening average " +
      clock(run.opening) +
      "/mi." +
      (clue || done ? " Feet show the net change in elevation for each mile." : "") +
      (clue && !done ? " Keep or revise your guess." : "");
    get("splits").replaceChildren();
    run.pace.forEach((seconds, i) => {
      const cell = document.createElement("li");
      const pace = i < 3 || done ? clock(seconds) : "?";
      const feet = run.elevation[i];
      cell.innerHTML = "<span>Mile " + (i + 1) + "</span><strong>" + pace + "</strong>";
      if (clue || done) {
        const height = document.createElement("span");
        height.textContent = (feet > 0 ? "+" : "") + feet + " ft";
        cell.append(height);
      }
      if (reveal && i >= 3) {
        cell.className = "guess-reveal";
        cell.style.animationDelay = (i - 3) * 0.4 + "s";
      }
      get("splits").append(cell);
    });
    if (!done) return;
    get("actual").textContent = "Miles 4–6 averaged " + clock(target) + "/mi.";
    const comparison = get("comparison");
    comparison.replaceChildren();
    const keys = clue ? ["first", "final", ...modelKeys] : ["final", ...modelKeys];
    for (const key of keys) {
      const item = document.createElement("li");
      const label = !clue && key === "final" ? "You" : names[key];
      item.innerHTML = "<span>" + label + "</span><b>" + clock(predictions[key]) + "</b><small>" + miss(run, key).toFixed(1) + " s/mi off</small>";
      comparison.append(item);
    }
    get("result").classList.toggle("guess-reveal", reveal);
    get("next").hidden = runs.every((r) => r.predictions.final);
    if (get("next").hidden) {
      get("progress").textContent += " · Set complete";
      get("score").open = true;
    }
  }
  function next() {
    show(runs.find((run) => !run.predictions.final) || runs[runs.length - 1]);
  }
  function chooseSet() {
    runs = sets[get("set").value];
    get("board").hidden = get("scores").hidden = !runs.length;
    if (!runs.length) {
      get("progress").textContent = "Waiting for the first run after the model freeze.";
      return;
    }
    next();
    scorecard();
  }
  get("form").onsubmit = (event) => {
    event.preventDefault();
    const match = input.value.trim().match(/^(0?[1-9]|[1-9]\d):?([0-5]\d)$/);
    if (!match) {
      input.setCustomValidity("Enter minutes and seconds, like 6:30 or 630.");
      input.reportValidity();
      return;
    }
    const seconds = Number(match[1]) * 60 + Number(match[2]);
    const takeClue = event.submitter === get("clue");
    const guesses = current.predictions;
    if (!guesses.first) guesses.first = seconds;
    if (takeClue) current.clue = true;
    else guesses.final = seconds;
    try {
      localStorage.setItem(current.key, JSON.stringify({ first: guesses.first, final: guesses.final, clue: current.clue }));
    } catch {
      storageWarning();
    }
    show(current, !takeClue);
    if (takeClue) {
      input.select();
    } else {
      scorecard();
      get("actual").focus({ preventScroll: true });
    }
  };
  input.oninput = () => input.setCustomValidity("");
  get("next").onclick = () => {
    next();
    input.focus();
  };
  get("set").onchange = chooseSet;
  get("revisit").onchange = (event) => {
    if (!event.target.value) return;
    show(runs[event.target.value - 1]);
    get("actual").focus();
  };
  for (const [key, label] of Object.entries(names)) get("sort").add(new Option(label, key));
  get("sort").value = "final";
  get("sort").onchange = rankMisses;
  get("method").textContent =
    "From Nov 9 to Dec 6, 2026, I took runs with six full miles and elevation data. I fit version 1 on the first " +
    training.length +
    " runs. The constant guess is their average for miles 4–6. The original test uses the next " +
    sets.test.length +
    " runs. I had already seen these results when I designed the hills model. I froze the models on Dec 8. Later runs get a separate score as I import them.";
  chooseSet();
  root.querySelector(".experiment").hidden = false;
})();
