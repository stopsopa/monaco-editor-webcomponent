---
name: monaco-editor-webcomponent
description: Show a side-by-side code diff (before/after of two texts, with syntax highlighting) using the <composite-monaco-diff> web component or its React wrapper <MonacoDiff> (npm package composite-monaco-diff, Monaco diff editor loaded from CDN, works without a build step). Also covers merging the two texts - accepting / rejecting / hand-editing individual changes into a result, or resolving differences inside the editor with arrows on both sides (resolve mode). Use when a page needs a diff / compare / merge view, or when existing <composite-monaco-diff> / <MonacoDiff> elements must be created, sized, read or updated (texts, language, theme, editable, resolve, changes, Monaco API).
license: GPL-2.0-only
metadata:
  author: stopsopa
  version: "1.0.0"
  website: https://github.com/stopsopa/monaco-editor-webcomponent
  created: "2026-12-01 03:47:57"
---

# `<composite-monaco-diff>` web component

A custom element that wraps the [Monaco](https://microsoft.github.io/monaco-editor/) **diff** editor: original text on the left, modified on the right. It downloads Monaco by itself (once per page, however many diffs are rendered), follows the size of its parent, and is a read-only viewer unless told otherwise. Beyond viewing it can merge the two texts: sections 6 and 7.

It is for comparing **two** texts. For a single highlighted code block or a plain code editor use something else (for example the `ace-editor-web-component` skill).

- API table and live examples: https://stopsopa.github.io/monaco-editor-webcomponent/docs/api.html
- Demos: https://stopsopa.github.io/monaco-editor-webcomponent/ , https://stopsopa.github.io/monaco-editor-webcomponent-sandbox/list.html
- Source: https://github.com/stopsopa/monaco-editor-webcomponent
- npm: `composite-monaco-diff` (ESM only, browser only)

## 1. Installation

Pick the one that matches the project. Never add a `<script>` or import for Monaco itself.

**Plain HTML (no build step)** - once per page:

```html
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>
```

**npm / bundler:**

```bash
npm install composite-monaco-diff
```

```js
import "composite-monaco-diff"; // registers <composite-monaco-diff>
```

**React:** same package, `import { MonacoDiff } from "composite-monaco-diff/react"` (section 5).

Monaco `0.55.1` is fetched at runtime from jsDelivr, with unpkg and cdnjs as fallbacks. Leave that alone unless the user asks to self-host (section 9).

## 2. Basic usage

```html
<div style="height: 400px">
  <composite-monaco-diff language="javascript">
    <script type="text/original">
      const a = 1;
    </script>
    <script type="text/modified">
      const a = 2;
    </script>
  </composite-monaco-diff>
</div>
```

- **Size comes from the parent.** The element is `display: block; width: 100%; height: 100%; min-height: 200px`. Give the parent an explicit height, otherwise the diff is 200px tall. It re-layouts itself when the parent is resized.
- **Width:** below roughly 900px Monaco switches from side-by-side to an inline diff. Give it room (examples use 1200px) when two columns matter.
- **Both scripts or none.** `text/original` and `text/modified` must come as a pair and be direct children. Only one of them, or a duplicate, is an error. With no scripts the editor starts empty and is filled from JavaScript (section 4).
- Common indentation and the blank first/last line are removed, so indent the code to match the surrounding HTML. `data-offset="2"` on a script adds that many spaces in front of every line afterwards.
- The text cannot contain `</script>`. For such content (or any text held in a variable) set it from JavaScript instead.
- The scripts are read once, when the element is attached. Changing their text later does nothing - use the properties.
- Do not set `theme` unless the user asks (default: Monaco's light `vs`).

## 3. Attributes

| Attribute  | Default      | Notes                                                                                                                                                                     |
| ---------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language` | `javascript` | Language of both sides. Monaco language id, see below.                                                                                                                    |
| `theme`    | none (`vs`)  | `vs`, `vs-dark`, `hc-black`, `hc-light`, or a theme registered with `monaco.editor.defineTheme()`. **Global**: changes every Monaco editor on the page.                   |
| `editable` | off          | Boolean. Without it the diff is read-only. With it the modified (right) side can be typed in and `change` events fire. The original side stays read-only (see `resolve`). |
| `resolve`  | off          | Boolean. Resolve mode: both sides editable, an arrow per difference on each side copies the block to the other side. Section 7.                                           |

On the scripts: `lang` (language of that side only) and `data-offset` (see above).

All four attributes can be changed at any time with `setAttribute` / `removeAttribute` and are applied live.

**Language ids** are Monaco's: `javascript`, `typescript`, `json`, `html`, `css`, `scss`, `python`, `shell`, `yaml`, `markdown`, `sql`, `xml`, `java`, `go`, `rust`, `php`, `dockerfile`, `plaintext` (no highlighting), ... Short names (`js`, `ts`, `sh`, `bash`) are not ids; an unknown id renders as plain text. Full list at runtime: `monaco.languages.getLanguages().map((l) => l.id)`.

**Language precedence**, always: per-side language (`<script lang>`, `el.originalLanguage`, `el.modifiedLanguage`) → shared `language` → `javascript`. So if the diff must react to a language switch, do not put `lang` on the scripts.

## 4. JavaScript API

```js
const el = document.querySelector("composite-monaco-diff");
```

### Texts and languages: no waiting needed

These properties work at any moment - before the element is attached, while Monaco is still downloading, and after. Values set early are kept and used when the editor is created.

```js
el.original = "const a = 1;"; // left side, must be a string
el.modified = "const a = 2;"; // right side, must be a string
const text = el.modified; // current text (includes user edits)

el.originalLanguage = "json"; // one side only; undefined = follow the `language` attribute
el.modifiedLanguage = "yaml";
el.setAttribute("language", "typescript"); // both sides
```

Properties win over the `<script>` content. To create a diff entirely from JavaScript:

```js
const el = document.createElement("composite-monaco-diff");
el.original = before;
el.modified = after;
el.setAttribute("language", "json");
container.appendChild(el); // container needs a height
```

### Events

```js
// user typed in the modified side (requires `editable`); not fired by el.modified = ...
el.addEventListener("change", (e) => {
  const { original, modified } = e.detail;
});

// wrong markup or Monaco could not be downloaded (also logged to the console)
el.addEventListener("error", (e) => console.log(e.detail.error));
```

`change` bubbles, `error` does not. The merge events `changesupdate`, `changeresolve`, `resultchange` (section 6) bubble too.

### Monaco itself: `whenReady()`

Only needed for things the element does not expose (options, scrolling, decorations, markers, navigation between changes):

```js
const { monaco, editor, original, modified } = await el.whenReady();
// monaco: the Monaco API, editor: IStandaloneDiffEditor, original / modified: ITextModel

editor.updateOptions({ renderSideBySide: false }); // inline diff
editor.getModifiedEditor().revealLine(40);
```

- Always returns a promise. On a detached element it stays pending until the element is attached and ready.
- It rejects when initialisation fails, so `await` it inside `try/catch` when the failure matters.
- Do not keep `editor` / models across a removal of the element (see lifecycle below) - call `whenReady()` again.
- `el.getManager()` returns the engine (`setOriginal`, `setLanguage`, `setTheme`, `setReadOnly`, `onChange`, ...). It throws when the element is not attached. Prefer the properties and attributes above.

### Lifecycle

- **Moving** the element (`otherParent.appendChild(el)`) keeps the same editor and its state.
- **Removing** it destroys the editor. Texts and per-side languages are remembered and restored when it is attached again, as a new editor.
- Several builds of the component on one page are fine; the tag is defined once.

### TypeScript

```ts
import type { MonacoDiffElement } from "composite-monaco-diff";

const el = document.querySelector<MonacoDiffElement>("composite-monaco-diff")!;
```

## 5. React

```jsx
import { useRef, useState } from "react";
import { MonacoDiff } from "composite-monaco-diff/react";

function Diff({ before, after }) {
  return (
    <div style={{ height: 400 }}>
      <MonacoDiff language="javascript" original={before} modified={after} />
    </div>
  );
}
```

| Prop                                                   | Notes                                                                                                                    |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `original`, `modified`                                 | Strings. Pass texts through these props, not through script children.                                                    |
| `language`                                             | Shared language.                                                                                                         |
| `originalLanguage`, `modifiedLanguage`                 | One side only, win over `language`.                                                                                      |
| `theme`                                                | Global, same as the attribute.                                                                                           |
| `editable`                                             | Boolean, default `false`.                                                                                                |
| `onChange`                                             | `({ original, modified }) => void`, user edits only, needs `editable`.                                                   |
| `resolve`                                              | Boolean, resolve mode (section 7). `onChange` then reports edits of both sides.                                          |
| `onChangesUpdate`, `onChangeResolve`, `onResultChange` | Selective merge (section 6): `({ changes })`, `({ id, index, previousStatus, status, result, change })`, `({ result })`. |
| `className`, `style`, `id`                             | Passed to the element. The wrapping parent still needs a height.                                                         |

Editable and controlled:

```jsx
const [text, setText] = useState(initial);

<MonacoDiff editable original={base} modified={text} onChange={({ modified }) => setText(modified)} />;
```

The ref is the element itself, so everything from section 4 is available:

```tsx
import { MonacoDiff, type MonacoDiffElement } from "composite-monaco-diff/react";

const ref = useRef<MonacoDiffElement>(null);
<MonacoDiff ref={ref} original={a} modified={b} />;

const { editor, monaco } = await ref.current!.whenReady(); // in an effect or handler
```

`react` (>= 18) is a peer dependency the project already has; nothing else to install.

## 6. Selective merge: accept / reject changes

The diff editor only shows the differences. The merge API decides which of them go into a third text, the **result**:
the original plus the changes that were accepted. Pending and rejected changes keep the original lines. The two sides
of the editor are never edited by it, and no UI is added - build your own on top of it
([demo](https://stopsopa.github.io/monaco-editor-webcomponent/web-component/web-component/merge/index.html)).

```js
const el = document.querySelector("composite-monaco-diff");

el.addEventListener("changesupdate", (e) => render(e.detail.changes)); // new diff, or a status changed
el.addEventListener("resultchange", (e) => save(e.detail.result)); // the merged text is different
el.addEventListener("changeresolve", (e) => {
  const { id, index, previousStatus, status, result } = e.detail; // one change was accepted / rejected
});

const changes = await el.whenChangesReady(); // waits for Monaco and for the diff of the current texts
// [{ id, index, status: "pending" | "accepted" | "rejected" | "edited", kind: "insert" | "delete" | "replace", originalLines, modifiedLines,
//    originalStartLineNumber, originalEndLineNumber, modifiedStartLineNumber, modifiedEndLineNumber }]

el.acceptChange(changes[0].id); // take it from "modified"; false when the id is unknown
el.rejectChange(changes[1].id); // keep "original"
el.editChange(changes[0].id, "own text\nsecond line"); // neither side as it is: your text in place of the change
el.acceptAllChanges(); // el.result === el.modified
el.rejectAllChanges(); // el.result === el.original
el.resetChanges(); // all "pending" again

el.result; // or el.getResult() - always up to date
el.getChanges(); // current list with statuses (copies)
```

React: props `onChangesUpdate`, `onResultChange`, `onChangeResolve` (same payloads as `e.detail`), methods on the ref:

```jsx
<MonacoDiff
  ref={ref}
  original={a}
  modified={b}
  onChangesUpdate={({ changes }) => setChanges(changes)}
  onResultChange={({ result }) => setResult(result)}
/>;

ref.current.acceptChange(change.id);
```

`MonacoDiffManager` has the same methods, with `onDidUpdateChanges()`, `onDidChangeResult()`, `onDidResolveChange()`
(each returns an unsubscribe function) in place of the events.

- **Comparison session.** Ids are stable while both texts stay the same. Setting `original` / `modified` to a different
  text (or typing, when `editable`) starts a new comparison: new changes, new ids, everything pending, result = original.
  Removing the element from the DOM drops the decisions too.
- Changes can be resolved in any order and re-decided at any time; the result is rebuilt from the two texts every time.
- **Accept a side, then modify it further:** `editChange(id, text)` resolves a change with your own text (status
  `"edited"`, the lines are in `change.editedLines`). Start from `change.modifiedLines` or `change.originalLines`, let the
  user edit them, pass the outcome. A string is split into lines (`""` = nothing is left in place of the change), an array
  is taken as the lines. `acceptChange()` / `rejectChange()` / `resetChanges()` drop the edit. The editor's two sides stay
  untouched.
- The events tell what happens after the listener was added - read `el.getChanges()` / `el.result` for the current state.
- Line numbers are Monaco's `ILineChange`: an end line of `0` means an empty range placed _after_ the start line
  (`originalEndLineNumber === 0` = insertion, `modifiedEndLineNumber === 0` = deletion).
- A line that differs only in leading / trailing whitespace is not a change for Monaco by default, so it stays as in the
  original. To get such lines as changes: `(await el.whenReady()).editor.updateOptions({ ignoreTrimWhitespace: false })`.
- `<ace-editor>` (or anything else built on Ace) on the same page: use Ace's `src-min-noconflict` build. The regular
  build defines a global `require` and Monaco's loader then fails to start.

## 7. Resolve mode: arrows on both sides + manual editing

The second way to deal with the differences: instead of building a third text, work on the two texts themselves until
they are the same ([demo](https://stopsopa.github.io/monaco-editor-webcomponent/web-component/web-component/resolve/index.html)).

```html
<composite-monaco-diff resolve language="javascript">...</composite-monaco-diff>
```

- Both sides can be typed in (no `editable` needed).
- Every difference has an arrow in the margin of each side: `->` on the original side copies that block to the modified
  side, `<-` on the modified side copies that block to the original side. Ctrl/Cmd+Z undoes it.
- Every arrow click and keystroke dispatches `change`; resolved when `e.detail.original === e.detail.modified`.
- From code: `el.takeOriginal(id)` / `el.takeModified(id)` with an id from `el.getChanges()` (a new list after every
  edit). These two **edit the texts** - unlike `acceptChange()` & co, which never touch them. Use one way or the other.
- Lines that differ only in whitespace count as differences in this mode, and the side by side layout is kept in a
  narrow container.
- React: `<MonacoDiff resolve original={a} modified={b} onChange={({ original, modified }) => ...} />`.
- Manager: `new MonacoDiffManager(container, { resolve: true })`, `setResolveMode()`, `takeOriginal()`, `takeModified()`.

Complete page: **Example 2** in section 11.

### Optional: pressing an arrow from your own code

Only for your own buttons or shortcuts; each call does exactly what a click on one arrow does. The list of differences
is a new one after every edit, so read it again before the next call.

```js
const el = document.getElementById("diff");

// example: a button "keep everything from the left side"
document.getElementById("keep-left").addEventListener("click", async () => {
  for (;;) {
    const changes = await el.whenChangesReady(); // differences of the texts as they are now
    if (changes.length === 0) break; // nothing left: both sides are the same

    // same as clicking the "->" arrow of the first difference:
    // its block on the RIGHT side is replaced with the block from the LEFT side
    el.takeOriginal(changes[0].id);
  }
});

// example: a button "keep everything from the right side"
document.getElementById("keep-right").addEventListener("click", async () => {
  for (;;) {
    const changes = await el.whenChangesReady();
    if (changes.length === 0) break;

    // same as clicking the "<-" arrow of the first difference:
    // its block on the LEFT side is replaced with the block from the RIGHT side
    el.takeModified(changes[0].id);
  }
});
```

## 8. Things that go wrong

- **Nothing visible / very short editor:** the parent has no height.
- **Theme of another diff changed:** the theme is one per page. Use the same theme on every `<composite-monaco-diff>`, or set it on one only. Removing the attribute does not restore the previous theme.
- **Language switch does nothing on one side:** that side has its own language (`<script lang>` or a per-side property).
- **`change` never fires:** `editable` (or `resolve`) is missing, or the text was set from code (only user edits fire it).
- **`<ace-editor>` / Ace on the same page and Monaco never loads:** use Ace's `src-min-noconflict` build; the regular one defines a global `require`.
- **`el.getChanges()` is empty right after setting the texts:** the diff is computed asynchronously - `await el.whenChangesReady()` or listen to `changesupdate`.
- **Error "missing `<script type=...>`":** only one of the two scripts is present.
- **Page already uses a global `require` that is not an AMD loader:** Monaco's loader cannot start; the element reports it through the `error` event. If the page already has `window.monaco`, that instance is reused.

## 9. Self-hosting Monaco (only when asked)

`configureMonaco({ vs, timeoutMs })` replaces the CDN list. `vs` is the url (or an array of urls, tried in order) of Monaco's `min/vs` directory. It must run **before the first element is attached**; later it throws.

In an app that renders its elements from JavaScript (React and similar), call it at the entry point:

```js
import { configureMonaco } from "composite-monaco-diff";

configureMonaco({ vs: "/assets/monaco-editor/min/vs" });
```

When the elements are already in the HTML, importing the component upgrades them immediately, so configure through the engine module first:

```html
<script type="module">
  import { configureMonaco } from "https://stopsopa.github.io/monaco-editor-webcomponent/web-component/MonacoDiffManager.js";

  configureMonaco({ vs: "/assets/monaco-editor/min/vs" });
</script>
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>
```

With a bundler the equivalent is `import { configureMonaco } from "composite-monaco-diff/MonacoDiffManager"`, the call, then `await import("composite-monaco-diff")`.

## 10. Other exports

```js
import { MonacoDiffManager } from "composite-monaco-diff/MonacoDiffManager"; // engine without the custom element
import { CenterAndHeightResizer } from "composite-monaco-diff/CenterAndHeightResizer"; // resizable container from the demos
import modURLSearchParams from "composite-monaco-diff/urlchange/urlchange"; // form state in the query string
```

## 11. Complete examples

Two separate pages for the two jobs of the component. Pick the one that matches the task.

| Example | Job                                                                                   | Key markup                        |
| ------- | ------------------------------------------------------------------------------------- | --------------------------------- |
| **1**   | **Just show a diff** (viewer, optionally with an editable right side)                 | `<composite-monaco-diff>`         |
| **2**   | **Resolve differences** until both sides are the same (arrows on both sides + typing) | `<composite-monaco-diff resolve>` |

### Example 1 - just show a diff

One page with **two independent diffs**, to show the two ways of giving the component its texts. They are alternatives:
a real page normally needs only one of them - copy the variant that fits, not both.

- **Variant A** - texts written in the HTML, read-only viewer. No JavaScript needed.
- **Variant B** - empty element, texts set from JavaScript, `editable`. Everything in the `<script type="module">` at
  the bottom belongs to variant B only.

Having both on one page is fine too: Monaco is downloaded once however many diffs there are.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <script
      type="module"
      src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
    ></script>
    <style>
      .diff {
        height: 300px;
        width: 1200px;
        margin: 16px auto;
        border: 1px solid gray;
      }
    </style>
  </head>
  <body>
    <!-- VARIANT A: texts in the markup, read-only. Complete as it is - no JavaScript. -->
    <div class="diff">
      <composite-monaco-diff language="json">
        <script type="text/original">
          {
            "name": "example",
            "version": "1.0.0"
          }
        </script>
        <script type="text/modified">
          {
            "name": "example",
            "version": "1.1.0"
          }
        </script>
      </composite-monaco-diff>
    </div>

    <!-- VARIANT B: no <script> children, texts come from JavaScript (below), the user can edit the right side. -->
    <div class="diff">
      <composite-monaco-diff id="playground" language="javascript" editable></composite-monaco-diff>
    </div>

    <!-- controls and output of variant B -->

    <button id="to-python">Switch to Python</button>
    <pre id="output"></pre>

    <!-- JavaScript of variant B only (variant A needs none) -->
    <script type="module">
      const el = document.getElementById("playground");
      const output = document.getElementById("output");

      // no waiting: values are kept until the editor exists
      el.original = "console.log('Hello');";
      el.modified = "console.log('Hello, World!');";

      el.addEventListener("change", (e) => {
        output.textContent = e.detail.modified;
      });

      document.getElementById("to-python").addEventListener("click", () => {
        el.setAttribute("language", "python");
        el.original = "print('Hello')";
        el.modified = "print('Hello, World!')";
      });

      // Monaco API only after whenReady()
      const { modified } = await el.whenReady();
      output.textContent = `${modified.getLineCount()} line(s)`;
    </script>
  </body>
</html>
```

### Example 2 - resolve differences

The arrows and the editing need **no JavaScript**: the `resolve` attribute is the whole feature (section 7). The script
only watches - it shows how many differences are left and the outcome. Do not add `editable`, and do not call
`acceptChange()` & co here.

```html
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>

<div style="height: 400px">
  <!-- "resolve" = both sides editable + an arrow per difference on each side. Nothing else is needed. -->
  <composite-monaco-diff id="diff" resolve language="javascript">
    <script type="text/original">
      const config = {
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

      export { start, stop };
    </script>
    <script type="text/modified">
      const config = {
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

      export { start, stop };
    </script>
  </composite-monaco-diff>
</div>

<span id="status"></span>
<pre id="outcome"></pre>

<script type="module">
  const el = document.getElementById("diff");
  const status = document.getElementById("status");
  const outcome = document.getElementById("outcome");

  function render() {
    const resolved = el.original === el.modified;
    const left = el.getChanges().length; // differences still highlighted

    status.textContent = resolved ? "Resolved - both sides are the same" : `${left} differences left`;
    outcome.textContent = el.modified;
  }

  // the user clicked an arrow or typed something, on either side
  el.addEventListener("change", render);

  // the editor finished comparing the new texts (the list of differences is up to date)
  el.addEventListener("changesupdate", render);

  // first render, once the first comparison is done
  await customElements.whenDefined("composite-monaco-diff");
  await el.whenChangesReady();
  render();
</script>
```

The same in React:

```jsx
// npm install composite-monaco-diff
import { useState } from "react";
import { MonacoDiff } from "composite-monaco-diff/react";

export default function Resolve({ ours, theirs, onResolved }) {
  const [left, setLeft] = useState(ours);
  const [right, setRight] = useState(theirs);

  return (
    <div style={{ height: 400 }}>
      <MonacoDiff
        resolve
        language="javascript"
        original={left}
        modified={right}
        onChange={({ original, modified }) => {
          setLeft(original);
          setRight(modified);
          if (original === modified) onResolved(modified);
        }}
      />
    </div>
  );
}
```

## Checklist

- One module script (or one import) for the component; nothing for Monaco.
- The parent of every `<composite-monaco-diff>` has a height.
- Markup content: both `<script type="text/original">` and `<script type="text/modified">`, direct children, no `</script>` inside.
- Content from code: `el.original` / `el.modified` (React: `original` / `modified` props), strings only, no waiting.
- No `theme` unless asked, and then the same one on every diff of the page.
- Monaco language ids (`shell`, not `sh`); no `lang` on the scripts when the language has to be switchable.
- `editable` only when the user should type; listen to `change` (React: `onChange`).
- `await el.whenReady()` before touching `monaco`, `editor` or the models.
- Merging: decide first which model fits - a third text built from decisions (`acceptChange` / `rejectChange` / `editChange`, section 6; the two sides are never edited) or editing the two sides until they are equal (`resolve`, section 7). Do not mix them on one element.
- Ids of changes are valid only until a text changes: take them from the latest `getChanges()` / `changesupdate`.
