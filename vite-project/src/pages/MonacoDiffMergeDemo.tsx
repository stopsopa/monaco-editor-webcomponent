/**
 * React demo of the selective merge: accept / reject individual changes of the diff and get the merged
 * text. The UI (list of changes, buttons, result) is this page's own - <MonacoDiff> only provides the API:
 *
 *   props:  onChangesUpdate, onResultChange, onChangeResolve
 *   ref:    acceptChange(id), rejectChange(id), editChange(id, text), acceptAllChanges(), rejectAllChanges(), resetChanges(),
 *           getChanges(), getResult() / result
 *
 * Vanilla version of the same page: web-component/web-component/merge/index.html
 *
 * <ace-editor> (loaded in vite-project/index.html) shows the merged text and the usage snippet.
 */
import { createElement, useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Link } from "react-router-dom";

import { MonacoDiff } from "../../../web-component/react";
import type { MonacoDiffChange, MonacoDiffElement } from "../../../web-component/react";

const DEFAULT_ORIGINAL = `const config = {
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

const DEFAULT_MODIFIED = `const config = {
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

const SNIPPET = `// npm install composite-monaco-diff
import { useRef, useState } from "react";
import { MonacoDiff } from "composite-monaco-diff/react";
import type { MonacoDiffChange, MonacoDiffElement } from "composite-monaco-diff/react";

export default function Merge({ original, modified }: { original: string; modified: string }) {
  const ref = useRef<MonacoDiffElement>(null); // the <composite-monaco-diff> element itself
  const [changes, setChanges] = useState<MonacoDiffChange[]>([]);
  const [result, setResult] = useState(original);

  return (
    <>
      <div style={{ height: 400 }}>
        <MonacoDiff
          ref={ref}
          language="javascript"
          original={original}
          modified={modified}
          onChangesUpdate={({ changes }) => setChanges(changes)}
          onResultChange={({ result }) => setResult(result)}
          onChangeResolve={({ id, status }) => console.log(id, status)}
        />
      </div>

      <button onClick={() => ref.current?.acceptAllChanges()}>Accept all</button>
      <button onClick={() => ref.current?.rejectAllChanges()}>Reject all</button>
      <button onClick={() => ref.current?.resetChanges()}>Reset</button>

      {changes.map((change) => (
        <div key={change.id}>
          #{change.index + 1} {change.kind} - {change.status}
          <button onClick={() => ref.current?.acceptChange(change.id)}>Accept</button>
          <button onClick={() => ref.current?.rejectChange(change.id)}>Reject</button>
          {/* own text in place of the change - here: the modified side with a note added */}
          <button onClick={() => ref.current?.editChange(change.id, [...change.modifiedLines, "// reviewed"])}>
            Accept + annotate
          </button>
        </div>
      ))}

      <pre>{result}</pre>
    </>
  );
}

// A new \`original\` or \`modified\` prop starts a new comparison: new changes with new ids, all pending.`;

/** Read-only <ace-editor>. Attributes and .value are set on the element, both are safe before Ace is loaded. */
function AceView({ value, lang, testId }: { value: string; lang: string; testId?: string }) {
  const ref = useRef<HTMLElement & { value: string }>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.setAttribute("readonly", "");
    el.setAttribute("lang", lang);
    el.value = value;
  }, [value, lang]);

  return createElement("ace-editor", { ref, "data-testid": testId });
}

const STATUS_COLOR: Record<MonacoDiffChange["status"], string> = {
  pending: "#dadce0",
  accepted: "#188038",
  rejected: "#d93025",
  edited: "#1a73e8",
};

/** What the change contributes to the result right now - the text the "Edit" box starts with. */
function currentLines(change: MonacoDiffChange): readonly string[] {
  if (change.status === "edited" && change.editedLines) return change.editedLines;
  return change.status === "accepted" ? change.modifiedLines : change.originalLines;
}

const textareaStyle: CSSProperties = { width: "100%", height: 120, fontFamily: "monospace", fontSize: 12 };

function describe(change: MonacoDiffChange): string {
  if (change.kind === "insert") return `insert after original line ${change.originalStartLineNumber}`;
  const lines =
    change.originalStartLineNumber === change.originalEndLineNumber
      ? `line ${change.originalStartLineNumber}`
      : `lines ${change.originalStartLineNumber}-${change.originalEndLineNumber}`;
  return `${change.kind} original ${lines}`;
}

export default function MonacoDiffMergeDemo() {
  const diffRef = useRef<MonacoDiffElement>(null);

  const [original, setOriginal] = useState(DEFAULT_ORIGINAL);
  const [modified, setModified] = useState(DEFAULT_MODIFIED);

  const [changes, setChanges] = useState<MonacoDiffChange[]>([]);
  const [result, setResult] = useState(DEFAULT_ORIGINAL);

  // the "Edit" box: which change is open and the text typed so far
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const count = (status: MonacoDiffChange["status"]) => changes.filter((change) => change.status === status).length;

  return (
    <div style={{ padding: "20px 40px 80px", maxWidth: 1200 }}>
      <p>
        <Link to="/" className="gcp-css">
          Home
        </Link>
        {" | "}
        <a
          className="gcp-css"
          href="https://github.com/stopsopa/monaco-editor-webcomponent/blob/main/vite-project/src/pages/MonacoDiffMergeDemo.tsx"
        >
          source
        </a>
      </p>

      <h2>Monaco Diff React Demo - selective merge</h2>

      <div style={{ height: 380, border: "1px solid #dadce0" }}>
        <MonacoDiff
          ref={diffRef}
          language="javascript"
          original={original}
          modified={modified}
          onChangesUpdate={({ changes }) => {
            setChanges(changes);
            // an open "Edit" box does not survive a decision or a new comparison
            setEditing(null);
          }}
          onResultChange={({ result }) => setResult(result)}
          onChangeResolve={(event) => console.log("onChangeResolve", event)}
        />
      </div>

      <p style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button data-testid="accept-all" onClick={() => diffRef.current?.acceptAllChanges()}>
          Accept all
        </button>
        <button data-testid="reject-all" onClick={() => diffRef.current?.rejectAllChanges()}>
          Reject all
        </button>
        <button data-testid="reset" onClick={() => diffRef.current?.resetChanges()}>
          Reset
        </button>
        <span data-testid="summary" style={{ marginLeft: "auto", fontSize: 14 }}>
          {changes.length} changes: {count("accepted")} accepted, {count("rejected")} rejected, {count("pending")}{" "}
          pending
          {count("edited") > 0 ? `, ${count("edited")} edited` : ""}
        </span>
      </p>

      {changes.map((change) => (
        <div
          key={change.id}
          data-testid={`change-${change.index}`}
          style={{
            border: "1px solid #dadce0",
            borderLeft: `5px solid ${STATUS_COLOR[change.status]}`,
            borderRadius: 4,
            padding: "8px 12px",
            marginBottom: 8,
          }}
        >
          <div style={{ display: "flex", gap: 6, alignItems: "center", fontSize: 14 }}>
            <span style={{ marginRight: "auto" }}>
              #{change.index + 1} {describe(change)} - <b data-testid={`status-${change.index}`}>{change.status}</b>
            </span>
            <button
              data-testid={`accept-${change.index}`}
              disabled={change.status === "accepted"}
              onClick={() => diffRef.current?.acceptChange(change.id)}
            >
              Accept
            </button>
            <button
              data-testid={`reject-${change.index}`}
              disabled={change.status === "rejected"}
              onClick={() => diffRef.current?.rejectChange(change.id)}
            >
              Reject
            </button>
            <button
              data-testid={`edit-${change.index}`}
              disabled={editing?.id === change.id}
              onClick={() => setEditing({ id: change.id, text: currentLines(change).join("\n") })}
            >
              Edit
            </button>
          </div>
          <pre style={{ margin: "4px 0 0", overflowX: "auto" }}>
            {change.originalLines.map((line, i) => (
              <span key={`o${i}`} style={{ display: "block", background: "#fce8e6" }}>
                - {line}
              </span>
            ))}
            {change.modifiedLines.map((line, i) => (
              <span key={`m${i}`} style={{ display: "block", background: "#e6f4ea" }}>
                + {line}
              </span>
            ))}
            {(change.editedLines ?? []).map((line, i) => (
              <span key={`e${i}`} style={{ display: "block", background: "#e8f0fe" }}>
                = {line}
              </span>
            ))}
          </pre>
          {editing?.id === change.id && (
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", marginTop: 6 }}>
              <textarea
                data-testid={`edit-text-${change.index}`}
                aria-label={`Text for change ${change.index + 1}`}
                style={{ ...textareaStyle, height: 80, flex: "1 0 100%", boxSizing: "border-box" }}
                value={editing.text}
                onChange={(event) => setEditing({ id: change.id, text: event.target.value })}
              />
              <button
                data-testid={`save-${change.index}`}
                onClick={() => {
                  diffRef.current?.editChange(change.id, editing.text);
                  setEditing(null);
                }}
              >
                Save
              </button>
              <button onClick={() => setEditing(null)}>Cancel</button>
              <span style={{ fontSize: 12 }}>
                This text goes into the result in place of the change. Empty = nothing.
              </span>
            </div>
          )}
        </div>
      ))}

      <h3>Result</h3>
      <AceView value={result} lang="javascript" testId="result" />

      <h3>Inputs - editing one of them starts a new comparison</h3>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        <label>
          original
          <textarea
            data-testid="original"
            style={textareaStyle}
            value={original}
            onChange={(event) => setOriginal(event.target.value)}
          />
        </label>
        <label>
          modified
          <textarea
            data-testid="modified"
            style={textareaStyle}
            value={modified}
            onChange={(event) => setModified(event.target.value)}
          />
        </label>
      </div>

      <h3>How to use it</h3>
      <AceView value={SNIPPET} lang="tsx" />
    </div>
  );
}
