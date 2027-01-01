// `pace` is milliseconds per frame. `glide` interpolates between consecutive frames.
export function createPlayback(button, pace, draw, glide) {
  let request = null;
  let previous;

  function pause() {
    if (request !== null && glide) draw(previous);
    cancelAnimationFrame(request);
    request = null;
    button.textContent = "Play";
  }

  function toggle(start, end) {
    if (request !== null) return pause();
    button.textContent = "Pause";
    const millisecondsPerFrame = typeof pace === "function" ? pace() : pace;
    const began = performance.now();
    previous = start;
    draw(start);
    function tick(now) {
      const exact = Math.min(end, start + Math.max(0, now - began) / millisecondsPerFrame);
      const index = Math.floor(exact);
      if (index !== previous) draw(index);
      previous = index;
      if (index === end) return pause();
      glide?.(exact - index, index, index + 1);
      request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pause();
  });
  return { toggle, pause };
}
