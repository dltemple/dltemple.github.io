const years = document.querySelector(".years");
const fill = new IntersectionObserver(
  ([entry]) => {
    if (!entry.isIntersecting) return;
    fill.disconnect();
    years.querySelectorAll("a").forEach((year, row) => {
      const dots = Array.from({ length: year.dataset.runs }, (_, i) => {
        const dot = document.createElement("i");
        dot.style.animationDelay = row * 120 + i * 5 + "ms";
        return dot;
      });
      year.querySelector(".dots").append(...dots);
    });
  },
  { rootMargin: "0px 0px -15%" }
);
fill.observe(years);

const odometer = document.querySelector(".odometer");
const button = document.querySelector(".records button");
const verdict = document.querySelector(".verdict");
const reels = [...odometer.querySelectorAll(".reel:not(.tenths)")];
const tenths = odometer.querySelector(".tenths");
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
button.hidden = false;
button.onclick = async () => {
  button.disabled = true;
  verdict.textContent = "";
  tenths.style.setProperty("--step", 1);
  await wait(900);
  tenths.style.setProperty("--step", 2);
  for (const reel of reels) reel.style.setProperty("--step", 1);
  odometer.classList.add("thousand");
  await wait(1500);
  verdict.textContent = "Too late. 2025 is over.";
  await wait(900);
  for (const reel of [tenths, ...reels]) reel.style.setProperty("--step", 0);
  odometer.classList.remove("thousand");
  await wait(700);
  button.disabled = false;
};
