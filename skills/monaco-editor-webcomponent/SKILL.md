---
name: monaco-editor-webcomponent
description: Show a side-by-side code diff (before/after of two texts, with syntax highlighting) using the <composite-monaco-diff> web component or its React wrapper <MonacoDiff> (npm package composite-monaco-diff, Monaco diff editor loaded from CDN, works without a build step). Use when a page needs a diff / compare view, or when existing <composite-monaco-diff> / <MonacoDiff> elements must be created, sized, read or updated (texts, language, theme, editable, Monaco API).
license: GPL-2.0-only
metadata:
  author: stopsopa
  version: "1.0.0"
  website: https://github.com/stopsopa/monaco-editor-webcomponent
  created: "2026-12-01 03:47:57"
---

# `<composite-monaco-diff>`

Wrapper on the Monaco **diff** editor: original on the left, modified on the right. Read-only unless `editable`.
Monaco itself is downloaded by the component at runtime from a CDN - never add a script or import for Monaco.

- npm: `composite-monaco-diff` (ESM only, browser only)
- API + live examples: https://stopsopa.github.io/monaco-editor-webcomponent/docs/api.html
- demos: https://stopsopa.github.io/monaco-editor-webcomponent/ , https://stopsopa.github.io/monaco-editor-webcomponent-sandbox/list.html

## Load

Plain HTML, no build step (once per page):

```html
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>
```

npm / bundler:

```bash
npm install composite-monaco-diff
```

```js
import "composite-monaco-diff"; // registers <composite-monaco-diff>
```

## HTML

```html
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

- Parent without a height = 200px tall editor. Narrower than ~900px = inline diff instead of two columns.
- Both scripts or none (none = empty editor, fill it from JS). Direct children, read once.
- Indentation of the script content is removed automatically; `data-offset="2"` adds 2 spaces back to every line.
- Text containing `</script>` has to be set from JS.

| Attribute       | Default      | Meaning                                                                                                                      |
| --------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `language`      | `javascript` | Both sides. Monaco id: `typescript`, `json`, `html`, `css`, `python`, `shell`, `yaml`, `plaintext`... (not `js`, `ts`, `sh`) |
| `theme`         | `vs`         | `vs`, `vs-dark`, `hc-black`, `hc-light`. **Global**: changes every Monaco editor on the page, last one wins                  |
| `editable`      | off          | Modified (right) side can be typed in, `change` event fires                                                                  |
| `<script lang>` |              | Language of one side only, wins over `language`                                                                              |

Attributes can be changed at any time with `setAttribute` / `removeAttribute`.

## JavaScript

```js
const el = document.querySelector("composite-monaco-diff");

// works at any time, also before the editor is ready - no waiting
el.original = "const a = 1;"; // strings only
el.modified = "const a = 2;";
const text = el.modified; // current text, includes user edits

el.originalLanguage = "json"; // one side only, undefined = follow `language`
el.modifiedLanguage = "yaml";
el.setAttribute("language", "typescript"); // both sides

// user typed (needs `editable`), not fired by el.modified = ...
el.addEventListener("change", (e) => {
  const { original, modified } = e.detail;
});

// wrong markup or Monaco failed to load
el.addEventListener("error", (e) => console.log(e.detail.error));

// full Monaco access (rejects when init failed)
const { monaco, editor, original, modified } = await el.whenReady();
editor.updateOptions({ renderSideBySide: false }); // inline diff
editor.getModifiedEditor().revealLine(40);
```

Create from JS only:

```js
const el = document.createElement("composite-monaco-diff");
el.original = before;
el.modified = after;
el.setAttribute("language", "json");
container.appendChild(el); // container needs a height
```

Moving the element keeps the editor. Removing it destroys the editor (texts are restored when attached again) - call `whenReady()` again afterwards.

## React

```bash
npm install composite-monaco-diff
```

```jsx
import { MonacoDiff } from "composite-monaco-diff/react";

<div style={{ height: 400 }}>
  <MonacoDiff theme="vs-dark" language="javascript" original={before} modified={after} />
</div>;
```

Editable + controlled:

```jsx
const [text, setText] = useState(initial);

<MonacoDiff editable original={base} modified={text} onChange={({ modified }) => setText(modified)} />;
```

Ref is the element itself, so the whole JavaScript section applies:

```tsx
import { MonacoDiff, type MonacoDiffElement } from "composite-monaco-diff/react";

const ref = useRef<MonacoDiffElement>(null);

<MonacoDiff ref={ref} original={a} modified={b} />;

const { monaco, editor } = await ref.current!.whenReady(); // in an effect or handler
```

Props: `original`, `modified`, `language`, `originalLanguage`, `modifiedLanguage`, `theme`, `editable`, `onChange`, `onChangesUpdate`, `onChangeResolve`, `onResultChange`, `className`, `style`, `id`.

## Selective merge: accept / reject changes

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

## Resolve mode: arrows on both sides + manual editing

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

## TypeScript

```ts
import type { MonacoDiffElement } from "composite-monaco-diff";

const el = document.querySelector<MonacoDiffElement>("composite-monaco-diff")!;
```

## Self-hosted Monaco (only when asked)

Default: Monaco `0.55.1` from jsDelivr, then unpkg, then cdnjs. Has to be called before the first editor is created:

```js
import { configureMonaco } from "composite-monaco-diff";

configureMonaco({ vs: "/assets/monaco-editor/min/vs" }); // or an array of urls tried in order
```

## Other exports

```js
import { MonacoDiffManager } from "composite-monaco-diff/MonacoDiffManager"; // engine without the custom element
import { CenterAndHeightResizer } from "composite-monaco-diff/CenterAndHeightResizer"; // resizable container from the demos
import modURLSearchParams from "composite-monaco-diff/urlchange/urlchange"; // form state in the query string
```

## Troubleshooting

- Nothing visible / very short: the parent has no height.
- Another diff changed its theme: the theme is one per page, use the same on all.
- Language switch ignored on one side: that side has `<script lang>` or a per-side language.
- `change` never fires: `editable` missing, or the text was set from code.
- Error about a missing `<script type=...>`: only one of the two scripts is present.
