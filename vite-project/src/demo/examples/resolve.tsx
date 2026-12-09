import { useRef, useState } from "react";

import { MonacoDiff } from "composite-monaco-diff/react";
import type { MonacoDiffElement } from "composite-monaco-diff/react";

const ours = `const config = {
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

const theirs = `const config = {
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

export default function Resolve() {
  // the <composite-monaco-diff> element itself: only for the three buttons below
  const ref = useRef<MonacoDiffElement>(null);

  // both sides change while the user works, so both are state
  const [left, setLeft] = useState(ours);
  const [right, setRight] = useState(theirs);

  const [differences, setDifferences] = useState(0);

  const resolved = left === right;

  // Optional: an arrow pressed from your own code. Each call does exactly what a click on one arrow does.
  async function keep(side: "left" | "right") {
    const el = ref.current;
    if (!el) return;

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
  }

  return (
    <>
      <div style={{ height: 380 }}>
        <MonacoDiff
          ref={ref}
          // "resolve" = both sides editable + an arrow per difference on each side. Nothing else is needed.
          resolve
          language="javascript"
          original={left}
          modified={right}
          // the user clicked an arrow or typed something, on either side
          onChange={({ original, modified }) => {
            setLeft(original);
            setRight(modified);
          }}
          // the editor finished comparing the new texts
          onChangesUpdate={({ changes }) => setDifferences(changes.length)}
        />
      </div>

      <p>
        <button type="button" id="keep-left" onClick={() => keep("left")}>
          Keep everything from the left
        </button>
        <button type="button" id="keep-right" onClick={() => keep("right")}>
          Keep everything from the right
        </button>
        <button
          type="button"
          id="start-over"
          className="secondary"
          onClick={() => {
            setLeft(ours);
            setRight(theirs);
          }}
        >
          Start over
        </button>
        <strong id="status">
          {resolved ? "Resolved - both sides are the same" : `${differences} differences left`}
        </strong>
      </p>

      <pre id="outcome">{resolved ? right : ""}</pre>
    </>
  );
}
