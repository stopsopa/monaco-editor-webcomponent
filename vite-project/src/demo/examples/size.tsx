import { MonacoDiff } from "composite-monaco-diff/react";

const original = `const config = {
  name: "demo",
  version: "1.0.0",
};

export default config;`;

const modified = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};

export default config;`;

// width: percent, height: pixels
export default function Size({ width, height }: { width: number; height: number }) {
  return (
    // the editor fills this element and follows it: only the parent is resized
    <div style={{ width: `${width}%`, height }}>
      <MonacoDiff language="javascript" original={original} modified={modified} />
    </div>
  );
}
