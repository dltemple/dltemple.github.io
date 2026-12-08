(() => {
  const papers = document.querySelectorAll(".paper");
  const links = document.querySelectorAll(".paper-list a");

  function displayPaper() {
    const active = [...links].find((link) => link.hash === location.hash) || links[0];
    for (const link of links) {
      if (link === active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
    for (const paper of papers) paper.hidden = "#" + paper.id !== active.hash;
  }
  for (const link of links) {
    link.onclick = (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      if (link.hash !== location.hash) history.pushState(null, "", link.hash);
      displayPaper();
    };
  }
  addEventListener("hashchange", displayPaper);
  displayPaper();

  const captions = [
    "Both versions mark a glint in yellow.",
    "Both mark the central object in blue and a plume in orange.",
    "Both mark just the bright object near the center.",
    "The orange plume box disappears with tracking. The blue object box stays.",
    "Two blue boxes disappear, one near the center and one in the upper right. The orange plume box stays.",
    "The blue box in the upper left disappears. The central object stays marked.",
  ];
  const frames = document.querySelector("#frames");
  const steps = [...frames.querySelectorAll("button")];
  function showFrame(index) {
    document.querySelector(".tracking-pair").style.setProperty("--frame", (100 * index) / (steps.length - 1) + "%");
    steps.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    document.querySelector("#frame-note").textContent = "Frame " + (index + 1) + ". " + captions[index];
  }
  steps.forEach((button, i) => (button.onclick = () => showFrame(i)));
  showFrame(4);
  frames.hidden = false;

  const traces = [
    ["A long diagonal with a small gap and a loop near the top.", "A narrow diagonal loop, open near the top."],
    ["A curve with a sharp turn on the right.", "Two close diagonal strokes meeting at the top."],
    ["Two short strokes in an open V.", "Two close diagonal strokes meeting at the bottom."],
    ["A long diagonal with a shorter stroke alongside it.", "Two diagonal strokes diverging toward the bottom."],
  ];
  const choices = [...document.querySelectorAll(".trace-pair button")];
  const answer = document.querySelector("#trace-answer");
  const next = document.querySelector("#next-traces");
  const misses = [1, 0, 0, 1];
  let pair = 0;
  function showPair() {
    choices.forEach((button, i) => {
      const row = Number(misses[pair] === i);
      const picture = button.querySelector("span");
      picture.style.backgroundPosition = (100 * pair) / (traces.length - 1) + "% " + row * 100 + "%";
      picture.setAttribute("aria-label", traces[pair][row]);
      button.classList.remove("miss");
      button.onclick = () => {
        const missed = choices[misses[pair]];
        missed.classList.add("miss");
        answer.textContent = (button === missed ? "Yes. " : "") + "The network missed " + missed.textContent.trim() + " and got the other one right.";
      };
    });
    answer.textContent = "Pick A or B to see how the network did.";
    document.querySelector("#pair-number").textContent = "Pair " + (pair + 1) + " of " + traces.length;
    next.textContent = pair === traces.length - 1 ? "First pair ↺" : "Next pair →";
  }
  next.onclick = () => {
    pair = (pair + 1) % traces.length;
    showPair();
    choices[0].focus({ preventScroll: true });
  };
  showPair();
  document.querySelector(".trace-game").hidden = false;

  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  function preview(figure, title, length, render) {
    const view = figure.closest(".paper-view");
    const toolbar = document.createElement("div");
    toolbar.className = "preview-controls";
    const button = document.createElement("button");
    button.type = "button";
    toolbar.append(title, button);
    view.prepend(toolbar);

    const note = view.querySelector("[aria-live]");
    let playing = !reducedMotion.matches;
    let visible = false;
    let elapsed = 0;
    let previousTime = null;
    let request;

    function tick(now) {
      if (previousTime !== null) elapsed += now - previousTime;
      previousTime = now;
      render(Math.min(1, elapsed / length));
      if (elapsed >= length) {
        playing = false;
        sync();
      } else request = requestAnimationFrame(tick);
    }

    function sync() {
      cancelAnimationFrame(request);
      previousTime = null;
      const running = playing && visible && !document.hidden;
      if (running) request = requestAnimationFrame(tick);
      if (note) note.setAttribute("aria-live", running ? "off" : "polite");
      button.textContent = playing ? "Pause" : elapsed >= length ? "Replay" : "Play";
      button.setAttribute("aria-label", button.textContent + " " + title + " preview");
    }

    function stop() {
      playing = false;
      elapsed = 0;
      figure.style.removeProperty("--reveal");
      sync();
    }
    button.onclick = () => {
      if (elapsed >= length) elapsed = 0;
      playing = !playing;
      sync();
    };
    for (const action of ["pointerdown", "focusin", "input", "click"]) {
      view.addEventListener(
        action,
        (event) => {
          if (event.target !== button && (playing || elapsed)) stop();
        },
        true
      );
    }
    new IntersectionObserver(
      ([entry]) => {
        visible = entry.intersectionRatio >= 0.25;
        sync();
      },
      { threshold: 0.25 }
    ).observe(figure);
    document.addEventListener("visibilitychange", sync);
    reducedMotion.addEventListener("change", () => {
      if (reducedMotion.matches) stop();
    });
    sync();
  }

  preview(document.querySelector(".tracking-pair"), "Intelsat-29e", 18000, (progress) => {
    const index = Math.min(steps.length - 1, Math.floor(progress * steps.length));
    if (steps[index].getAttribute("aria-pressed") !== "true") showFrame(index);
  });

  const pairView = document.querySelector(".trace-pair");
  preview(pairView, "Trace reveal", 2200, (progress) => {
    pairView.style.setProperty("--reveal", progress * 100 + "%");
  });

  document.addEventListener("DOMContentLoaded", () => {
    const sample = document.querySelector("#gan-sample");
    if (!sample.oninput) return;
    const count = Number(sample.max);
    preview(document.querySelector(".gan-picker"), "Generated samples", count * 480, (progress) => {
      const step = Math.min(count, 1 + Math.floor(progress * count));
      if (step === sample.valueAsNumber) return;
      sample.value = step;
      sample.oninput();
    });
  });
})();
