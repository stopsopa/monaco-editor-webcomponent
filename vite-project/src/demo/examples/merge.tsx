import { useRef, useState } from "react";

import { MonacoDiff } from "composite-monaco-diff/react";
import type { MonacoDiffChange, MonacoDiffElement } from "composite-monaco-diff/react";

const original = `const config = {
  name: "demo",
  version: "1.0.0",
  port: 8080,
};

function start(server) {
  console.log("starting");
  server.listen(config.port);
}

function stop(server) {
  server.close();
  console.log("stopped");
}

export { start, stop };`;

const modified = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};

function start(server) {
  console.log("starting");
  server.listen(config.port);
  console.log("listening on " + config.port);
}

function stop(server) {
  server.close();
}

export { start, stop };`;

function describe(change: MonacoDiffChange) {
  const { kind, originalStartLineNumber: from, originalEndLineNumber: to } = change;

  if (kind === "insert") return `insert after original line ${from}`;

  return `${kind} original ${from === to ? `line ${from}` : `lines ${from}-${to}`}`;
}

export default function Merge() {
  // the <composite-monaco-diff> element itself: the methods of the merge are on it
  const ref = useRef<MonacoDiffElement>(null);

  const [changes, setChanges] = useState<MonacoDiffChange[]>([]);

  const [result, setResult] = useState(original);

  const count = (status: MonacoDiffChange["status"]) => changes.filter((change) => change.status === status).length;

  return (
    <>
      <div style={{ height: 380 }}>
        <MonacoDiff
          ref={ref}
          language="javascript"
          original={original}
          modified={modified}
          // the list of changes is different: new texts were compared, or a change was accepted / rejected
          onChangesUpdate={({ changes }) => setChanges(changes)}
          // the merged text is different
          onResultChange={({ result }) => setResult(result)}
        />
      </div>

      <p>
        {/* result = modified */}
        <button type="button" id="accept-all" onClick={() => ref.current?.acceptAllChanges()}>
          Accept all
        </button>
        {/* result = original */}
        <button type="button" id="reject-all" onClick={() => ref.current?.rejectAllChanges()}>
          Reject all
        </button>
        {/* everything pending again */}
        <button type="button" id="reset" className="secondary" onClick={() => ref.current?.resetChanges()}>
          Reset
        </button>
        <strong id="summary">
          {changes.length} changes: {count("accepted")} accepted, {count("rejected")} rejected, {count("edited")}{" "}
          edited, {count("pending")} pending
        </strong>
      </p>

      <ol id="changes">
        {changes.map((change) => (
          <li key={change.id}>
            {describe(change)} - {change.status} {/* take this change from the modified side */}
            <button
              type="button"
              className="secondary"
              disabled={change.status === "accepted"}
              onClick={() => ref.current?.acceptChange(change.id)}
            >
              Accept
            </button>
            {/* keep the original here */}
            <button
              type="button"
              className="secondary"
              disabled={change.status === "rejected"}
              onClick={() => ref.current?.rejectChange(change.id)}
            >
              Reject
            </button>
            {/* your own text in place of the change: here the modified lines with a note added */}
            <button
              type="button"
              className="secondary"
              onClick={() => ref.current?.editChange(change.id, [...change.modifiedLines, "// reviewed"])}
            >
              Accept + annotate
            </button>
          </li>
        ))}
      </ol>

      <pre id="result">{result}</pre>
    </>
  );
}
