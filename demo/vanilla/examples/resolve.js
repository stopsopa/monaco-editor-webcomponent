const el = document.getElementById("diff");
const status = document.getElementById("status");
const outcome = document.getElementById("outcome");

// the texts the page started with, for "Start over"
const initial = { original: el.original, modified: el.modified };

function render() {
  const resolved = el.original === el.modified;
  const left = el.getChanges().length; // differences still highlighted

  status.textContent = resolved ? "Resolved - both sides are the same" : `${left} differences left`;
  outcome.textContent = resolved ? el.modified : "";
}

// the user clicked an arrow or typed something, on either side
el.addEventListener("change", render);

// the editor finished comparing the new texts (the list of differences is up to date)
el.addEventListener("changesupdate", render);

// Optional: an arrow pressed from your own code. Each call does exactly what a click on one arrow does.
async function keep(side) {
  for (;;) {
    // differences of the texts as they are now: a new list (new ids) after every edit
    const changes = await el.whenChangesReady();

    if (changes.length === 0) break; // both sides are the same

    if (side === "left") {
      el.takeOriginal(changes[0].id); // the "->" arrow: the block on the right is replaced with the left one
    } else {
      el.takeModified(changes[0].id); // the "<-" arrow: the block on the left is replaced with the right one
    }
  }

  render();
}

document.getElementById("keep-left").addEventListener("click", () => keep("left"));
document.getElementById("keep-right").addEventListener("click", () => keep("right"));

document.getElementById("start-over").addEventListener("click", async () => {
  // set from code: no "change" event, so render by hand once the new texts are compared
  el.original = initial.original;
  el.modified = initial.modified;

  await el.whenChangesReady();

  render();
});

// first render, once the first comparison is done
await el.whenChangesReady();

render();
