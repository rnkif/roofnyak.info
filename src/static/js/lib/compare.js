export function createCompare(container, { before = "було", after = "стало" } = {}) {
  container.classList.add("compare");
  container.innerHTML = `<canvas class="before"></canvas><canvas class="after"></canvas><span class="tag" style="left:8px">${before}</span><span class="tag" style="right:8px">${after}</span><div class="line"></div><input type="range" min="0" max="100" value="50" aria-label="${before} і ${after}">`;
  const [first, second] = container.querySelectorAll("canvas");
  const line = container.querySelector(".line");
  const slider = container.querySelector("input");
  const move = () => {
    second.style.clipPath = `inset(0 0 0 ${slider.value}%)`;
    line.style.left = `${slider.value}%`;
  };
  slider.addEventListener("input", move);
  const paint = async (canvas, source) => {
    const image = source instanceof Blob ? await createImageBitmap(source) : source;
    canvas.width = image.naturalWidth ?? image.width;
    canvas.height = image.naturalHeight ?? image.height;
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  };
  move();
  return {
    async set(beforeSource, afterSource) {
      await paint(first, beforeSource);
      await paint(second, afterSource);
      second.style.width = "100%";
      second.style.height = "100%";
      move();
    },
    canvas: second,
  };
}
