(() => {
  const get = (selector) => document.querySelector("#running " + selector);
  const log = JSON.parse(document.querySelector("#run-data").textContent);
  const history = JSON.parse(document.querySelector("#past-runs").textContent) || {};
  const [currentYear, month, day] = log.through.split("-").map(Number);
  const partial = day < new Date(currentYear, month, 0).getDate();
  const yearSelect = get("#year");
  const names = "January February March April May June July August September October November December".split(" ");
  const endDate = names[month - 1].slice(0, 3) + " " + day + ", " + currentYear;
  history[currentYear] = log.months;
  const firstYear = Math.min(...Object.keys(history).map(Number));
  const totals = {};
  const combined = { runs: 0, meters: 0 };
  if (firstYear < currentYear) {
    yearSelect.add(new Option("All years", "all"));
  }
  for (let year = currentYear; year >= firstYear; year--) {
    const total = { runs: 0, meters: 0, seconds: 0, feet: 0, graded: 0 };
    for (const row of history[year] || []) {
      if (year !== currentYear) row.graded = row.meters;
      for (const key of Object.keys(total)) total[key] += row[key];
    }
    if (year !== currentYear && total.runs) yearSelect.add(new Option(year, year));
    totals[year] = total;
    combined.runs += total.runs;
    combined.meters += total.meters;
  }
  const number = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const clock = (value) => {
    const seconds = Math.round(value);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  let unit = "mi";
  let selected = -1;
  const buttons = names.map((name, i) => {
    const button = document.createElement("button");
    button.className = "run-month";
    button.innerHTML =
      '<span class="run-column"><span class="run-value"></span><span class="run-fill"></span></span><span>' + name.slice(0, 3) + "</span>";
    button.onclick = () => {
      selected = selected === i ? -1 : i;
      render();
    };
    return button;
  });
  get(".run-chart").replaceChildren(...buttons);

  const metersPerUnit = () => (unit === "mi" ? 1609.344 : 1000);
  function measures(row) {
    const distance = row.meters / metersPerUnit();
    const ascent = row.feet * (unit === "mi" ? 1 : 0.3048);
    return {
      distance,
      ascent,
      pace: distance ? row.seconds / distance : null,
      climb: row.graded ? ascent / (row.graded / metersPerUnit()) : null,
      average: row.runs ? distance / row.runs : null,
    };
  }

  function showDistance(row) {
    const distance = row.meters / metersPerUnit();
    get("#distance").innerHTML = number(distance) + " <span>" + unit + "</span>";
    get("#equivalent").textContent = row.runs
      ? number(distance / row.runs) + " " + unit + " per run · " + number(row.meters / 42195) + " marathons’ worth of distance"
      : "No runs logged this month.";
  }

  function showYears() {
    showDistance(combined);
    get("#period").textContent = firstYear + "–" + currentYear + " · " + number(combined.runs) + " logged runs";
    get("#run-source").textContent = "Strava for earlier years. Watch totals through " + endDate + ".";
    get(".run-stats").replaceChildren();
    const max = Math.max(...Object.values(totals).map((row) => row.meters));
    get(".run-years").replaceChildren();
    for (let year = currentYear; year >= firstYear; year--) {
      const button = document.createElement("button");
      const { meters, runs } = totals[year];
      const display = runs ? number(meters / metersPerUnit()) + " " + unit : "No logs";
      const incomplete = year === currentYear && (partial || month < 12);
      button.disabled = !runs;
      button.classList.toggle("partial", incomplete);
      button.style.setProperty("--width", (max ? (meters / max) * 100 : 0) + "%");
      button.innerHTML = "<span>" + year + (incomplete ? " YTD" : "") + '</span><span class="year-bar"></span><span>' + display + "</span>";
      button.onclick = () => {
        yearSelect.value = year;
        selectYear();
        yearSelect.focus();
      };
      get(".run-years").append(button);
    }
  }

  function render() {
    for (const u of ["km", "mi"]) get("#" + u).setAttribute("aria-pressed", u === unit);
    const all = yearSelect.value === "all";
    get("#compare-years").textContent = all ? String(currentYear) : "All years";
    get("#annual").hidden = !all;
    get("#monthly").hidden = all;
    if (all) return showYears();

    const year = Number(yearSelect.value);
    const current = year === currentYear;
    const months = history[year];
    const range = (i) => (current && partial && i === month - 1 ? names[i] + " 1–" + day + ", " + year : names[i] + " " + year);
    const row = months[selected] || totals[year];
    const m = measures(row);
    const vertical = unit === "mi" ? "ft" : "m";
    const minutes = Math.round(row.seconds / 60);
    showDistance(row);
    get("#period").textContent = selected >= 0 ? range(selected) : current ? "Jan 1 – " + endDate : String(year);
    get("#run-source").textContent = current
      ? "Watch time and estimated elevation gain, from Strava."
      : "Distance, time, and elevation gain from Strava.";
    const stats = [
      [row.runs, "logged runs"],
      [Math.floor(minutes / 60) + "h " + (minutes % 60) + "m", current ? "watch time" : "Strava time"],
      [m.pace === null ? "–" : clock(m.pace), "pace (min/" + unit + ")"],
      [row.graded ? number(Math.round(m.ascent)) : "–", vertical + (current ? " climbed (est.)" : " climbed")],
    ];
    get(".run-stats").innerHTML = stats.map(([value, label]) => "<div><b>" + value + "</b><small>" + label + "</small></div>").join("");
    get("#run-year").hidden = selected < 0;
    get("#run-hint").hidden = selected >= 0;
    get("#partial").textContent = current && partial ? names[month - 1] + " is partial." : "";
    const metric = get("#metric").value;
    const pace = metric === "pace";
    const units = { distance: unit, pace: "min/" + unit, climb: vertical + "/" + unit, average: unit + "/run" };
    const labels = { distance: "Distance", pace: "Pace", climb: "Climb", average: "Average" };
    for (const option of get("#metric").options) option.textContent = labels[option.value] + " (" + units[option.value] + ")";
    const values = months.map((row) => measures(row)[metric]);
    const valid = values.filter((v) => v !== null);
    const max = Math.max(0, ...valid);
    const min = Math.min(...valid);
    get(".run-chart").classList.toggle("pace", pace);
    get("#scale").textContent = pace ? "Higher dots mean a faster pace." : "";
    buttons.forEach((button, i) => {
      button.hidden = !months[i] || (current && i >= month);
      if (button.hidden) return;
      button.classList.toggle("partial", current && partial && i === month - 1);
      const value = values[i];
      const display = value === null ? "–" : pace ? clock(value) : number(value);
      let height = max ? value / max : 0;
      if (pace) height = max === min ? 0.5 : 0.18 + (0.8 * (max - value)) / (max - min);
      button.style.setProperty("--height", (value === null ? 0 : height * 100) + "%");
      button.querySelector(".run-fill").hidden = value === null;
      button.querySelector(".run-value").textContent = display;
      button.setAttribute("aria-pressed", i === selected);
      button.setAttribute("aria-label", range(i) + ", " + (value === null ? "no data" : display + " " + units[metric]));
    });
  }
  function selectYear() {
    selected = -1;
    const url = new URL(location.href);
    url.searchParams.set("year", yearSelect.value);
    window.history.replaceState(null, "", url);
    render();
  }
  const requestedYear = new URLSearchParams(location.search).get("year");
  if ([...yearSelect.options].some((option) => option.value === requestedYear)) {
    yearSelect.value = requestedYear;
    get(".run-method").after(get("#spring"));
  }
  yearSelect.onchange = selectYear;
  get("#compare-years").onclick = () => {
    yearSelect.value = yearSelect.value === "all" ? String(currentYear) : "all";
    selectYear();
  };
  get("#run-year").onclick = () => {
    buttons[selected].focus();
    selected = -1;
    render();
  };
  for (const u of ["km", "mi"])
    get("#" + u).onclick = () => {
      unit = u;
      render();
    };
  get("#metric").onchange = render;
  render();
  get("#run-history").hidden = false;
  get("#run-fallback").hidden = true;

  async function spring() {
    const response = await fetch("/running/targets.json", { cache: "no-cache" });
    if (!response.ok) throw Error();
    const targets = await response.json();
    const panels = [...get("#daily-plan").querySelectorAll("article")];
    const dates = panels.map((panel) => panel.dataset.week);
    const valid = (n) => Number.isFinite(n) && n >= 0 && n <= 999;
    if (!dates.every((d) => valid(targets[d]))) throw Error();
    const actual = log.marathon;
    const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/New_York" });
    const short = (d) => new Date(d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
    const sum = (values) => values.reduce((a, b) => a + b, 0);
    const editor = get("#block-editor");
    const input = get("#block-input");
    const key = (d) => "spring-target-" + d;
    const current = dates.filter((d) => d <= today).pop() || dates[0];
    let week = current;
    const expand = get("#week-expand");
    const days = [...get("#daily-plan").querySelectorAll("article details")];
    const dateOf = (day) => day.querySelector("time").dateTime;
    let opened = [today];
    try {
      const view = JSON.parse(localStorage.getItem("spring-view"));
      if (view?.today === today && dates.includes(view.week) && Array.isArray(view.opened)) {
        week = view.week;
        opened = view.opened;
      }
    } catch {}
    function remember() {
      expand.textContent = panels[dates.indexOf(week)].querySelector("details:not([open])") ? "Expand week" : "Collapse week";
      try {
        localStorage.setItem("spring-view", JSON.stringify({ today, week, opened: days.filter((day) => day.open).map(dateOf) }));
      } catch {}
    }
    for (const day of days) {
      if (dateOf(day) === today) {
        day.classList.add("today");
        day.querySelector("time").textContent = "Today";
      }
      day.open = opened.includes(dateOf(day));
      day.ontoggle = remember;
    }
    expand.onclick = () => {
      const panel = panels[dates.indexOf(week)];
      const open = !!panel.querySelector("details:not([open])");
      for (const day of panel.querySelectorAll("details")) day.open = open;
    };
    const bars = dates.map((d, i) => {
      const button = document.createElement("button");
      button.textContent = i === 6 || i === 13 ? "◆" : i + 1;
      button.classList.toggle("race", button.textContent === "◆");
      button.onclick = () => {
        if (d === week) return;
        if (input.value !== input.defaultValue && !confirm("Discard the unsaved target?")) return;
        week = d;
        draw();
        remember();
      };
      get("#block-weeks").append(button);
      return button;
    });
    get("#week-prev").onclick = () => bars[dates.indexOf(week) - 1].click();
    get("#week-next").onclick = () => bars[dates.indexOf(week) + 1].click();
    get("#week-now").textContent = today < dates[0] ? "First week" : today > "2027-04-03" ? "Race week" : "This week";
    get("#week-now").onclick = () => bars[dates.indexOf(current)].click();
    let firstDraw = true;
    function draw(resetInput = true) {
      const plan = { ...targets };
      const edits = [];
      try {
        editor.hidden = false;
        for (const d of dates) {
          const stored = localStorage.getItem(key(d));
          if (stored === null || !valid(+stored)) continue;
          if (+stored === targets[d]) {
            if (firstDraw) localStorage.removeItem(key(d));
          } else {
            plan[d] = +stored;
            edits.push(`${short(d)}: ${targets[d]} → ${plan[d]} mi`);
          }
        }
      } catch {
        editor.hidden = true;
      }
      firstDraw = false;
      get("#block-edits").textContent = edits.join(" · ");
      get("#block-date").textContent = short(week);
      if (resetInput) input.value = input.defaultValue = plan[week];
      const miles = dates.map((d) => plan[d]);
      const logged = actual ? actual.meters.map((m) => m / 1609.344) : [];
      const max = Math.max(1, ...miles, ...logged);
      const distance = (mi) => number((mi * 1609.344) / metersPerUnit()) + " " + unit;
      get("#week-prev").disabled = week === dates[0];
      get("#week-next").disabled = week === dates.at(-1);
      const rows = [...panels[dates.indexOf(week)].querySelectorAll("[data-mi]")];
      for (const row of rows) row.textContent = distance(+row.dataset.mi);
      const written = sum(rows.map((row) => +row.dataset.mi));
      get("#week-difference").hidden = Math.abs(written - plan[week]) < 0.05;
      get("#week-difference").textContent = `Workouts total ${distance(written)}. Adjusted target: ${distance(plan[week])}.`;
      get("#block-total").textContent = `${edits.length ? "Draft · " : ""}14 weeks · ${distance(sum(miles))} planned · ${distance(
        Math.max(...miles)
      )} peak`;
      get("#block-logged").textContent = actual
        ? `${distance(sum(logged))} · public Strava runs through ${short(actual.through)}`
        : "Waiting for the first Strava update";
      dates.forEach((d, i) => {
        const bar = bars[i];
        panels[i].hidden = d !== week;
        let detail = `Week of ${short(d)} · ${distance(miles[i])} target`;
        if (actual && d <= actual.through) {
          const delta = logged[i] - miles[i];
          const closed = dates[i + 1] ? dates[i + 1] <= actual.through : today > "2027-04-03" && actual.through === "2027-04-03";
          detail += ` · ${distance(logged[i])} logged`;
          if (Math.abs(delta) >= 0.05) detail += ` · ${distance(Math.abs(delta))} ${delta > 0 ? "over" : closed ? "under" : "left"}`;
        }
        bar.style.setProperty("--target", (72 * miles[i]) / max + "px");
        bar.style.setProperty("--logged", (72 * (logged[i] || 0)) / max + "px");
        bar.title = detail;
        bar.setAttribute("aria-label", detail + (bar.classList.contains("race") ? ", race week" : ""));
        bar.setAttribute("aria-pressed", d === week);
        if (d === week) get("#block-detail").textContent = detail;
      });
    }
    function save(value) {
      try {
        if (value === targets[week]) localStorage.removeItem(key(week));
        else localStorage.setItem(key(week), value);
      } catch {
        get("#block-edits").textContent = "Could not save in this browser.";
        return;
      }
      draw();
    }
    get("#block-form").onsubmit = (event) => {
      event.preventDefault();
      save(input.valueAsNumber);
    };
    get("#block-reset").onclick = () => save(targets[week]);
    for (const u of ["km", "mi"]) get("#" + u).addEventListener("click", () => draw(false));
    addEventListener("storage", (e) => {
      if (!e.key || e.key.startsWith("spring-target-")) draw(input.value === input.defaultValue);
    });
    draw();
    remember();
    get("#week-nav").hidden = false;
    get("#block-chart").hidden = false;
  }
  spring().catch(() => {
    get("#block-total").textContent = "Weekly targets unavailable.";
  });
})();
