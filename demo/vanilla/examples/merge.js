const el = document.getElementById("diff");
const list = document.getElementById("changes");
const summary = document.getElementById("summary");
const result = document.getElementById("result");

function describe(change) {
  const { kind, originalStartLineNumber: from, originalEndLineNumber: to } = change;

  if (kind === "insert") return `insert after original line ${from}`;

  return `${kind} original ${from === to ? `line ${from}` : `lines ${from}-${to}`}`;
}

function renderChanges(changes) {
  list.replaceChildren(
    ...changes.map((change) => {
      const item = document.createElement("li");

      const button = (label, onClick, disabled = false) => {
        const element = document.createElement("button");
        element.type = "button";
        element.className = "secondary";
        element.textContent = label;
        element.disabled = disabled;
        element.addEventListener("click", onClick);
        return element;
      };

      item.append(
        `${describe(change)} - ${change.status} `,

        // take this change from the modified side
        button("Accept", () => el.acceptChange(change.id), change.status === "accepted"),

        // keep the original here
        button("Reject", () => el.rejectChange(change.id), change.status === "rejected"),

        // your own text in place of the change: here the modified lines with a note added
        button("Accept + annotate", () => el.editChange(change.id, [...change.modifiedLines, "// reviewed"])),
      );

      return item;
    }),
  );

  const count = (status) => changes.filter((change) => change.status === status).length;

  summary.textContent = `${changes.length} changes: ${count("accepted")} accepted, ${count("rejected")} rejected, ${count("edited")} edited, ${count("pending")} pending`;
}

// the list of changes is different: new texts were compared, or a change was accepted / rejected
el.addEventListener("changesupdate", (event) => renderChanges(event.detail.changes));

// the merged text is different
el.addEventListener("resultchange", (event) => {
  result.textContent = event.detail.result;
});

document.getElementById("accept-all").addEventListener("click", () => el.acceptAllChanges()); // result = modified
document.getElementById("reject-all").addEventListener("click", () => el.rejectAllChanges()); // result = original
document.getElementById("reset").addEventListener("click", () => el.resetChanges()); // everything pending again

// the events tell only about what happens from now on: render the current state once
renderChanges(el.getChanges());
result.textContent = el.result;
