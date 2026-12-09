const el = document.getElementById("diff");
const editable = document.getElementById("editable");
const count = document.getElementById("count");
const output = document.getElementById("output");

// the attribute can be switched at any time: off = read-only viewer, on = the right side can be typed in
function apply() {
  el.toggleAttribute("editable", editable.checked);
}

editable.addEventListener("change", apply);

apply();

let events = 0;

// Fired for every edit made by the user. Not fired when a text is set from code (el.modified = "...").
el.addEventListener("change", (event) => {
  const { modified } = event.detail; // and "original": both texts

  events += 1;

  count.textContent = String(events);
  output.textContent = modified;
});

// the text can be read at any time too
output.textContent = el.modified;
