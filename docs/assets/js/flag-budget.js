(() => {
  // Figure 7 indexes each metric to the previous model at the original flag count.
  const results = [
    [5, 28.5, 49.9, 49.9, 22.5, 22.9, 24.4],
    [10, 40.8, 69.8, 62.2, 35.5, 36.9, 38.6],
    [15, 51.1, 77.8, 76.7, 44.6, 46.9, 48.6],
    [20, 54, 81.7, 84.6, 52.3, 53.4, 56.4],
    [25, 59.9, 92.4, 86.8, 60.1, 60, 63.4],
    [30, 63.7, 96.8, 92.4, 66.9, 66, 69.6],
    [35, 74.2, 101.1, 98.8, 72.9, 69.7, 75.7],
    [40, 81.2, 102, 105.1, 79.5, 73.7, 81.8],
    [45, 85.2, 105.2, 111.3, 82.7, 78.4, 85.1],
    [50, 87, 108.2, 115.2, 85.3, 82.5, 88.3],
    [55, 88.4, 111, 116.7, 87.4, 86, 91.2],
    [60, 88.8, 111, 118.2, 89.2, 87.4, 94.2],
    [65, 89.1, 111.6, 120.3, 91.1, 90.3, 96.3],
    [70, 92.4, 112.4, 123.4, 93.7, 92.9, 98.1],
    [75, 93.4, 114.5, 126.5, 94.6, 94, 99.8],
    [80, 95.6, 122.8, 128.8, 96, 95.2, 101.6],
    [85, 97.9, 123.5, 130.9, 97.5, 97.7, 103.3],
    [90, 99, 125.1, 131.1, 98.9, 99.2, 103.7],
    [95, 99.2, 126.2, 131.4, 99.3, 102, 104.9],
    [100, 100, 129.4, 131.8, 100, 103.2, 106.1],
    [105, 101.3, 131.2, 132.2, 101.1, 103.7, 107.3],
    [110, 102.5, 131.9, 132.6, 102.2, 104.6, 108.5],
    [115, 103.8, 133.7, 132.9, 103.4, 106.3, 109.4],
    [120, 104.4, 134, 133.3, 104, 107.2, 110.2],
    [125, 105, 134.1, 134.1, 104.7, 107.7, 111.2],
    [130, 105.6, 135.1, 135.2, 105.3, 108.9, 112.4],
    [135, 106.2, 136.7, 136.2, 105.9, 111.2, 113.5],
    [140, 106.8, 137, 137.3, 106.6, 112, 114.7],
    [145, 108.5, 137, 138.4, 107.1, 112.3, 115.8],
    [150, 110.3, 137, 139.4, 107.7, 112.9, 116.9],
  ];
  const panel = document.querySelector(".flag-budget");
  const slider = panel.querySelector("input");
  const count = panel.querySelector(".flag-setting span");
  const change = new Intl.NumberFormat("en-US", {
    style: "percent",
    signDisplay: "exceptZero",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  function showComparison(selector, dollars, frauds) {
    const [dollarCell, fraudCell] = panel.querySelectorAll(selector + " td");
    for (const [cell, ratio] of [
      [dollarCell, dollars],
      [fraudCell, frauds],
    ]) {
      cell.textContent = change.format(ratio - 1);
      cell.style.setProperty("--ratio", ratio);
    }
  }

  function update() {
    const [flags, previousDollars, weightedDollars, historyDollars, previousCount, weightedCount, historyCount] = results.find(
      (row) => row[0] === slider.valueAsNumber
    );
    count.textContent = flags + "% of the original count";
    slider.setAttribute("aria-valuetext", count.textContent);
    showComparison(".flag-weighted", weightedDollars / previousDollars, weightedCount / previousCount);
    showComparison(".flag-history", historyDollars / previousDollars, historyCount / previousCount);
  }

  slider.oninput = update;
  update();
  slider.hidden = false;
})();
