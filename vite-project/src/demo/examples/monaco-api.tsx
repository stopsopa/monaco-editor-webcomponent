import { useEffect, useRef, useState } from "react";

import { MonacoDiff } from "composite-monaco-diff/react";
import type { MonacoDiffElement } from "composite-monaco-diff/react";

const before = `const config = {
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

const after = `const config = {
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

export default function MonacoApi({ inline }: { inline: boolean }) {
  // the <composite-monaco-diff> element itself
  const ref = useRef<MonacoDiffElement>(null);

  const [position, setPosition] = useState("-");

  // Waits for Monaco and for the editor. From there on it is the API of Monaco itself:
  //   editor              the diff editor (monaco.editor.IStandaloneDiffEditor)
  //   original, modified  its two text models
  //   monaco              the namespace: monaco.editor, monaco.languages, monaco.KeyCode ...
  const whenReady = () => ref.current!.whenReady();

  // an option of the diff editor
  useEffect(() => {
    whenReady().then(({ editor }) => editor.updateOptions({ renderSideBySide: !inline }));
  }, [inline]);

  // an event of the editor of the right side
  useEffect(() => {
    let unmounted = false;
    let listener: { dispose: () => void } | undefined;

    whenReady().then(({ editor, modified }) => {
      if (unmounted) return;

      listener = editor.getModifiedEditor().onDidChangeCursorPosition((event) => {
        const { lineNumber, column } = event.position;

        setPosition(`line ${lineNumber} of ${modified.getLineCount()}, column ${column}`);
      });
    });

    return () => {
      unmounted = true;
      listener?.dispose();
    };
  }, []);

  // navigation
  const goToDiff = (target: "next" | "previous") => whenReady().then(({ editor }) => editor.goToDiff(target));

  return (
    <>
      <div style={{ height: 380 }}>
        <MonacoDiff ref={ref} language="javascript" original={before} modified={after} />
      </div>

      <p>
        <button type="button" id="previous" onClick={() => goToDiff("previous")}>
          &uarr; Previous difference
        </button>
        <button type="button" id="next" onClick={() => goToDiff("next")}>
          &darr; Next difference
        </button>
        <span>
          cursor on the right side: <strong id="position">{position}</strong>
        </span>
      </p>
    </>
  );
}
