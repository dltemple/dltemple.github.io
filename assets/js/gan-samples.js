(() => {
  const picker = document.querySelector(".gan-picker");
  const grid = picker.querySelector(".gan-grid");
  const zoom = picker.querySelector(".gan-zoom");
  const row = picker.querySelector("#gan-row");
  const sample = picker.querySelector("#gan-sample");
  const descriptions = [
    "Small points against changing background noise.",
    "Short horizontal marks give way to a bright, bent streak.",
    "A fuzzy spot brightens, sharpens, and fades.",
    "A diagonal streak gives way to bright spots and horizontal lines.",
    "Short dashes emerge from a grainy background.",
    "An elongated mark gives way to scattered points.",
    "A streak tilts through vertical and fades.",
    "A bright spot grows and shrinks.",
    "A cluster of spots stretches into a broken streak.",
  ];

  function update() {
    picker.style.setProperty("--row", row.valueAsNumber - 1);
    picker.style.setProperty("--sample", sample.valueAsNumber - 1);
    for (const input of [row, sample]) input.previousElementSibling.textContent = input.value + " / " + input.max;
    row.setAttribute("aria-valuetext", row.value + " of " + row.max + ". " + descriptions[row.valueAsNumber - 1]);
    sample.setAttribute("aria-valuetext", sample.value + " of " + sample.max);
  }

  function inspect(event) {
    const bounds = grid.getBoundingClientRect();
    row.value = 1 + Math.floor(((event.clientY - bounds.top) / bounds.height) * row.max);
    sample.value = 1 + Math.floor(((event.clientX - bounds.left) / bounds.width) * sample.max);
    update();
  }

  grid.onpointerdown = (event) => {
    if (event.button !== 0) return;
    grid.setPointerCapture(event.pointerId);
    inspect(event);
  };
  grid.onpointermove = (event) => {
    if (grid.hasPointerCapture(event.pointerId)) inspect(event);
  };
  row.oninput = sample.oninput = update;
  zoom.style.backgroundImage = 'url("' + grid.querySelector("img").src + '")';
  update();
  zoom.hidden = false;
  picker.querySelector(".gan-controls").hidden = false;
})();
