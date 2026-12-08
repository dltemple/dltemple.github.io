export function createPlayback(button, millisecondsPerFrame, draw) {
  let request = null;

  function pause() {
    cancelAnimationFrame(request);
    request = null;
    button.textContent = "Play";
  }

  function toggle(start, end) {
    if (request !== null) return pause();
    button.textContent = "Pause";
    const began = performance.now();
    let previous = start;
    draw(start);
    function tick(now) {
      const index = Math.min(end, start + Math.floor(Math.max(0, now - began) / millisecondsPerFrame));
      if (index !== previous) draw(index);
      previous = index;
      if (index === end) pause();
      else request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  return { toggle, pause };
}
