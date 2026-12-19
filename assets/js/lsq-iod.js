(async () => {
  const panel = document.querySelector(".lsq");
  const year = document.getElementById("lsq-year");
  const spacecraft = document.getElementById("lsq-satellite");
  const metric = document.getElementById("lsq-error");
  const days = document.getElementById("lsq-days");
  const total = document.getElementById("lsq-total");
  const dayLabel = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const models = ["physics", "ridge", "gru"];

  function render(records) {
    const field = metric.value;
    const laser = field === "laser";
    const count = laser ? "laserN" : "n";
    const rows = records.filter((row) => row.date.startsWith(year.value) && row.satellite === spacecraft.value);
    const dates = [...new Set(rows.map((row) => row.date))];

    function compare(group) {
      return models.map((model) => {
        const samples = group.filter((row) => row.model === model);
        const squaredError = samples.reduce((sum, row) => sum + row[field], 0);
        const n = samples.reduce((sum, row) => sum + row[count], 0);
        return 100 * Math.sqrt(squaredError / n);
      });
    }

    const daily = dates.map((date) => compare(rows.filter((row) => row.date === date)));
    const max = Math.max(...daily.flat());
    const n = rows.filter((row) => row.model === "physics").reduce((sum, row) => sum + row[count], 0);
    document.getElementById("lsq-caption").textContent = metric.selectedOptions[0].text + " · Root mean square error (cm)";
    document.getElementById("lsq-context").textContent =
      n.toLocaleString("en-US") + (laser ? " laser measurements · 1–2 hours ahead" : " forecasts · One orbit ahead");

    function scoreRow(label, scores) {
      const row = document.createElement("tr");
      const heading = document.createElement("th");
      heading.scope = "row";
      heading.textContent = label;
      row.append(heading);
      for (const score of scores) {
        const cell = row.insertCell();
        cell.textContent = score.toFixed(1);
        cell.style.setProperty("--length", (100 * score) / max + "%");
      }
      return row;
    }

    days.replaceChildren(...dates.map((date, i) => scoreRow(dayLabel.format(new Date(date)), daily[i])));
    total.replaceChildren(scoreRow("All days", compare(rows)));
  }

  try {
    const response = await fetch(document.getElementById("lsq-download").href);
    if (!response.ok) throw new Error(response.statusText);
    const rows = (await response.text()).trim().split("\n").slice(1);
    const records = rows.map((line) => {
      const [date, satellite, model, ...values] = line.split(",");
      const [n, radial, along, cross, laserN, laser] = values.map(Number);
      return { date, satellite, model, n, radial, along, cross, laserN, laser, position: radial + along + cross };
    });
    render(records);
    panel.hidden = false;
    panel.addEventListener("change", () => render(records));
  } catch {
    document.getElementById("lsq-failure").hidden = false;
    panel.style.display = "none";
  }
})();
