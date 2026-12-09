---
name: monaco-wc-vanilla
description: Show a side-by-side diff of two texts, or let the user resolve the differences between them (arrows on both sides + typing), in plain HTML / JavaScript with the <composite-monaco-diff> web component (npm package composite-monaco-diff, Monaco diff editor loaded from a CDN, no build step needed). Use when a page without React needs a diff / compare / merge-resolution view, or when existing <composite-monaco-diff> elements must be created, sized, read or updated. For React use the monaco-wc-react skill.
license: GPL-2.0-only
metadata:
  author: stopsopa
  version: "1.0.0"
  website: https://github.com/stopsopa/monaco-editor-webcomponent
  created: "2026-12-09 02:21:16"
---

# `<composite-monaco-diff>` - vanilla

Monaco **diff** editor as a custom element: original text on the left, modified on the right. Two jobs:

- **diff tool** - show the differences ([example](#3-example-diff-tool)),
- **resolve mode** - the user makes both sides the same with arrows and typing ([example](#4-example-resolve-mode)).

Live demos and the full API table: https://stopsopa.github.io/monaco-editor-webcomponent/

## 1. Load

Once per page. Never add a script or an import for Monaco itself - the component downloads it.

```html
<script
  type="module"
  src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
></script>
```

With a bundler: `npm install composite-monaco-diff`, then `import "composite-monaco-diff";` (ESM only, browser only).

The element fills its parent (`width: 100%; height: 100%`), so **the parent needs a height**; without one the editor
is 200px tall.

## 2. Parameters

Everything is optional.

### Attributes

Can be changed at any time with `setAttribute` / `removeAttribute`.

| Attribute  | Default      | Function                                                                                                                                                                               |
| ---------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `language` | `javascript` | Syntax highlighting of both sides. Monaco id: `typescript`, `json`, `html`, `css`, `python`, `shell`, `yaml`, `markdown`, `plaintext`... (not `js`, `ts`, `sh`).                       |
| `theme`    | `vs`         | `vs`, `vs-dark`, `hc-black`, `hc-light`. **One per page**: it changes every Monaco editor on the page. Do not set it unless asked.                                                     |
| `editable` | off          | Boolean. Off = read-only viewer. On = the right side can be typed in, `change` fires.                                                                                                  |
| `resolve`  | off          | Boolean. Resolve mode: **both** sides can be typed in and every difference gets an arrow on each side that copies that block to the other side. `change` fires. `editable` not needed. |

### Texts in the markup

| Markup                          | Default | Function                                                                                    |
| ------------------------------- | ------- | ------------------------------------------------------------------------------------------- |
| `<script type="text/original">` | none    | Left text. Both scripts or none; direct children; read once. Common indentation is removed. |
| `<script type="text/modified">` | none    | Right text.                                                                                 |
| `lang` on a script              | none    | Language of that side only. Wins over `language`.                                           |
| `data-offset="N"` on a script   | `0`     | Spaces put in front of every line after the indentation was removed.                        |

The text cannot contain `</script>` - set such a text through the properties.

### Properties

Usable at any time, also before the editor is ready - no waiting.

| Property                                     | Default     | Function                                                                  |
| -------------------------------------------- | ----------- | ------------------------------------------------------------------------- |
| `el.original`, `el.modified`                 | `""`        | Get / set the text of a side (string). Wins over the scripts.             |
| `el.originalLanguage`, `el.modifiedLanguage` | `undefined` | Language of one side only. `undefined` = follow the `language` attribute. |

### Events

| Event           | `event.detail`           | Fires when                                                                                            |
| --------------- | ------------------------ | ----------------------------------------------------------------------------------------------------- |
| `change`        | `{ original, modified }` | The user typed or clicked an arrow (needs `editable` or `resolve`). Not fired by `el.modified = ...`. |
| `changesupdate` | `{ changes }`            | The editor finished comparing the current texts. `changes.length` = number of differences.            |
| `error`         | `{ error }`              | Wrong markup, or Monaco could not be loaded.                                                          |

### Methods

| Method                  | Returns                                           | Function                                                                                    |
| ----------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `el.whenChangesReady()` | `Promise<Change[]>`                               | Waits until the current texts are compared.                                                 |
| `el.getChanges()`       | `Change[]`                                        | The differences, top to bottom. Empty until compared.                                       |
| `el.takeOriginal(id)`   | `boolean`                                         | Same as the `->` arrow: the block on the right is replaced with the block from the left.    |
| `el.takeModified(id)`   | `boolean`                                         | Same as the `<-` arrow: the block on the left is replaced with the block from the right.    |
| `el.whenReady()`        | `Promise<{ monaco, editor, original, modified }>` | Full Monaco API (`editor` is the diff editor, `original` / `modified` are the text models). |

`Change` = `{ id, index, kind: "insert" | "delete" | "replace", originalLines, modifiedLines, ... }`. The list is a new
one (new ids) after every edit of a text.

Also available, not covered here: building a third text by accepting / rejecting single changes without touching the
two sides (`el.acceptChange(id)`, `el.rejectChange(id)`, `el.editChange(id, text)`, `el.result`) - see the API table.

## 3. Example: diff tool

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <script
      type="module"
      src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
    ></script>
  </head>
  <body>
    <!-- the parent decides the size -->
    <div style="height: 400px">
      <composite-monaco-diff id="diff" language="javascript">
        <script type="text/original">
          const config = {
            name: "demo",
            version: "1.0.0",
          };
        </script>
        <script type="text/modified">
          const config = {
            name: "demo",
            version: "1.1.0",
            port: 8080,
          };
        </script>
      </composite-monaco-diff>
    </div>

    <button id="load">Compare other texts</button>

    <script type="module">
      const el = document.getElementById("diff");

      // texts from JavaScript: no waiting needed, also right after page load
      document.getElementById("load").addEventListener("click", () => {
        el.setAttribute("language", "json");
        el.original = '{\n  "a": 1\n}';
        el.modified = '{\n  "a": 2\n}';
      });
    </script>
  </body>
</html>
```

Without the two `<script>` children the editor starts empty; fill it with `el.original` / `el.modified`.
To create it from code: `document.createElement("composite-monaco-diff")`, set the properties, append to a parent
that has a height.

## 4. Example: resolve mode

The arrows and the typing need **no JavaScript** - the `resolve` attribute is the whole feature:
`->` in the margin of the left side copies that block to the right, `<-` in the margin of the right side copies that
block to the left, Ctrl/Cmd+Z undoes. The script below only watches. Resolved = both texts are the same.

```html
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <script
      type="module"
      src="https://stopsopa.github.io/monaco-editor-webcomponent/web-component/composite-monaco-diff.js"
    ></script>
  </head>
  <body>
    <div style="height: 400px">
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

    <p id="status"></p>
    <pre id="outcome"></pre>

    <script type="module">
      const el = document.getElementById("diff");
      const status = document.getElementById("status");
      const outcome = document.getElementById("outcome");

      function render() {
        const resolved = el.original === el.modified;
        const left = el.getChanges().length; // differences still highlighted

        status.textContent = resolved ? "Resolved - both sides are the same" : `${left} differences left`;
        outcome.textContent = resolved ? el.modified : "";
      }

      // the user clicked an arrow or typed something, on either side
      el.addEventListener("change", render);

      // the editor finished comparing the new texts
      el.addEventListener("changesupdate", render);

      // first render, once the first comparison is done
      await customElements.whenDefined("composite-monaco-diff");
      await el.whenChangesReady();
      render();
    </script>
  </body>
</html>
```

Optional - an arrow from your own code (for example a "keep everything from the left" button):

```js
document.getElementById("keep-left").addEventListener("click", async () => {
  for (;;) {
    const changes = await el.whenChangesReady(); // differences of the texts as they are now
    if (changes.length === 0) break; // both sides are the same

    el.takeOriginal(changes[0].id); // el.takeModified(...) to keep the right side instead
  }
});
```

## Checklist

- One module script for the component, nothing for Monaco.
- The parent of the element has a height.
- Both `<script type="text/original">` and `<script type="text/modified">`, or none of them.
- Diff tool: no `resolve`. Resolve mode: `resolve`, no `editable`.
- Read `el.getChanges()` again after every edit - ids of an older list do nothing.
- `<ace-editor>` / Ace on the same page: use Ace's `src-min-noconflict` build, otherwise Monaco does not load.
