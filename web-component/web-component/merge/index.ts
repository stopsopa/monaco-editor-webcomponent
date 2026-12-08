/**
 * Demo: selective merge with <composite-monaco-diff> - accept / reject individual changes of the diff.
 * Open web-component/web-component/merge/index.html through the dev server (`npm start`).
 *
 * The page builds its own UI (a list of changes with Accept / Reject buttons and the merged text in an
 * <ace-editor>) on top of the element's merge API:
 *
 *   el.getChanges(), el.result, el.acceptChange(id), el.rejectChange(id), el.editChange(id, text),
 *   el.acceptAllChanges(), el.rejectAllChanges(), el.resetChanges()
 *   events: changesupdate, resultchange, changeresolve
 *
 * Resizer sizes are kept in the URL - see ../../urlchange/demoWiring.ts.
 */
import { wireResizerUrlSync } from "../../urlchange/demoWiring.js";

import { MonacoDiffElement } from "../../composite-monaco-diff.js";

import type { MonacoDiffChange } from "../../MonacoDiffManager.js";

import { CenterAndHeightResizer } from "../../CenterAndHeightResizer.js";

const th = (msg: string) => new Error(`web-component/web-component/merge/index.ts error: ${msg}`);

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
const list = find<HTMLOListElement>("#changes");
const summary = find<HTMLElement>('[data-testid="summary"]');
// <ace-editor>: assigning .value is safe at any time, also before Ace is loaded
const resultEl = find<HTMLElement & { value: string }>("#result");

/** Which change has its "Edit" box open (only one at a time). */
let editingId: string | null = null;

/** What the change contributes to the result right now - the text the "Edit" box starts with. */
function currentLines(change: MonacoDiffChange): readonly string[] {
  if (change.status === "edited" && change.editedLines) return change.editedLines;
  return change.status === "accepted" ? change.modifiedLines : change.originalLines;
}

function describe(change: MonacoDiffChange): string {
  const lines = (start: number, end: number) => (start === end ? `line ${start}` : `lines ${start}-${end}`);

  if (change.kind === "insert") {
    return `insert after original line ${change.originalStartLineNumber}`;
  }

  const original = lines(change.originalStartLineNumber, change.originalEndLineNumber);

  return change.kind === "delete" ? `delete original ${original}` : `replace original ${original}`;
}

function button(label: string, action: string, change: MonacoDiffChange, disabled: boolean): HTMLButtonElement {
  const element = document.createElement("button");
  element.type = "button";
  element.textContent = label;
  element.disabled = disabled;
  element.dataset["action"] = action;
  element.dataset["id"] = change.id;
  element.dataset["testid"] = `${action}-${change.index}`;
  return element;
}

function renderChange(change: MonacoDiffChange): HTMLLIElement {
  const item = document.createElement("li");
  item.dataset["status"] = change.status;
  item.dataset["testid"] = `change-${change.index}`;

  const title = document.createElement("span");
  title.className = "title";
  title.title = "Show in the editor";
  title.dataset["reveal"] = String(Math.max(1, change.modifiedStartLineNumber));
  title.append(`#${change.index + 1} ${describe(change)} - `);

  const status = document.createElement("span");
  status.className = "status";
  status.dataset["testid"] = `status-${change.index}`;
  status.textContent = change.status;
  title.append(status);

  const actions = document.createElement("span");
  actions.className = "actions";
  actions.append(
    button("Accept", "accept", change, change.status === "accepted"),
    button("Reject", "reject", change, change.status === "rejected"),
    button("Edit", "edit", change, editingId === change.id),
  );

  const preview = document.createElement("pre");
  for (const [className, sign, lines] of [
    ["del", "-", change.originalLines],
    ["ins", "+", change.modifiedLines],
    ["own", "=", change.editedLines ?? []],
  ] as const) {
    for (const line of lines) {
      const row = document.createElement("span");
      row.className = className;
      row.textContent = `${sign} ${line}`;
      preview.append(row);
    }
  }

  item.append(title, actions, preview);

  if (editingId === change.id) {
    const editor = document.createElement("div");
    editor.className = "editor";

    const textarea = document.createElement("textarea");
    textarea.value = currentLines(change).join("\n");
    textarea.rows = Math.max(3, currentLines(change).length + 1);
    textarea.dataset["testid"] = `edit-text-${change.index}`;
    textarea.setAttribute("aria-label", `Text for change ${change.index + 1}`);

    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = "This text goes into the result in place of the change. Empty = nothing.";

    editor.append(textarea, button("Save", "save", change, false), button("Cancel", "cancel", change, false), hint);
    item.append(editor);
  }

  return item;
}

function renderChanges(changes: MonacoDiffChange[]): void {
  if (changes.length === 0) {
    const empty = document.createElement("li");
    empty.className = "empty";
    empty.textContent = "No changes (the texts are the same, or the diff is still being computed).";
    list.replaceChildren(empty);
  } else {
    list.replaceChildren(...changes.map(renderChange));
  }

  const count = (status: MonacoDiffChange["status"]) => changes.filter((change) => change.status === status).length;

  const edited = count("edited");

  summary.textContent =
    `${changes.length} changes: ${count("accepted")} accepted, ${count("rejected")} rejected, ${count("pending")} pending` +
    (edited > 0 ? `, ${edited} edited` : "");
}

function renderResult(result: string): void {
  resultEl.value = result;
}

// The three places where the UI learns about the state: two events and the current state at start
// (the events only tell about what happens after the listener was added).
diffEl.addEventListener("changesupdate", (event) => {
  // an open "Edit" box does not survive a decision or a new comparison
  editingId = null;
  renderChanges((event as CustomEvent<{ changes: MonacoDiffChange[] }>).detail.changes);
});

diffEl.addEventListener("resultchange", (event) => {
  renderResult((event as CustomEvent<{ result: string }>).detail.result);
});

diffEl.addEventListener("changeresolve", (event) => {
  console.log("changeresolve", (event as CustomEvent).detail);
});

renderChanges(diffEl.getChanges());
renderResult(diffEl.result);

list.addEventListener("click", async (event) => {
  const target = event.target as HTMLElement;

  const actionButton = target.closest<HTMLButtonElement>("button[data-action]");
  if (actionButton) {
    const id = actionButton.dataset["id"]!;
    const action = actionButton.dataset["action"];

    if (action === "accept") {
      diffEl.acceptChange(id);
    } else if (action === "reject") {
      diffEl.rejectChange(id);
    } else if (action === "edit" || action === "cancel") {
      editingId = action === "edit" ? id : null;
      renderChanges(diffEl.getChanges());
      list.querySelector("textarea")?.focus();
    } else if (action === "save") {
      const text = actionButton.closest("li")!.querySelector("textarea")!.value;
      editingId = null;
      // same text as before = no event, so the box is closed by hand
      diffEl.editChange(id, text);
      renderChanges(diffEl.getChanges());
    }
    return;
  }

  const reveal = target.closest<HTMLElement>("[data-reveal]");
  if (reveal) {
    // everything else of Monaco is available too
    const { editor } = await diffEl.whenReady();
    editor.getModifiedEditor().revealLineInCenter(Number(reveal.dataset["reveal"]));
  }
});

find<HTMLButtonElement>('[data-testid="accept-all"]').addEventListener("click", () => diffEl.acceptAllChanges());
find<HTMLButtonElement>('[data-testid="reject-all"]').addEventListener("click", () => diffEl.rejectAllChanges());
find<HTMLButtonElement>('[data-testid="reset"]').addEventListener("click", () => diffEl.resetChanges());

find<HTMLButtonElement>('[data-testid="other-sample"]').addEventListener("click", () => {
  // New texts start a new comparison: the changes get new ids and all of them are pending again.
  diffEl.original = ["function sum(a, b) {", "  return a + b;", "}", "", "sum(1, 2);"].join("\n");
  diffEl.modified = ["function sum(...numbers) {", "  return numbers.reduce((a, b) => a + b, 0);", "}", "", "sum(1, 2, 3);", ""].join("\n");
});

document.querySelectorAll<HTMLElement>(CenterAndHeightResizer.tagName).forEach((resizer, index) => {
  wireResizerUrlSync(resizer, index);
});
