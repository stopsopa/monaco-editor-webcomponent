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

// language: "javascript" | "typescript" | "json" ...    theme: "vs" | "vs-dark" | "hc-black" | "hc-light"
export default function Options({ language, theme }: { language: string; theme: string }) {
  return (
    <div style={{ height: 300 }}>
      <MonacoDiff
        // props can change at any time
        language={language}
        // one theme per page: Monaco changes every editor on the page
        theme={theme}
        original={original}
        modified={modified}
      />
    </div>
  );
}
