(() => {
  const root = document.querySelector("#run-race");
  const data = document.querySelector("#experiment-data");
  if (!root || !data) return;
  const race = JSON.parse(data.textContent).race;
  if (!race) return;

  const { labels, step, times, elevation, note } = race;
  if (!(step > 0) || labels?.length !== 2 || times?.length !== 2) return;
  const last = times[0]?.length - 1;
  const valid = (row) => row?.length === last + 1 && row[0] === 0 && row.every((t, i) => Number.isFinite(t) && (!i || t > row[i - 1]));
  if (!(last > 0) || !times.every(valid)) return;

  const get = (selector) => root.querySelector(selector);
  const play = get("#race-play");
  const clock = get("#race-clock");
  const gap = get("#race-gap");
  const lanes = root.querySelectorAll(".race-lane");
  const miles = last * step;
  const end = Math.ceil(Math.max(...times.map((row) => row[last])));
  const distance = (value) => Number(value.toFixed(2));
  const duration = (value) => {
    const seconds = Math.round(value);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };

  function milesAt(row, seconds) {
    const next = row.findIndex((t) => t > seconds);
    if (next < 0) return miles;
    const i = next - 1;
    return step * (i + (seconds - row[i]) / (row[next] - row[i]));
  }

  function timeAt(row, mile) {
    const index = mile / step;
    const i = Math.floor(index);
    if (i >= last) return row[last];
    return row[i] + (index - i) * (row[i + 1] - row[i]);
  }

  clock.max = end;
  get("#race-note").textContent = [note, "Positions between checkpoints are estimates."].filter(Boolean).join(" ");
  get(".race-axis span:last-child").textContent = distance(miles) + " mi";
  lanes.forEach((lane, i) => {
    lane.querySelector("b").textContent = labels[i];
    root.querySelectorAll("thead th")[i + 1].textContent = labels[i];
  });

  if (elevation?.length === last + 1 && elevation.every(Number.isFinite)) {
    const low = Math.min(...elevation);
    const high = Math.max(...elevation);
    const points = elevation.map((ft, i) => {
      const height = high === low ? 0.5 : (ft - low) / (high - low);
      return (100 * i) / last + "% " + (90 - 80 * height) + "%";
    });
    get(".race-hill").style.setProperty("--profile", "polygon(0% 100%," + points.join(",") + ",100% 100%)");
    get(".race-profile small").textContent = "Elevation relative to the start · " + Math.round(low) + " to " + Math.round(high) + " ft";
    get(".race-profile").hidden = false;
  }

  for (let from = 0; from < distance(miles); from++) {
    const to = Math.min(from + 1, miles);
    const splits = times.map((row) => Math.round(timeAt(row, to) - timeAt(row, from)));
    const tr = get("tbody").insertRow();
    const label = document.createElement("th");
    label.scope = "row";
    label.textContent = from + "–" + distance(to);
    tr.append(label);
    splits.forEach((seconds, i) => {
      const cell = tr.insertCell();
      cell.textContent = duration(seconds);
      if (seconds < splits[1 - i]) cell.style.fontWeight = "600";
    });
  }

  function render(seconds) {
    clock.value = seconds;
    get("#race-time").textContent = duration(seconds) + " / " + duration(end);
    const positions = times.map((row) => milesAt(row, seconds));
    positions.forEach((mile, i) => {
      root.style.setProperty(i ? "--second" : "--first", (100 * mile) / miles + "%");
      const finish = seconds >= times[i][last] ? " · " + duration(times[i][last]) : "";
      lanes[i].querySelector("span").textContent = mile.toFixed(2) + " mi" + finish;
    });
    const common = Math.min(...positions);
    const delta = timeAt(times[0], common) - timeAt(times[1], common);
    const lead = Math.round(Math.abs(delta));
    const marker = common.toFixed(2) + " mi";
    gap.textContent = lead ? labels[delta > 0 ? 1 : 0] + " reached " + marker + " " + duration(lead) + " sooner." : "Tied at " + marker + ".";
    clock.setAttribute("aria-valuetext", duration(seconds) + " elapsed. " + gap.textContent);
  }

  let frame;
  function pause() {
    cancelAnimationFrame(frame);
    frame = null;
    play.textContent = Number(clock.value) >= end ? "Replay" : "Play";
  }
  play.onclick = () => {
    if (frame) return pause();
    if (Number(clock.value) >= end) render(0);
    const start = performance.now();
    const offset = Number(clock.value);
    play.textContent = "Pause";
    function tick(now) {
      const seconds = Math.min(end, offset + (end * Math.max(0, now - start)) / 24000);
      render(seconds);
      if (seconds >= end) pause();
      else frame = requestAnimationFrame(tick);
    }
    frame = requestAnimationFrame(tick);
  };
  clock.oninput = () => {
    pause();
    render(Number(clock.value));
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  render(0);
  root.hidden = false;
})();
