# Agent skills

Skills that teach an AI coding agent how to use this component. Install the one that matches your project:

```bash

# both
npx skills add stopsopa/monaco-editor-webcomponent -a claude-code universal --all -y

# both, globally (user level, available in every project)
npx skills add stopsopa/monaco-editor-webcomponent -a claude-code universal --all -y -g

# plain HTML / JavaScript - <composite-monaco-diff>
npx skills add stopsopa/monaco-editor-webcomponent -s monaco-wc-vanilla -a claude-code universal -y

# React - <MonacoDiff>
npx skills add stopsopa/monaco-editor-webcomponent -s monaco-wc-react -a claude-code universal -y
```

Sources: [skills/monaco-wc-vanilla/SKILL.md](skills/monaco-wc-vanilla/SKILL.md), [skills/monaco-wc-react/SKILL.md](skills/monaco-wc-react/SKILL.md).

[![TypeScript](https://img.shields.io/badge/TypeScript-Ready-3178C6?logo=typescript&logoColor=white)](https://www.npmjs.com/package/composite-monaco-diff)

Web Component and React wrappers on top of [Monaco Editor](https://microsoft.github.io/monaco-editor/#:~:text=cellSize%3A%C2%A0number%3B-,Diff%20Editor,-Side%20by%20side)

Main purpose of this formation of components is to give user simplest possible setup for using monaco to present diffs in the code.

I find there is not many good quality tools for that and Monaco is one of the best but it would be tedios to try to use it.

This repository is here to just simplify this process to allow usage from vanilla js (including from CDN's), as a web component and in the react ecosystem too.

https://www.npmjs.com/package/composite-monaco-diff

Demos, from the simplest to the most advanced, each one in native JS and in React: https://stopsopa.github.io/monaco-editor-webcomponent/

# Usage

Full API table: https://stopsopa.github.io/monaco-editor-webcomponent/docs/api.html

Monaco itself is not bundled. It is loaded at runtime from a public CDN (jsDelivr, then unpkg, then cdnjs) through Monaco's AMD loader, see [Loading Monaco](#loading-monaco).

## 1. Plain HTML, no build step

```html
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>

<!-- the parent decides the size -->
<div style="height: 400px">
  <composite-monaco-diff theme="vs-dark" language="javascript">
    <script type="text/original">
      const a = 1;
    </script>
    <script type="text/modified">
      const a = 2;
    </script>
  </composite-monaco-diff>
</div>
```

The content of the two scripts is de-indented automatically. Optional `data-offset="2"` on a script indents every line by that many spaces afterwards. The text cannot contain `</script>`: use the JavaScript properties for that, or put `data-lt` on the script and write `&lt;/script>` (with `data-lt` every `&lt;` of that script is shown as `<`).

## 2. npm + ES modules

```bash
npm install composite-monaco-diff
```

```js
import "composite-monaco-diff"; // registers <composite-monaco-diff>

const el = document.querySelector("composite-monaco-diff");

el.original = "const a = 1;"; // works at any time, also before the editor is ready
el.modified = "const a = 2;";

const { monaco, editor, original, modified } = await el.whenReady(); // full Monaco access
```

The package is ESM only (it needs a browser, there is no CommonJS build).

## 3. React

```jsx
import { MonacoDiff } from "composite-monaco-diff/react";

<div style={{ height: 400 }}>
  <MonacoDiff theme="vs-dark" language="javascript" original={before} modified={after} />
</div>;
```

`react` is an optional peer dependency. The forwarded ref is the element itself (`MonacoDiffElement`): `ref.current.whenReady()`, `ref.current.getManager()`.

## Attributes / props

| Attribute (HTML)                                               | Prop (React)                           | Meaning                                                                                                                                    |
| -------------------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `theme`                                                        | `theme`                                | `vs`, `vs-dark`, `hc-black`, `hc-light` or a theme registered with `monaco.editor.defineTheme()`. **Global**, see below.                   |
| `language`                                                     | `language`                             | Shared language of both sides. Default `javascript`.                                                                                       |
| `<script lang>` / `el.originalLanguage`, `el.modifiedLanguage` | `originalLanguage`, `modifiedLanguage` | Language of one side. Always wins over the shared `language`.                                                                              |
| scripts / `el.original`, `el.modified`                         | `original`, `modified`                 | The two texts.                                                                                                                             |
| `editable`                                                     | `editable`, `onChange`                 | Without it the editor is a read-only viewer. With it the modified side can be edited; `change` event / `onChange({ original, modified })`. |

Things worth knowing:

- **The theme is global.** Monaco has one theme per page: setting `theme` on one element changes every Monaco editor on the page, the last value wins. Removing the attribute changes nothing.
- **Language precedence** is the same at creation and later: per-side language, then the shared `language`, then `javascript`.
- **Moving the element** inside the document keeps the editor and its state. Removing it destroys the editor; the text is remembered and restored when the element is attached again.
- `el.whenReady()` always returns a promise. It rejects when the markup is wrong or Monaco cannot be loaded; the element also logs the error and dispatches an `error` event.

## Selective merge: accept / reject changes

The diff editor only shows the differences. The merge API decides which of them go into a third text, the **result**:
the original plus the changes that were accepted. Pending and rejected changes keep the original lines. The two sides
of the editor are never edited by it, and no UI is added - build your own on top of it
(demo: [native JS](https://stopsopa.github.io/monaco-editor-webcomponent/demo/vanilla/merge.html), [React](https://stopsopa.github.io/monaco-editor-webcomponent/vite-project/dist/react/merge.html)).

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

## Resolve mode: arrows on both sides + manual editing

The second way to deal with the differences: instead of building a third text, work on the two texts themselves until
they are the same (demo: [native JS](https://stopsopa.github.io/monaco-editor-webcomponent/demo/vanilla/resolve.html),
[React](https://stopsopa.github.io/monaco-editor-webcomponent/vite-project/dist/react/resolve.html)).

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

## Loading Monaco

By default Monaco `0.55.1` is loaded from jsDelivr, with unpkg and cdnjs as fallbacks (15 s timeout per source). To self-host or pin another location, call this before the first editor is created:

```js
import { configureMonaco } from "composite-monaco-diff";

configureMonaco({ vs: "/assets/monaco-editor/min/vs" }); // or an array of urls tried in order
```

Monaco's AMD loader defines global `require` and `define`. If the page already has Monaco (`window.monaco`), that instance is used and nothing is downloaded.

## Other exports

`composite-monaco-diff/MonacoDiffManager` (the engine without the custom element), `composite-monaco-diff/CenterAndHeightResizer` (resizable container used in the demos), `composite-monaco-diff/urlchange/urlchange` (form state in the query string, used in the demos).

# Development

See [DEV.md](DEV.md).
