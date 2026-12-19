(() => {
  const panel = document.querySelector("#replay");
  const { clips, size, walls } = JSON.parse(document.querySelector("#clips").textContent);
  const canvases = [...panel.querySelectorAll("canvas")];
  const clip = panel.querySelector("#clip");
  const last = panel.querySelector("#last");
  const frame = panel.querySelector("#frame");
  const play = panel.querySelector("button");
  let timer;
  let preview = true;

  function overlap(actual, prediction) {
    const shared = prediction.filter((pixel) => actual.includes(pixel)).length;
    return shared / (actual.length + prediction.length - shared);
  }
  const percent = (n) => (100 * n).toFixed(1) + "%";
  function draw() {
    const i = frame.valueAsNumber - 1;
    const seen = i < 4 || (last.checked && i === 19);
    const data = clips[Number(clip.value) - 1];
    const models = data[last.checked ? "gap" : "forecast"];
    const truth = data.truth[i];
    const descriptions = [];
    [truth, models.kvae[i], models.box[i]].forEach((pixels, j) => {
      const canvas = canvases[j];
      canvas.width = canvas.height = size;
      const ctx = canvas.getContext("2d");
      function paint(points, color) {
        ctx.fillStyle = color;
        for (const n of points) ctx.fillRect(n % size, Math.floor(n / size), 1, 1);
      }
      paint(walls, "#777970");
      paint(truth, "#c8c9bf");
      paint(pixels, getComputedStyle(canvas).color);
      const label = seen ? "Shown" : j ? percent(overlap(truth, pixels)) : "Hidden";
      canvas.nextElementSibling.textContent = label;
      const name = canvas.previousElementSibling.textContent;
      const x = pixels.reduce((sum, n) => sum + (n % size), 0) / pixels.length;
      const y = pixels.reduce((sum, n) => sum + Math.floor(n / size), 0) / pixels.length;
      canvas.setAttribute(
        "aria-label",
        name + ", " + label + (pixels.length ? ", center at pixel " + x.toFixed(1) + ", " + y.toFixed(1) : ", no ball")
      );
      descriptions.push(name + " " + label);
    });
    frame.nextElementSibling.textContent = frame.value + " / 20";
    frame.setAttribute("aria-valuetext", "Frame " + frame.value + ". " + descriptions.join(". "));
  }
  function pause() {
    clearInterval(timer);
    timer = null;
    play.textContent = frame.value === "20" ? "Replay" : "Play";
  }
  function update() {
    pause();
    const data = clips[Number(clip.value) - 1];
    const models = data[last.checked ? "gap" : "forecast"];
    function average(frames) {
      let sum = 0;
      for (let i = 4; i < 19; i++) sum += overlap(data.truth[i], frames[i]);
      return percent(sum / 15);
    }
    panel.querySelector(".clip-score").textContent =
      "Average overlap on frames 5–19 · KVAE " + average(models.kvae) + " · Fitted box " + average(models.box);
    draw();
  }
  play.onclick = () => {
    if (timer) return pause();
    if (preview || frame.value === "20") frame.value = "1";
    preview = false;
    play.textContent = "Pause";
    draw();
    timer = setInterval(() => {
      frame.stepUp();
      draw();
      if (frame.value === "20") pause();
    }, 200);
  };
  clip.onchange = last.onchange = update;
  frame.oninput = () => {
    preview = false;
    pause();
    draw();
  };
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  const example = document.querySelector("#counterexample");
  example.href = "#replay";
  example.onclick = () => {
    clip.value = "2";
    last.checked = false;
    frame.value = "13";
    preview = true;
    update();
  };
  panel.hidden = false;
  update();
})();
