(() => {
  const panel = document.querySelector(".exposure");
  const mount = panel.querySelector("select");
  const duration = panel.querySelector("input");
  const canvas = panel.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const stars = Array.from({ length: 180 }, () => ({
    x: Math.random() * 1.25 - 0.25,
    y: Math.random() * 1.2,
    brightness: Math.random() ** 3,
    color: Math.random() < 0.3 ? "#b6caff" : "#eff7ff",
  }));

  function draw() {
    const { width, height } = canvas.getBoundingClientRect();
    const ratio = window.devicePixelRatio;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    ctx.scale(ratio, ratio);
    ctx.lineCap = "round";
    const tracking = mount.value === "tracking";
    const seconds = duration.valueAsNumber;
    const arcseconds = 15 * seconds;
    const length = (width * arcseconds) / 3600;

    function trail(x, y, distance, brightness, color) {
      ctx.beginPath();
      ctx.globalAlpha = 0.2 + brightness * 0.8;
      ctx.lineWidth = 0.8 + brightness * 2;
      ctx.shadowColor = color;
      ctx.shadowBlur = brightness * 7 * ratio;
      if (distance) {
        ctx.moveTo(x, y);
        ctx.lineTo(x + distance * Math.cos(0.25), y - distance * Math.sin(0.25));
        ctx.strokeStyle = color;
        ctx.stroke();
      } else {
        ctx.arc(x, y, ctx.lineWidth / 2, 0, 2 * Math.PI);
        ctx.fillStyle = color;
        ctx.fill();
      }
    }

    for (const star of stars) {
      trail(star.x * width, star.y * height, tracking ? 0 : length, star.brightness, star.color);
    }
    trail(width / 2, height / 2, tracking ? -length : 0, 1, "#ffca69");
    panel.querySelector(".exposure-time").textContent = seconds + " s";
    duration.setAttribute("aria-valuetext", seconds === 1 ? "1 second" : seconds + " seconds");
    const result = tracking ? "The stars stay sharp. The satellite trails" : "The satellite stays sharp. The stars trail";
    panel.querySelector("#sky-result").textContent = result + " " + arcseconds + " arcseconds.";
  }

  panel.hidden = false;
  panel.oninput = draw;
  new ResizeObserver(draw).observe(canvas);
})();
