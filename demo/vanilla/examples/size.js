const box = document.getElementById("box");
const width = document.getElementById("width");
const height = document.getElementById("height");

function resize() {
  // only the parent is resized, nothing is called on the editor
  box.style.width = `${width.value}%`;
  box.style.height = `${height.value}px`;
}

width.addEventListener("input", resize);
height.addEventListener("input", resize);

resize();
