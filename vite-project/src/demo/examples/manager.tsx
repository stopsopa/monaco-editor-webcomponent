import { useEffect, useRef } from "react";

import { MonacoDiffManager } from "composite-monaco-diff/MonacoDiffManager";

const original = `const config = {
  name: "demo",
  version: "1.0.0",
};`;

const modified = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`;

export default function Manager({ language }: { language: string }) {
  const container = useRef<HTMLDivElement>(null);

  const manager = useRef<MonacoDiffManager | null>(null);

  // mounted once, destroyed when the container goes away
  useEffect(() => {
    manager.current = new MonacoDiffManager(container.current!, { original, modified });

    return () => {
      manager.current?.destroy();
      manager.current = null;
    };
  }, []);

  // methods in place of props. They can be called before the editor is ready
  useEffect(() => {
    manager.current?.setLanguage(language);
  }, [language]);

  // a plain element which has a height: the editor is mounted inside it
  return <div ref={container} id="container" style={{ height: 300 }} />;
}
