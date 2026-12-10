import { MonacoDiff } from "composite-monaco-diff/react";

// Props are strings: any text, also the closing tag of a script. Nothing to escape, nothing is decoded.
const original = `<p>one</p>
<script>console.log(1);</script>`;

const modified = `<p>two</p>
<script>console.log(2);</script>`;

export default function ScriptTag() {
  return (
    <>
      <div style={{ height: 160 }}>
        <MonacoDiff language="html" original={original} modified={modified} />
      </div>

      <pre id="output">{modified}</pre>
    </>
  );
}
