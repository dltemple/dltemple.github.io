(() => {
  const get = (selector) => document.querySelector("#running " + selector);
  const { through, months } = JSON.parse(document.querySelector("#run-data").textContent);
  const [year, month, day] = through.split("-").map(Number);
  const partial = day < new Date(year, month, 0).getDate();
  const names = "January February March April May June July August September October November December".split(" ");
  const total = { runs: 0, meters: 0, seconds: 0, feet: 0, graded: 0 };
  for (const row of months) {
    for (const key of Object.keys(total)) total[key] += row[key];
  }
  const number = (value) => value.toLocaleString("en-US", { maximumFractionDigits: 1 });
  const clock = (value) => {
    const seconds = Math.round(value);
    return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
  };
  const range = (i) => (partial && i === month - 1 ? names[i] + " 1–" + day : names[i]);
  let unit = "mi";
  let selected = -1;
  const buttons = months.map((row, i) => {
    const button = document.createElement("button");
    button.className = "run-month";
    if (partial && i === month - 1) button.classList.add("partial");
    button.innerHTML =
      '<span class="run-column"><span class="run-value"></span><span class="run-fill"></span></span><span>' + names[i].slice(0, 3) + "</span>";
    button.onclick = () => {
      selected = selected === i ? -1 : i;
      render();
    };
    get(".run-chart").append(button);
    return button;
  });

  function measures(row) {
    const distance = row.meters / (unit === "mi" ? 1609.344 : 1000);
    const ascent = row.feet * (unit === "mi" ? 1 : 0.3048);
    return {
      distance,
      ascent,
      pace: distance ? row.seconds / distance : null,
      climb: row.graded ? ascent / (row.graded / (unit === "mi" ? 1609.344 : 1000)) : null,
      average: row.runs ? distance / row.runs : null,
    };
  }

  function render() {
    const row = months[selected] || total;
    const m = measures(row);
    const vertical = unit === "mi" ? "ft" : "m";
    const minutes = Math.round(row.seconds / 60);
    get("#distance").textContent = number(m.distance) + " " + unit;
    get("#period").textContent = selected < 0 ? "Jan 1 – " + names[month - 1].slice(0, 3) + " " + day : range(selected);
    const stats = [
      [row.runs, "runs"],
      [Math.floor(minutes / 60) + "h " + (minutes % 60) + "m", "timer time"],
      [m.pace === null ? "–" : clock(m.pace), "avg pace / " + unit],
      [row.graded ? number(Math.round(m.ascent)) : "–", vertical + " climbed (est.)"],
    ];
    get(".run-stats").innerHTML = stats.map(([value, label]) => "<div><b>" + value + "</b><small>" + label + "</small></div>").join("");
    get("#equivalent").textContent = row.runs
      ? number(m.average) + " " + unit + " per run · " + number(row.meters / 42195) + " marathons’ worth of distance"
      : "";
    get("#run-year").setAttribute("aria-pressed", selected < 0);
    for (const u of ["km", "mi"]) get("#" + u).setAttribute("aria-pressed", u === unit);
    get("option[value=climb]").textContent = "Climbing per " + (unit === "mi" ? "mile" : "km");

    const metric = get("#metric").value;
    const pace = metric === "pace";
    const units = { distance: unit, pace: "min/" + unit, climb: vertical + "/" + unit, average: unit + "/run" };
    const values = months.map((row) => measures(row)[metric]);
    const valid = values.filter((v) => v !== null);
    const max = Math.max(0, ...valid);
    const min = Math.min(...valid);
    get(".run-chart").classList.toggle("pace", pace);
    get("#scale").textContent = units[metric] + (pace ? " · faster is higher" : "");
    buttons.forEach((button, i) => {
      const value = values[i];
      const display = value === null ? "–" : pace ? clock(value) : number(value);
      let height = max ? value / max : 0;
      if (pace) height = max === min ? 0.5 : 0.12 + (0.84 * (max - value)) / (max - min);
      button.style.setProperty("--height", (value === null ? 0 : height * 100) + "%");
      button.querySelector(".run-fill").hidden = value === null;
      button.querySelector(".run-value").textContent = display;
      button.setAttribute("aria-pressed", i === selected);
      button.setAttribute("aria-label", range(i) + ", " + (value === null ? "no runs" : display + " " + units[metric]));
    });
  }
  get("#run-year").onclick = () => {
    selected = -1;
    render();
  };
  for (const u of ["km", "mi"])
    get("#" + u).onclick = () => {
      unit = u;
      render();
    };
  get("#metric").onchange = render;
  if (partial) get("#partial").textContent = names[month - 1] + " is partial.";
  render();
  get("#run-history").hidden = false;
  get("#run-fallback").hidden = true;
})();
