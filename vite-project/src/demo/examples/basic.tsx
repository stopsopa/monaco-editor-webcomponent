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

export default function Basic() {
  return (
    // the parent decides the size
    <div style={{ height: 300 }}>
      <MonacoDiff language="javascript" original={original} modified={modified} />
    </div>
  );
}
