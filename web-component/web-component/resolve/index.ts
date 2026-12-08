/**
 * Demo: resolve mode of <composite-monaco-diff> - the `resolve` attribute makes both sides editable and
 * gives every difference an arrow on each side that copies the block to the other side.
 * Open web-component/web-component/resolve/index.html through the dev server (`npm start`).
 *
 * The page only watches: `change` (texts) and `changesupdate` (how many differences are left).
 *
 * Resizer sizes are kept in the URL - see ../../urlchange/demoWiring.ts.
 */
import { wireResizerUrlSync } from "../../urlchange/demoWiring.js";

import { MonacoDiffElement } from "../../composite-monaco-diff.js";

import { CenterAndHeightResizer } from "../../CenterAndHeightResizer.js";

const th = (msg: string) => new Error(`web-component/web-component/resolve/index.ts error: ${msg}`);

function find<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw th(`Missing element >${selector}<`);
  }
  return element;
}

await customElements.whenDefined(MonacoDiffElement.tagName);

await customElements.whenDefined(CenterAndHeightResizer.tagName);

const diffEl = find<MonacoDiffElement>("#diff");
const status = find<HTMLElement>("#status");
// <ace-editor>: assigning .value is safe at any time, also before Ace is loaded
const outcome = find<HTMLElement & { value: string }>("#outcome");

// the texts the page started with, for "Start over"
const initial = { original: diffEl.original, modified: diffEl.modified };

function render(): void {
  const resolved = diffEl.original === diffEl.modified;
  const left = diffEl.getChanges().length;

  status.dataset["resolved"] = String(resolved);
  status.textContent = resolved
    ? "Resolved - both sides are the same"
    : `${left} ${left === 1 ? "difference" : "differences"} left`;

  outcome.value = diffEl.modified;
}

// an arrow was clicked or something was typed, on either side
diffEl.addEventListener("change", render);
// the diff of the new texts arrived
diffEl.addEventListener("changesupdate", render);

await diffEl.whenChangesReady();
render();

find<HTMLButtonElement>('[data-testid="start-over"]').addEventListener("click", async () => {
  // set from code: no `change` event, so render by hand once the new diff is there
  diffEl.original = initial.original;
  diffEl.modified = initial.modified;
  await diffEl.whenChangesReady();
  render();
});

document.querySelectorAll<HTMLElement>(CenterAndHeightResizer.tagName).forEach((resizer, index) => {
  wireResizerUrlSync(resizer, index);
});
