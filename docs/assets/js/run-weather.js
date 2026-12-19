(() => {
  const root = document.getElementById("run-weather");
  const get = (id) => root.querySelector("#weather-" + id);
  const data = JSON.parse(document.getElementById("weather-data").textContent);
  if (!data?.groups.length) return;

  const location = get("location");
  const metric = get("metric");
  const chart = get("chart");
  let selected = 0;
  const areas = data.groups.map((group, i) => {
    const button = document.createElement("button");
    button.type = "button";
    const name = document.createElement("b");
    name.textContent = group.name;
    const count = document.createElement("small");
    count.textContent = group.n + " runs";
    button.append(name, document.createElement("span"), count);
    button.onclick = () => {
      selected = i;
      render();
    };
    return button;
  });
  location.replaceChildren(...areas);

  const pace = (seconds) => {
    const n = Math.round(seconds);
    return Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  };
  const signed = (value, digits = 1) =>
    value.toLocaleString("en-US", {
      signDisplay: "exceptZero",
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });

  const paces = data.groups.flatMap((group) => Object.values(group.metrics).flatMap((m) => m.bins.map((bin) => bin.y)));
  const low = Math.floor(Math.min(...paces) / 10) * 10;
  const high = Math.max(low + 10, Math.ceil(Math.max(...paces) / 10) * 10);
  get("fast").textContent = pace(low);
  get("slow").textContent = pace(high);

  function estimate(box, label, stats) {
    box.innerHTML = "<b>" + label + "</b>";
    if (!Number.isFinite(stats?.slope)) {
      box.append("Too few comparable runs");
      return;
    }
    const slope = signed(stats.slope);
    const interval =
      Number.isFinite(stats.lo) && Number.isFinite(stats.hi)
        ? "95% interval " + signed(stats.lo) + " to " + signed(stats.hi)
        : "95% interval unavailable";
    const r = Number.isFinite(stats.r) ? "r = " + signed(stats.r, 2) + " · " : "";
    const direction = Number(slope) === 0 ? "" : stats.slope > 0 ? " · slower" : " · faster";
    box.innerHTML += "<strong>" + slope + " s/mi" + direction + "</strong><span>" + interval + "</span><span>" + r + stats.n + " runs</span>";
  }

  function render() {
    const key = metric.value;
    const { bins, raw, adjusted } = data.groups[selected].metrics[key];
    const name = metric.selectedOptions[0].text;
    const humidity = key === "rh";
    areas.forEach((button, i) => {
      const group = data.groups[i];
      const mean = (field) => group.metrics[key].bins.reduce((sum, bin) => sum + bin.n * bin[field], 0) / group.n;
      button.setAttribute("aria-pressed", i === selected);
      button.querySelector("span").textContent = pace(mean("y")) + "/mi · " + Math.round(mean("x")) + (humidity ? "%" : "°F");
    });
    const change = humidity ? "10 percentage points" : "10°F";
    get("contrast").textContent = "When " + name.toLowerCase() + " is " + change + " higher";
    estimate(get("raw"), "Unadjusted", raw);
    estimate(get("adjusted"), "Adjusted", adjusted);
    get("axis").textContent = { temp: "Temp.", dew: "Dew point", rh: "Humidity" }[key];
    chart.hidden = !bins.length;
    chart.tBodies[0].innerHTML = bins
      .map(({ x, y, n }) => {
        const weather = x.toFixed(1) + (humidity ? "%" : "°F");
        const position = (100 * (y - low)) / (high - low);
        return `<tr>
        <th scope="row">${weather}</th>
        <td aria-hidden="true"><div class="weather-track" style="--pace:${position}%"></div></td>
        <td>${pace(y)}</td><td>${n}</td>
      </tr>`;
      })
      .join("");
  }

  metric.onchange = render;
  render();
  root.querySelector(".experiment").hidden = false;
})();
