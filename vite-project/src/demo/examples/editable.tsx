import { useState } from "react";

import { MonacoDiff } from "composite-monaco-diff/react";

const original = `const config = {
  name: "demo",
  version: "1.0.0",
};`;

const initial = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`;

export default function Editable({ editable }: { editable: boolean }) {
  // controlled, like a textarea: the text of the right side is state
  const [modified, setModified] = useState(initial);

  const [events, setEvents] = useState(0);

  return (
    <>
      <div style={{ height: 300 }}>
        <MonacoDiff
          // the prop can be switched at any time: off = read-only viewer, on = the right side can be typed in
          editable={editable}
          language="javascript"
          original={original}
          modified={modified}
          // Called for every edit made by the user. Not called when the props change.
          onChange={({ modified }) => {
            setModified(modified); // and "original": both texts
            setEvents((count) => count + 1);
          }}
        />
      </div>

      <p>
        change events: <strong id="count">{events}</strong>
      </p>
      <pre id="output">{modified}</pre>
    </>
  );
}
