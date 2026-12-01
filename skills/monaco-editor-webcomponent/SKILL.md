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

Props: `original`, `modified`, `language`, `originalLanguage`, `modifiedLanguage`, `theme`, `editable`, `onChange`, `className`, `style`, `id`.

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
