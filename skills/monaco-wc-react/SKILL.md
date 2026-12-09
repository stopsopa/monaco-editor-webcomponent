---
name: monaco-wc-react
description: Show a side-by-side diff of two texts, or let the user resolve the differences between them (arrows on both sides + typing), in React with the <MonacoDiff> component (npm package composite-monaco-diff, import from composite-monaco-diff/react, Monaco diff editor loaded from a CDN). Use when a React app needs a diff / compare / merge-resolution view, or when existing <MonacoDiff> usages must be changed. For plain HTML / JavaScript use the monaco-wc-vanilla skill.
license: GPL-2.0-only
metadata:
  author: stopsopa
  version: "1.0.0"
  website: https://github.com/stopsopa/monaco-editor-webcomponent
  created: "2026-12-09 02:21:16"
---

# `<MonacoDiff>` - React

Monaco **diff** editor as a React component: original text on the left, modified on the right. Two jobs:

- **diff tool** - show the differences ([example](#3-example-diff-tool)),
- **resolve mode** - the user makes both sides the same with arrows and typing ([example](#4-example-resolve-mode)).

Live demos and the full API table: https://stopsopa.github.io/monaco-editor-webcomponent/

## 1. Load

```bash
npm install composite-monaco-diff
```

```jsx
import { MonacoDiff } from "composite-monaco-diff/react";
```

Nothing else: never add a script or an import for Monaco itself - the component downloads it at runtime.
`react` >= 18 is a peer dependency. ESM only, browser only (in Next.js render it in a client component).

The component fills its parent (`width: 100%; height: 100%`), so **the parent needs a height**; without one the editor
is 200px tall.

## 2. Parameters

Every prop is optional.

| Prop                       | Type                               | Default      | Function                                                                                                                                                                           |
| -------------------------- | ---------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `original`                 | `string`                           | `""`         | Left text.                                                                                                                                                                         |
| `modified`                 | `string`                           | `""`         | Right text.                                                                                                                                                                        |
| `language`                 | `string`                           | `javascript` | Syntax highlighting of both sides. Monaco id: `typescript`, `json`, `html`, `css`, `python`, `shell`, `yaml`, `markdown`, `plaintext`... (not `js`, `ts`, `sh`).                   |
| `originalLanguage`         | `string`                           | none         | Language of the left side only. Wins over `language`.                                                                                                                              |
| `modifiedLanguage`         | `string`                           | none         | Language of the right side only. Wins over `language`.                                                                                                                             |
| `theme`                    | `string`                           | `vs`         | `vs`, `vs-dark`, `hc-black`, `hc-light`. **One per page**: it changes every Monaco editor on the page. Do not set it unless asked.                                                 |
| `editable`                 | `boolean`                          | `false`      | `false` = read-only viewer. `true` = the right side can be typed in, `onChange` fires.                                                                                             |
| `resolve`                  | `boolean`                          | `false`      | Resolve mode: **both** sides can be typed in and every difference gets an arrow on each side that copies that block to the other side. `onChange` fires. `editable` is not needed. |
| `onChange`                 | `({ original, modified }) => void` | none         | The user typed or clicked an arrow (needs `editable` or `resolve`). Not called when the props change.                                                                              |
| `onChangesUpdate`          | `({ changes }) => void`            | none         | The editor finished comparing the current texts. `changes.length` = number of differences.                                                                                         |
| `className`, `style`, `id` |                                    | none         | Passed to the element.                                                                                                                                                             |
| `ref`                      | `Ref<MonacoDiffElement>`           | none         | The underlying element, see below.                                                                                                                                                 |

Through the ref (`import type { MonacoDiffElement } from "composite-monaco-diff/react"`):

| Method                           | Returns                                           | Function                                                                                    |
| -------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `ref.current.getChanges()`       | `Change[]`                                        | The differences, top to bottom. Empty until compared.                                       |
| `ref.current.whenChangesReady()` | `Promise<Change[]>`                               | Waits until the current texts are compared.                                                 |
| `ref.current.takeOriginal(id)`   | `boolean`                                         | Same as the `->` arrow: the block on the right is replaced with the block from the left.    |
| `ref.current.takeModified(id)`   | `boolean`                                         | Same as the `<-` arrow: the block on the left is replaced with the block from the right.    |
| `ref.current.whenReady()`        | `Promise<{ monaco, editor, original, modified }>` | Full Monaco API (`editor` is the diff editor, `original` / `modified` are the text models). |

`Change` = `{ id, index, kind: "insert" | "delete" | "replace", originalLines, modifiedLines, ... }`
(type `MonacoDiffChange`). The list is a new one (new ids) after every edit of a text.

Also available, not covered here: building a third text by accepting / rejecting single changes without touching the
two sides (`ref.current.acceptChange(id)`, `rejectChange(id)`, `editChange(id, text)`, props `onResultChange`,
`onChangeResolve`) - see the API table.

## 3. Example: diff tool

```jsx
import { useState } from "react";
import { MonacoDiff } from "composite-monaco-diff/react";

const before = `const config = {
  name: "demo",
  version: "1.0.0",
};`;

const after = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`;

export default function DiffTool() {
  const [texts, setTexts] = useState({ language: "javascript", original: before, modified: after });

  return (
    <>
      {/* the parent decides the size */}
      <div style={{ height: 400 }}>
        <MonacoDiff language={texts.language} original={texts.original} modified={texts.modified} />
      </div>

      <button onClick={() => setTexts({ language: "json", original: '{\n  "a": 1\n}', modified: '{\n  "a": 2\n}' })}>
        Compare other texts
      </button>
    </>
  );
}
```

New props are applied to the existing editor; there is nothing to wait for.

## 4. Example: resolve mode

The arrows and the typing need **no code** - the `resolve` prop is the whole feature:
`->` in the margin of the left side copies that block to the right, `<-` in the margin of the right side copies that
block to the left, Ctrl/Cmd+Z undoes. The component below only watches. Resolved = both texts are the same.

```jsx
import { useState } from "react";
import { MonacoDiff } from "composite-monaco-diff/react";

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
  // both sides change while the user works, so both are state
  const [left, setLeft] = useState(ours);
  const [right, setRight] = useState(theirs);
  const [differences, setDifferences] = useState(0);

  const resolved = left === right;

  return (
    <>
      <div style={{ height: 400 }}>
        <MonacoDiff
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

      <p>{resolved ? "Resolved - both sides are the same" : `${differences} differences left`}</p>
      {resolved && <pre>{right}</pre>}
    </>
  );
}
```

Optional - an arrow from your own code (for example a "keep everything from the left" button):

```tsx
import { useRef } from "react";
import { MonacoDiff, type MonacoDiffElement } from "composite-monaco-diff/react";

const ref = useRef<MonacoDiffElement>(null);

async function keepLeft() {
  const el = ref.current;
  if (!el) return;

  for (;;) {
    const changes = await el.whenChangesReady(); // differences of the texts as they are now
    if (changes.length === 0) break; // both sides are the same

    el.takeOriginal(changes[0].id); // el.takeModified(...) to keep the right side instead
  }
}

<MonacoDiff ref={ref} resolve original={left} modified={right} onChange={...} />;
<button onClick={keepLeft}>Keep everything from the left</button>;
```

## Checklist

- Import from `composite-monaco-diff/react`, nothing for Monaco.
- The parent of `<MonacoDiff>` has a height.
- Texts go through the `original` / `modified` props (strings).
- Diff tool: no `resolve`. Resolve mode: `resolve`, no `editable`, both texts in state and written back in `onChange`.
- Read the changes again after every edit - ids of an older list do nothing.
- `<ace-editor>` / Ace on the same page: use Ace's `src-min-noconflict` build, otherwise Monaco does not load.
