const photos = [...document.querySelectorAll(".print")];
const caption = document.querySelector("figcaption span");
const controls = document.querySelector("figcaption div");
let current = 0;

function move(step) {
  photos[current].hidden = true;
  current = (current + step + photos.length) % photos.length;
  photos[current].hidden = false;
  caption.textContent = photos[current].querySelector("img").dataset.caption;
}

controls.firstElementChild.onclick = () => move(-1);
controls.lastElementChild.onclick = () => move(1);
controls.hidden = photos.length < 2;
