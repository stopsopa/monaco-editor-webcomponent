import { MonacoDiff } from "composite-monaco-diff/react";

type Sample = { language: string; original: string; modified: string };

const samples: Record<string, Sample> = {
  config: {
    language: "javascript",
    original: `const config = {
  name: "demo",
  version: "1.0.0",
};`,
    modified: `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`,
  },
  sum: {
    language: "typescript",
    original: `function sum(a: number, b: number): number {
  return a + b;
}

sum(1, 2);`,
    modified: `function sum(...numbers: number[]): number {
  return numbers.reduce((a, b) => a + b, 0);
}

sum(1, 2, 3);`,
  },
  json: {
    language: "json",
    original: `{
  "name": "demo",
  "private": true
}`,
    modified: `{
  "name": "demo",
  "private": false,
  "license": "MIT"
}`,
  },
};

// sample: "config" | "sum" | "json"
export default function Texts({ sample }: { sample: string }) {
  const { language, original, modified } = samples[sample];

  return (
    <div style={{ height: 300 }}>
      {/* No waiting needed: new props are applied to the existing editor, also before it is ready */}
      <MonacoDiff language={language} original={original} modified={modified} />
    </div>
  );
}
