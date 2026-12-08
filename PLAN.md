# PLAN.md - how this project is structured

Written 2026-12-08 after reading [DEV.md](DEV.md), [SUGGESTED_CHANGES.md](SUGGESTED_CHANGES.md) and the code at commit `ff4a0a6`.
Line numbers in links refer to that commit.

Contents:

1. [What the project is](#1-what-the-project-is)
2. [Directory map](#2-directory-map)
3. [Architecture of the library](#3-architecture-of-the-library)
4. [Build, artifacts and publishing](#4-build-artifacts-and-publishing)
5. [Tests and CI](#5-tests-and-ci)
6. [Where the final API is described](#6-where-the-final-api-is-described) - the index of all places
7. [The API in one place](#7-the-api-in-one-place) - web component, manager, React wrapper
8. [Review: where the descriptions disagree](#8-review-where-the-descriptions-disagree)
9. [State of SUGGESTED_CHANGES.md](#9-state-of-suggested_changesmd)

---

## 1. What the project is

npm package **`composite-monaco-diff`** (repository `stopsopa/monaco-editor-webcomponent`): a custom element
`<composite-monaco-diff>` that wraps the Monaco **diff** editor, plus a React wrapper `<MonacoDiff>`.

- Monaco is **not bundled**. It is loaded at runtime through Monaco's AMD loader from a CDN list
  (jsDelivr → unpkg → cdnjs → `/monaco/vs`), once per page.
- The package is **ESM only** and needs a browser.
- Three ways to consume it: a `<script type="module">` from GitHub Pages, `import "composite-monaco-diff"` from npm,
  `import { MonacoDiff } from "composite-monaco-diff/react"`.
- Published sites: https://stopsopa.github.io/monaco-editor-webcomponent/ (this repo, GitHub Pages) and the separate
  sandbox repo https://stopsopa.github.io/monaco-editor-webcomponent-sandbox/list.html (consumes the npm package).

## 2. Directory map

| Path                                                                                                                                                                                                                   | What it is                                                                                                                                                     | Published to npm                                                 |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| [web-component/](web-component/)                                                                                                                                                                                       | **The library** (see section 3) and, mixed in, the vanilla demo pages                                                                                          | partly, see section 4                                            |
| [web-component/urlchange/](web-component/urlchange/)                                                                                                                                                                   | "Form state in the query string" module + its demo page                                                                                                        | `urlchange.ts`, `toolsURLSearchParams.ts`, `instanceIds.ts` only |
| [web-component/manager/](web-component/manager/), [web-component/web-component/from-js/](web-component/web-component/from-js/), [web-component/web-component/from-scripts/](web-component/web-component/from-scripts/) | Vanilla demo pages (`index.html` + `index.ts` + `index.e2e.ts`)                                                                                                | no                                                               |
| [vite-project/](vite-project/)                                                                                                                                                                                         | React demo app (Vite, React 19, react-router). Imports the wrapper by relative path from `web-component/react`                                                 | no                                                               |
| [docs/](docs/)                                                                                                                                                                                                         | Public docs: [api.html](docs/api.html) + [example1..5.html](docs/) + [examples.e2e.ts](docs/examples.e2e.ts)                                                   | no (GitHub Pages)                                                |
| [index.html](index.html)                                                                                                                                                                                               | Landing page of GitHub Pages, links to demos and docs                                                                                                          | no                                                               |
| [skills/monaco-editor-webcomponent/SKILL.md](skills/monaco-editor-webcomponent/SKILL.md)                                                                                                                               | Agent skill describing the component for consumers                                                                                                             | no                                                               |
| [.agent/skills/](.agent/skills/)                                                                                                                                                                                       | Agent skills used while working in this repo; one of them documents the component again                                                                        | no                                                               |
| [scripts/](scripts/)                                                                                                                                                                                                   | [sync-monaco-version.ts](scripts/sync-monaco-version.ts) (rewrites the CDN list in the manager), [check-package.ts](scripts/check-package.ts) (package guards) | no                                                               |
| [build.sh](build.sh), [es.ts](es.ts), [links.sh](links.sh), [transpile.sh](transpile.sh), [tsc.sh](tsc.sh)                                                                                                             | Build pipeline                                                                                                                                                 | no                                                               |
| [pw.sh](pw.sh), [playwright.sh](playwright.sh), [playwright.config.js](playwright.config.js), [test/lib.ts](test/lib.ts)                                                                                               | e2e runner                                                                                                                                                     | no                                                               |
| [server.ts](server.ts)                                                                                                                                                                                                 | Express static server for development (serves the repo root)                                                                                                   | no                                                               |
| [xx.cjs](xx.cjs)                                                                                                                                                                                                       | Command menu (`xx server`, `xx transpile`, `xx typecheck`, `xx build`, `xx playwright`, ...)                                                                   | no                                                               |
| [.github/workflows/tests.yml](.github/workflows/tests.yml)                                                                                                                                                             | CI: test → GitHub Pages + npm release                                                                                                                          | no                                                               |
| [package.json](package.json) / [package.dev.json](package.dev.json)                                                                                                                                                    | Two hand-maintained files swapped by [bash/swap-files-v2.sh](bash/swap-files-v2.sh): the first is what is published, the second has the dev dependencies       | first one                                                        |
| `__linked/` (ignored)                                                                                                                                                                                                  | Symlink to the sibling sandbox repo, restored from [\_\_linked.json](__linked.json)                                                                            | no                                                               |
| [lib/](lib/), [learning/](learning/), [monaco-codepen/](monaco-codepen/), [diff/](diff/), `composition/`, `noprettier/`                                                                                                | Leftovers / experiments, not part of the product                                                                                                               | no                                                               |

## 3. Architecture of the library

Three layers, each usable on its own. Every layer only talks to the one below it.

```
React wrapper      web-component/react.ts               <MonacoDiff>          props -> element properties / attributes
      |
Custom element     web-component/composite-monaco-diff.ts  <composite-monaco-diff>  attributes, properties, events, stash
      |
Engine             web-component/MonacoDiffManager.ts    MonacoDiffManager     Monaco loading, editor, models, languages
      |
Monaco (AMD, from CDN, global: window.monaco / require / define)
```

### Engine - [web-component/MonacoDiffManager.ts](web-component/MonacoDiffManager.ts)

- **Loading Monaco** (module-level state, shared by all editors on the page):
  [`MONACO_GENERATED`](web-component/MonacoDiffManager.ts#L38-L48) (CDN list, rewritten by `npm run monaco -- --skip`),
  [`configureMonaco()`](web-component/MonacoDiffManager.ts#L94-L133),
  [`hydrateCache()`](web-component/MonacoDiffManager.ts#L356-L399) (tries each source, 15 s timeout each),
  [`loadMonaco()`](web-component/MonacoDiffManager.ts#L259-L345), [`setMonacoTheme()`](web-component/MonacoDiffManager.ts#L401-L408).
- **Shadow DOM styles**: [`ensureMonacoStylesInShadowRoot()`](web-component/MonacoDiffManager.ts#L182-L226) copies Monaco's CSS into the shadow root.
- **Declarative content**: [`readDeclarativeDiffScripts()`](web-component/MonacoDiffManager.ts#L447-L499),
  [`readOffset()`](web-component/MonacoDiffManager.ts#L420-L436), [`normalizeDeclarativeText()`](web-component/MonacoDiffManager.ts#L438-L445)
  (uses [trimLeft.ts](web-component/trimLeft.ts)).
- **The class** [`MonacoDiffManager`](web-component/MonacoDiffManager.ts#L565-L868): constructor never throws; `_init()` is async and its
  failure rejects `whenReady()`. All setters work before ready (values are stored and used at creation).
  One language rule: [`_languageFor()`](web-component/MonacoDiffManager.ts#L663-L666) = per-side → shared → `javascript`.
  Read-only by default. `destroy()` is idempotent and safe while loading.

### Custom element - [web-component/composite-monaco-diff.ts](web-component/composite-monaco-diff.ts)

- Shadow root with one `.container`; `:host` is `display:block; width/height:100%; min-height:200px`.
- [`connectedCallback()`](web-component/composite-monaco-diff.ts#L154-L193) creates the manager (with `host: this` so the scripts are read),
  forwards `onChange` as a `change` event, turns a rejected init into an `error` event.
- [`disconnectedCallback()`](web-component/composite-monaco-diff.ts#L214-L235) defers the teardown by one microtask: a move keeps the editor,
  a real removal destroys it and puts texts + per-side languages into a **stash** that the next manager starts from.
- The same stash holds values set through properties before the first connect.
- `customElements.define` is guarded ([L322-L326](web-component/composite-monaco-diff.ts#L322-L326)).

### React wrapper - [web-component/react.ts](web-component/react.ts)

- `forwardRef` component; the ref is the element (`MonacoDiffElement`).
- `theme`, `language`, `editable` travel as attributes; `original`, `modified`, `originalLanguage`, `modifiedLanguage`
  are pushed to element properties in layout effects; `onChange` is a `change` listener.

### Helpers shipped in the package

- [CenterAndHeightResizer.ts](web-component/CenterAndHeightResizer.ts) `<center-and-height-resizer>` and
  [CenterResizer.ts](web-component/CenterResizer.ts) `<center-resizer>` - resizable parents used by the demos.
- [urlchange/urlchange.ts](web-component/urlchange/urlchange.ts) - URL ↔ state tracker (`modURLSearchParams`, `trackUrl`, `oneOf`, `listOf`),
  [urlchange/toolsURLSearchParams.ts](web-component/urlchange/toolsURLSearchParams.ts), [urlchange/instanceIds.ts](web-component/urlchange/instanceIds.ts).
- Demo-only (not published): [urlchange/demoWiring.ts](web-component/urlchange/demoWiring.ts), [urlchange/ChildSection.ts](web-component/urlchange/ChildSection.ts), `urlchange/index.ts`.

## 4. Build, artifacts and publishing

[build.sh](build.sh) does, in order:

1. `npm run monaco:skip` - sync the Monaco version / CDN list into the manager.
2. `tsc -p tsconfig.watch.json` - compile every `*.ts` **next to its source** (git-ignored `.js`). Demos and docs load these files.
3. `es.ts` - bundle [web-component/Module.ts](web-component/Module.ts) → `web-component/Module.js` (one file for CDN use).
4. `vite-project`: `npm run build` → `vite-project/dist/`.
5. [links.sh](links.sh) - `npm pack` and unpack into `node_modules/composite-monaco-diff` (root and vite-project).
6. `tsc -p tsconfig.build.json` → `dist/esm` + `dist/types`, then `node --check` on every emitted file.

The same element therefore exists in three physical forms:

| File                                                  | Made by | Used by                                                  |
| ----------------------------------------------------- | ------- | -------------------------------------------------------- |
| `web-component/composite-monaco-diff.js` (+ siblings) | step 2  | docs, demos, the "plain HTML" snippet (GitHub Pages URL) |
| `web-component/Module.js`                             | step 3  | CDN bundle, also in the npm tarball                      |
| `dist/esm/*.js` + `dist/types/*.d.ts`                 | step 6  | npm consumers                                            |

**What is public API of the npm package** is decided in one place: `"include"` of [tsconfig.build.json](tsconfig.build.json#L19-L27),
because [package.json `exports`](package.json#L36-L48) has the wildcard `"./*"` → `dist/esm/*.js` + `dist/types/*.d.ts`.
Current import paths:

| Import path                                                                                              | Source                                                             |
| -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `composite-monaco-diff`                                                                                  | [Module.ts](web-component/Module.ts) → element + manager           |
| `composite-monaco-diff/react`                                                                            | [react.ts](web-component/react.ts)                                 |
| `composite-monaco-diff/composite-monaco-diff`                                                            | [composite-monaco-diff.ts](web-component/composite-monaco-diff.ts) |
| `composite-monaco-diff/MonacoDiffManager`                                                                | [MonacoDiffManager.ts](web-component/MonacoDiffManager.ts)         |
| `composite-monaco-diff/trimLeft`                                                                         | [trimLeft.ts](web-component/trimLeft.ts) (default export)          |
| `composite-monaco-diff/CenterAndHeightResizer`, `/CenterResizer`                                         | resizers                                                           |
| `composite-monaco-diff/urlchange/urlchange`, `/urlchange/toolsURLSearchParams`, `/urlchange/instanceIds` | URL module                                                         |
| `composite-monaco-diff/web-component/Module.js`                                                          | the bundle                                                         |

The sandbox repo imports `/react`, `/composite-monaco-diff`, `/MonacoDiffManager`, `/CenterAndHeightResizer`,
`/urlchange/urlchange`, `/urlchange/toolsURLSearchParams` - do not remove or rename these.

Guards: [scripts/check-package.ts](scripts/check-package.ts) (shared fields of the two package files, exports targets, tarball whitelist).
Version in `package.json` is a placeholder (`0.0.1`); the real one is set by semantic-release ([release.config.js](release.config.js)).

Development loop: see [DEV.md](DEV.md) (`xx server`, `xx transpile`, `vite-project/dev.sh`, http://0.0.0.0:5699/vite-project/dist/).

## 5. Tests and CI

- **Unit** (`node --test "web-component/**/*.test.ts"`, after a build):
  [readDeclarativeDiffScripts.test.ts](web-component/readDeclarativeDiffScripts.test.ts), [trimLeft.parallel.test.ts](web-component/trimLeft.parallel.test.ts),
  [urlchange/urlchange.test.ts](web-component/urlchange/urlchange.test.ts), [urlchange/toolsURLSearchParams.test.ts](web-component/urlchange/toolsURLSearchParams.test.ts).
- **e2e** (Playwright, `**/*.e2e.ts`, run with `/bin/bash pw.sh`):
  [docs/examples.e2e.ts](docs/examples.e2e.ts), [manager/index.e2e.ts](web-component/manager/index.e2e.ts),
  [from-js/index.e2e.ts](web-component/web-component/from-js/index.e2e.ts), [from-scripts/index.e2e.ts](web-component/web-component/from-scripts/index.e2e.ts),
  [urlchange/index.e2e.ts](web-component/urlchange/index.e2e.ts), [vite-project/src/App.e2e.ts](vite-project/src/App.e2e.ts).
- **CI** [.github/workflows/tests.yml](.github/workflows/tests.yml): job `test` (install, "no localhost in docs" guard, build, unit tests,
  check-package, Playwright in docker, Pages artifact) → on `main`: `github-pages` deploy and `npm` (semantic-release).

## 6. Where the final API is described

"Source" = the code that defines the behaviour. Everything else is a description that has to be kept in step by hand.

### 6.1 Source of truth (code)

| What                                                                                                                                | Where                                                                                                                                                                     |
| ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Element: header doc (attributes, properties, events, lifecycle)                                                                     | [composite-monaco-diff.ts L1-L51](web-component/composite-monaco-diff.ts#L1-L51)                                                                                          |
| Element: exports `tagName`, `MONACO_THEMES`, `MonacoTheme`, `isMonacoTheme`                                                         | [L62-L72](web-component/composite-monaco-diff.ts#L62-L72)                                                                                                                 |
| Element: observed attributes `theme`, `language`, `editable`                                                                        | [L123-L125](web-component/composite-monaco-diff.ts#L123-L125), handling in [L195-L212](web-component/composite-monaco-diff.ts#L195-L212)                                  |
| Element: `whenReady()`, `getManager()`                                                                                              | [L237-L259](web-component/composite-monaco-diff.ts#L237-L259)                                                                                                             |
| Element: properties `original`, `modified`, `originalLanguage`, `modifiedLanguage`                                                  | [L261-L303](web-component/composite-monaco-diff.ts#L261-L303)                                                                                                             |
| Element: events `change` (bubbles), `error` (does not bubble)                                                                       | [L175-L187](web-component/composite-monaco-diff.ts#L175-L187)                                                                                                             |
| Declarative markup: `<script type="text/original                                                                                    | text/modified">`, `lang`, `data-offset`                                                                                                                                   | [MonacoDiffManager.ts L410-L499](web-component/MonacoDiffManager.ts#L410-L499) |
| Manager: header doc                                                                                                                 | [MonacoDiffManager.ts L1-L31](web-component/MonacoDiffManager.ts#L1-L31)                                                                                                  |
| Manager: `MonacoDiffManagerOptions`, `MonacoDiffReady`, `MonacoDiffContent`, `MonacoDiffChangeListener`, `MonacoDiffDestroyedError` | [L523-L561](web-component/MonacoDiffManager.ts#L523-L561)                                                                                                                 |
| Manager: public methods                                                                                                             | [L707-L847](web-component/MonacoDiffManager.ts#L707-L847)                                                                                                                 |
| Module functions: `configureMonaco`, `MonacoConfig`, `hydrateCache`, `setMonacoTheme`, `MONACO_GENERATED`                           | [L38-L48](web-component/MonacoDiffManager.ts#L38-L48), [L80-L133](web-component/MonacoDiffManager.ts#L80-L133), [L356-L408](web-component/MonacoDiffManager.ts#L356-L408) |
| **React wrapper: header doc**                                                                                                       | [react.ts L1-L23](web-component/react.ts#L1-L23)                                                                                                                          |
| **React wrapper: `MonacoDiffProps`**                                                                                                | [react.ts L31-L54](web-component/react.ts#L31-L54)                                                                                                                        |
| **React wrapper: component type (ref = `MonacoDiffElement`), prop → attribute/property mapping**                                    | [react.ts L56-L129](web-component/react.ts#L56-L129)                                                                                                                      |
| What `import "composite-monaco-diff"` exports                                                                                       | [Module.ts](web-component/Module.ts)                                                                                                                                      |
| Which files are importable at all                                                                                                   | [tsconfig.build.json L19-L27](tsconfig.build.json#L19-L27) + [package.json L36-L48](package.json#L36-L48)                                                                 |
| Generated type declarations (after a build)                                                                                         | `dist/types/composite-monaco-diff.d.ts`, `dist/types/MonacoDiffManager.d.ts`, `dist/types/react.d.ts`, `dist/types/Module.d.ts`                                           |

### 6.2 Descriptions for users

| Document                                                                                     | What it covers                                                                                                                                                                                                                                      | Up to date                     |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------ |
| [README.md L15-L106](README.md#L15-L106) (shown on npm)                                      | 3 usage modes, [attributes / props table L75-L83](README.md#L75-L83), [notes L85-L90](README.md#L85-L90), [Loading Monaco L92-L102](README.md#L92-L102), [Other exports L104-L106](README.md#L104-L106)                                             | yes                            |
| [docs/api.html L166-L505](docs/api.html#L166-L505) (published)                               | The 3-column table **Manager / Web component / React wrapper**, 12 rows: constructor, theme, language, per-side language, content, `data-offset`, editable/change, `whenReady`, `getManager`, `getEditor`/`getMonaco`, `destroy`, `configureMonaco` | yes, incomplete (section 8)    |
| [docs/api.html L509-L562](docs/api.html#L509-L562)                                           | "Guide & Setup" snippet + description of `<center-and-height-resizer>`                                                                                                                                                                              | one wrong sentence (section 8) |
| [docs/example1.html](docs/example1.html) … [example5.html](docs/example5.html)               | Runnable minimal examples (scripts, resizable parent, dark theme, single module script, content from JS)                                                                                                                                            | yes, covered by e2e            |
| [skills/monaco-editor-webcomponent/SKILL.md](skills/monaco-editor-webcomponent/SKILL.md)     | Compact skill for consumers: Load, HTML + attribute table, JavaScript, **React (props list at L146)**, TypeScript, self-hosting, other exports, troubleshooting                                                                                     | yes                            |
| [.agent/skills/composite-monaco-diff/SKILL.md](.agent/skills/composite-monaco-diff/SKILL.md) | Longer version of the same: attributes (L66), JavaScript API (L82), events (L112), `whenReady` (L126), lifecycle (L143), **React (L157)**, pitfalls, full example                                                                                   | yes                            |

### 6.3 Usage that works as living examples

| Where                                                                                              | Shows                                                                          |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| [vite-project/src/pages/MonacoDiffDemoAttr.tsx](vite-project/src/pages/MonacoDiffDemoAttr.tsx)     | React, declarative: everything as props                                        |
| [vite-project/src/pages/MonacoDiffDemo.tsx](vite-project/src/pages/MonacoDiffDemo.tsx)             | React, imperative: `ref.current.getManager()` and the manager setters          |
| [web-component/web-component/from-scripts/](web-component/web-component/from-scripts/)             | Element filled from `<script>` children                                        |
| [web-component/web-component/from-js/](web-component/web-component/from-js/)                       | Element filled from JavaScript                                                 |
| [web-component/manager/](web-component/manager/)                                                   | `MonacoDiffManager` without the element                                        |
| Sandbox repo (`__linked/…-sandbox`): `src/pages/CompositeExample.tsx`, `bundled/example1/index.ts` | The package consumed from npm (pinned `^1.0.2`, written against the older API) |

### 6.4 Documents that describe an API which does NOT exist

| Document                                             | Problem                                                                                                                                                                                                                                           |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [web-component/PLAN.md](web-component/PLAN.md)       | The original design proposal. Its API (`manager.left.set()`, `manager.right.lang()`, `manager.options()`, attributes `inline` and `read-only`, events `ready` / `languagechange`) was never built this way.                                       |
| [ANTIGRAVITY.md L134-L171](ANTIGRAVITY.md#L134-L171) | "Final Monaco Editor Web Component API" describes a `<monaco-editor src value lang wrap readonly tab-size>` element with an Ace editor inside - text from another project. The repository structure in the same file is also not this repository. |
| [NAVIGATOR.md](NAVIGATOR.md)                         | Only local links into `node_modules`; the first one points at `select-component`. Not an API description.                                                                                                                                         |

## 7. The API in one place

Summary of section 6.1. When this section and the code disagree, the code is right.

### `<composite-monaco-diff>`

| Kind               | Name                                                                                                                                                                          | Meaning                                                                                                                                                                                                                                                                                                                      |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| attribute          | `theme`                                                                                                                                                                       | Monaco theme name. Global for the page. Removing it changes nothing. Unknown name → one console warning.                                                                                                                                                                                                                     |
| attribute          | `language`                                                                                                                                                                    | Shared language. Default `javascript`.                                                                                                                                                                                                                                                                                       |
| attribute          | `editable`                                                                                                                                                                    | Boolean. Absent = read-only viewer. Present = modified side editable, `change` fires.                                                                                                                                                                                                                                        |
| children           | `<script type="text/original">`, `<script type="text/modified">`                                                                                                              | Both or none, direct children, read at connect, left in the DOM. Optional `lang` (per-side language) and `data-offset` (non-negative integer, default 0).                                                                                                                                                                    |
| property           | `original`, `modified`                                                                                                                                                        | `string`, get/set, usable before connect. A non-string throws.                                                                                                                                                                                                                                                               |
| property           | `originalLanguage`, `modifiedLanguage`                                                                                                                                        | `string \| undefined`; `undefined` = follow `language`.                                                                                                                                                                                                                                                                      |
| method             | `whenReady()`                                                                                                                                                                 | `Promise<{ monaco, editor, original, modified }>`. Pending while detached, rejects when init fails.                                                                                                                                                                                                                          |
| method             | `getManager()`                                                                                                                                                                | `MonacoDiffManager`. Throws when the element has no manager (not connected).                                                                                                                                                                                                                                                 |
| event              | `change`                                                                                                                                                                      | `detail: { original, modified }`. User edits only. Bubbles.                                                                                                                                                                                                                                                                  |
| event              | `error`                                                                                                                                                                       | `detail: { error }`. Init failed. Does not bubble.                                                                                                                                                                                                                                                                           |
| method             | `whenChangesReady()`, `getChanges()`                                                                                                                                          | Selective merge: the changes (hunks) of the current comparison, `{ id, index, status, kind, originalLines, modifiedLines, ...ILineChange line numbers }`.                                                                                                                                                                    |
| method             | `acceptChange(id)`, `rejectChange(id)`, `editChange(id, text)` (own text in place of a change, status `edited`), `acceptAllChanges()`, `rejectAllChanges()`, `resetChanges()` | Decisions. The two sides are never edited. A different `original` / `modified` starts a new comparison (new ids, all pending).                                                                                                                                                                                               |
| method / property  | `getResult()`, `result` (read-only)                                                                                                                                           | Original + accepted changes.                                                                                                                                                                                                                                                                                                 |
| attribute / method | `resolve`, `takeOriginal(id)`, `takeModified(id)`                                                                                                                             | Resolve mode: both sides editable, an arrow per difference on each side copies the block to the other side. Edits the texts (unlike accept / reject). Done when `original === modified`. Manager: `options.resolve`, `setResolveMode()`. Demo: [web-component/web-component/resolve/](web-component/web-component/resolve/). |
| event              | `changesupdate`, `changeresolve`, `resultchange`                                                                                                                              | `detail: { changes }`, `{ id, index, previousStatus, status, result, change }`, `{ result }`. Bubble.                                                                                                                                                                                                                        |
| static             | `MonacoDiffElement.tagName`                                                                                                                                                   | `"composite-monaco-diff"`                                                                                                                                                                                                                                                                                                    |

Precedence: explicit property / option → `<script>` content; per-side language → shared `language` → `javascript`.

### `MonacoDiffManager`

`new MonacoDiffManager(container, { host?, original?, modified?, language?, originalLanguage?, modifiedLanguage?, editorOptions? })`

`whenReady()`, `isDestroyed()`, `getEditor()`, `getMonaco()`, `setOriginal()`, `setModified()`, `getOriginal()`, `getModified()`,
`getContent()`, `setLanguage()`, `setOriginalLanguage()`, `setModifiedLanguage()`, `getLanguages()`, `setTheme()`, `setReadOnly()`,
`isReadOnly()`, `onChange(listener)` (returns unsubscribe), `destroy()`.

Selective merge (added after this file was first written; pure part: `splitLines()`, `lineChangesToDiffChanges()`, `mergeDiffChanges()`):
`whenChangesReady()`, `getChanges()`, `acceptChange(id)`, `rejectChange(id)`, `editChange(id, text)`, `acceptAllChanges()`, `rejectAllChanges()`,
`resetChanges()`, `getResult()`, `onDidUpdateChanges(listener)`, `onDidResolveChange(listener)`, `onDidChangeResult(listener)`.
Demos: [web-component/web-component/merge/](web-component/web-component/merge/), [vite-project/src/pages/MonacoDiffMergeDemo.tsx](vite-project/src/pages/MonacoDiffMergeDemo.tsx).
Tests: [web-component/mergeDiffChanges.test.ts](web-component/mergeDiffChanges.test.ts), [merge/index.e2e.ts](web-component/web-component/merge/index.e2e.ts).

Module level: `configureMonaco({ vs, timeoutMs })`, `setMonacoTheme(theme)`, `hydrateCache()`, `MONACO_GENERATED`, `DEFAULT_LANGUAGE`,
`readDeclarativeDiffScripts()`, `readOffset()`, `normalizeDeclarativeText()`, `SCRIPT_TYPE_ORIGINAL`, `SCRIPT_TYPE_MODIFIED`,
`MonacoDiffDestroyedError`.

### React wrapper `<MonacoDiff>` (`composite-monaco-diff/react`)

| Prop                                                   | Type                                        | Goes to the element as                                                    |
| ------------------------------------------------------ | ------------------------------------------- | ------------------------------------------------------------------------- |
| `theme`                                                | `string`                                    | attribute `theme`                                                         |
| `language`                                             | `string`                                    | attribute `language`                                                      |
| `editable`                                             | `boolean`                                   | attribute `editable=""` or absent                                         |
| `original`, `modified`                                 | `string`                                    | properties (only real strings are forwarded)                              |
| `originalLanguage`, `modifiedLanguage`                 | `string`                                    | properties                                                                |
| `onChange`                                             | `(content: { original, modified }) => void` | listener of `change` (only events of this element)                        |
| `onChangesUpdate`, `onChangeResolve`, `onResultChange` | `(event) => void`                           | listeners of `changesupdate`, `changeresolve`, `resultchange`             |
| `className`, `style`, `id`                             |                                             | passed through                                                            |
| `children`                                             | `ReactNode`                                 | rendered inside the element                                               |
| `ref`                                                  | `MonacoDiffElement`                         | the element itself: `ref.current.whenReady()`, `ref.current.getManager()` |

Exports: `MonacoDiff` (named and default), types `MonacoDiffProps`, `MonacoDiffElement`, `MonacoDiffContent`.

## 8. Review: where the descriptions disagree

Found while comparing the documents from section 6 with the code. Ordered by how much a reader is misled.

1. **[docs/api.html L560](docs/api.html#L560) says the resizer is "not part of the npm package".** It is: `CenterAndHeightResizer.ts` is in
   [tsconfig.build.json](tsconfig.build.json#L22), README lists it under "Other exports" and the sandbox imports it. Fix the sentence.
2. **`export * from "./trimLeft.js"` in [Module.ts L13](web-component/Module.ts#L13) exports nothing.** `trimLeft.ts` has only a default
   export and `export *` skips defaults (checked: `trimLeft` is absent from the export list of the built `web-component/Module.js`).
   Either add a named export in `trimLeft.ts` or delete the line. It is reachable today only as `composite-monaco-diff/trimLeft`.
3. **Two stale documents present another API as "final"**: [web-component/PLAN.md](web-component/PLAN.md) and
   [ANTIGRAVITY.md](ANTIGRAVITY.md) (section 6.4). They are the first hits when searching the repo for "API". Delete them or put a
   "historical, see README" line on top.
4. **Two skills describe the same component under two names** - `monaco-editor-webcomponent` ([skills/](skills/monaco-editor-webcomponent/SKILL.md))
   and `composite-monaco-diff` ([.agent/skills/](.agent/skills/composite-monaco-diff/SKILL.md)). Same content at two levels of detail, kept
   in step by hand. Decide which one is the source and generate or drop the other.
5. **Public exports documented nowhere outside the code**: manager methods `getContent()`, `isReadOnly()`, `isDestroyed()`
   (`getLanguages()` only in the `.agent` skill); `MONACO_THEMES`, `isMonacoTheme`, `MonacoTheme` (the sandbox uses them);
   `hydrateCache`, `MONACO_GENERATED`, `readOffset`, `readDeclarativeDiffScripts`; `CenterResizer`; `urlchange/instanceIds`.
   `setMonacoTheme` is only in api.html. Because of the wildcard export all of them are public - either document them or mark them
   internal.
6. **The React wrapper's props have no table in api.html.** The third column lists props row by row, but `className` / `style` / `id` /
   `children` and the exported types appear only in [react.ts](web-component/react.ts#L31-L54) and in the skills.
7. **`<MonacoDiff>` forwards unknown props** (`...rest` in [react.ts L58-L69](web-component/react.ts#L58-L69), [L121](web-component/react.ts#L121))
   while `MonacoDiffProps` allows only `className`, `style`, `id`. `data-*` / `aria-*` work at runtime but do not type-check. Minor;
   widen the type or say so.
8. **README "Other exports" ([L104-L106](README.md#L104-L106)) lists 3 of the 10 import paths** from section 4.
9. **The sandbox repo is behind**: it pins `composite-monaco-diff@^1.0.2` and its committed `bundled/example1/index.js` still contains the
   pre-rework code (mandatory `data-offset`, `"not connected"` errors). It is linked from [index.html](index.html) as "SIMPLEST REACT USE EXAMPLE".

## 9. State of SUGGESTED_CHANGES.md

[SUGGESTED_CHANGES.md](SUGGESTED_CHANGES.md) holds 26 findings and an [implementation status table](SUGGESTED_CHANGES.md#implementation-status).
The body of each finding still describes the code **before** the fixes (commit `310c29c`); the code read for this file matches the
"Done" column. Still open according to that table, and confirmed in the code:

| #   | Open part                                                                                                                                                                                            |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 17  | `/monaco/vs` is still the last entry of [`MONACO_GENERATED`](web-component/MonacoDiffManager.ts#L38-L48) (works only when served from the domain root).                                              |
| 19  | Demo pages still live inside `web-component/` (`manager/`, `web-component/`, `urlchange/index.*`); moving them changes public Pages URLs.                                                            |
| 24  | Resizer handles have no keyboard resizing.                                                                                                                                                           |
| 25  | Unrouted experiment pages remain in `vite-project/src/pages/` (`UrlSerialiser.tsx`, `createUrlObject.tsx`, `createUseQueryParams.tsx`, `params/ModURLSearchParamsComponent.tsx`); `.env` is tracked. |
| -   | Known, left as is: `lib/cacheTemplate.parallel.test.ts` fails (missing `lib/templates/`); Monaco logs `Canceled` when an editor is disposed during a diff computation.                               |

Not re-run for this file: build, unit tests and Playwright. This document is based on reading the code only.
