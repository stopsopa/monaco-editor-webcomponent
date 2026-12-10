# Demo pages

How the dashboard and the demo pages of this repository are built and how they work.

- Entry point: [index.html](index.html) (the dashboard). Locally: `http://0.0.0.0:8089/index.html`, published:
  https://stopsopa.github.io/monaco-editor-webcomponent/
- Every demo exists in **two flavours which do exactly the same thing**: native JS (plain HTML + ES modules, no
  bundler) and React. Each page links to the same demo in the other flavour, in both directions.
- The code shown on a page is the code which runs on it.
- The open tab and the value of every control are kept in the url, so a reload or a shared link opens the page in
  the same state, and so does the link to the other flavour.

## 1. Map of the files

```
index.html                              dashboard
gcp-css.css                             styles of controls, buttons, links (copy of the gcp-css skill)

demo/
  demos.ts                              REGISTRY: order, titles, texts and controls of all demos
  urlState.ts                           what is kept in the url (configs for queryParams)
  techIcons.ts                          icons of the two flavours (JS / React)
  demo.css                              layout of the dashboard and of the demo pages
  home.ts                               script of the dashboard
  demos.e2e.ts                          Playwright tests, every test runs against both flavours
  queryparams/core/*.js, *.d.ts         copy of the queryparams skill for the plain html pages
  tabs/vanilla-tabs.css, .esm.js        copy of the vanilla-tabs skill
  vanilla/
    page.ts                             SHELL of every native JS demo page
    <slug>.html                         one per demo, they differ only in <html data-demo="slug">
    examples/<slug>.htm                 markup of the example
    examples/<slug>.js                  script of the example (plain JavaScript, not compiled)

vite-project/
  vite.config.ts                        multi page build, alias of the package, dev proxy
  index.html + src/demo/list.ts         list of the React pages, for the dev server of Vite only
  react/<slug>.html                     one per demo, they differ only in <html data-demo="slug">
  src/demo/
    main.tsx                            the one entry of all React pages
    current.ts                          demo of the current page + the hooks for its url state
    Page.tsx                            SHELL of every React demo page
    examples/<slug>.tsx                 the example: one component
    tabs/Tabs.tsx                       copy of the vanilla-tabs skill (React mode)
    custom-elements.d.ts                JSX type of <ace-editor>
  src/queryparams/core/*.ts, react/*.ts copy of the queryparams skill for React
```

Generated, not in git: `demo/demos.js`, `demo/home.js`, `demo/techIcons.js`, `demo/urlState.js`,
`demo/vanilla/page.js` (the `.ts` files compiled next to their source by `tsc -p tsconfig.watch.json`) and
`vite-project/dist/`.

## 2. The registry: `demo/demos.ts`

One array, `demos`, is the single source for the dashboard and for both shells. An entry:

| Field     | Meaning                                                                                         |
| --------- | ----------------------------------------------------------------------------------------------- |
| `slug`    | name of the files of the demo                                                                   |
| `title`   | shown in the dashboard and in the header of the page, with the number of the demo               |
| `summary` | one sentence under the title in the dashboard                                                   |
| `intro`   | html above the example (inside `<alert-box>`), the same in both flavours                        |
| `knobs`   | controls above the example (see below)                                                          |
| `script`  | `false`: the native JS example has no `.js` file (only demo 1)                                  |
| `element` | `false`: the example does not use `<composite-monaco-diff>` (demo 10)                           |
| `styled`  | `false`: the example is not inside a `gcp-css` area (demo 10: Monaco is in the light DOM there) |

The order of the array is the order of the dashboard and of the previous / next links.

### Knobs

A knob is a control rendered **by the shell** above the example, the same in both flavours: `select`, `range`
or `checkbox`, with a `name`, a url `key`, a `label` and a `default`.

|           | How the example gets the value                                                          |
| --------- | --------------------------------------------------------------------------------------- |
| native JS | the control is an element with `id = name`: `document.getElementById("language").value` |
| React     | a prop of the example with that name: `function Options({ language, theme })`           |

The example knows nothing about the url. The shell keeps every knob in the url under its `key`.

## 3. The demos

| #   | slug         | Title                                     | Knobs (url key)                       | What it shows                                                                     |
| --- | ------------ | ----------------------------------------- | ------------------------------------- | --------------------------------------------------------------------------------- |
| 1   | `basic`      | Show a diff                               | -                                     | two texts, read-only; `<script type="text/original\|modified">` / two props       |
| 2   | `texts`      | Texts from JavaScript                     | `sample` (`s`)                        | `el.original` / `el.modified` / `language` replaced at any time                   |
| 3   | `options`    | Language and theme                        | `language` (`l`), `theme` (`th`)      | the two attributes / props changed while the editor runs                          |
| 4   | `size`       | Size: the parent decides                  | `width` (`w`), `height` (`h`)         | only the parent is resized, the editor follows                                    |
| 5   | `editable`   | Editable: the change event                | `editable` (`e`)                      | typing in the right side, `change` / `onChange`, counter + current text           |
| 6   | `resolve`    | Resolve mode                              | -                                     | `resolve`, status, outcome, buttons pressing the arrows (`takeOriginal/Modified`) |
| 7   | `merge`      | Selective merge                           | -                                     | accept / reject / own text per change, bulk buttons, `result`                     |
| 8   | `monaco-api` | The whole Monaco API                      | `inline` (`in`)                       | `whenReady()`: an option, `goToDiff()`, a cursor event of Monaco                  |
| 9   | `url-state`  | Many editors, state in the url            | - (the example writes the url itself) | editors added / removed, language and typed text of each in the url               |
| 10  | `manager`    | Without the custom element                | `language` (`l`)                      | `MonacoDiffManager` in a plain div, `setLanguage()`, `destroy()`                  |
| 11  | `script-tag` | A closing script tag in the text: data-lt | -                                     | `data-lt` + `&lt;/script>` in the markup, `</script>` through the properties      |

Demo 9 is the only example which uses queryParams itself, because the url is its subject:
`i=1,2` (which editors exist, default `[1]`), `l-N` (language of editor N), `m-N` (text of editor N, compressed
with lz-string, `fastChanging`). A damaged `m-N` is detected by encoding the decoded text again and comparing.

## 4. The dashboard: `index.html` + `demo/home.ts`

- Three tabs (vanilla-tabs): **Demos**, **Skills**, **More**.
- Demos: the rows of the table are rendered by `home.ts` from the registry. Links:
  React `./vite-project/dist/react/<slug>.html`, native JS `./demo/vanilla/<slug>.html`.
- Skills: `monaco-wc-vanilla` and `monaco-wc-react`, name + install command in read-only inputs with copy buttons
  (a `popover="manual"` tooltip says "copied").
  The checkbox "Install globally (-g)" adds `-g` at the end of every install command (input and copy button), kept
  in the url: `?g=1`.
- More: API reference, npm, repository, sandbox.
- The open tab is in the url: `?t=1`, `?t=2` (`history: "push"`, so the back button returns to the previous tab).

## 5. Native JS flavour

### The html page: `demo/vanilla/<slug>.html`

Identical for all demos except `<html data-demo="slug">` and the title. It loads:

- `gcp-css.css`, `demo/tabs/vanilla-tabs.css`, `demo/demo.css`,
- the component of this repository: `../../web-component/composite-monaco-diff.js` (not on `manager.html`),
- `<ace-editor>` with the **noconflict** build of Ace (the regular build defines a global `require` which stops
  the AMD loader of Monaco),
- `<alert-box>` (alert-webcomponent skill): the intro of the demo is shown in it, as a note,
- `./page.js` (the shell) into `<div id="page">`.

### The shell: `demo/vanilla/page.ts`

In this order:

1. finds the demo in the registry by `data-demo`,
2. fetches `examples/<slug>.htm` and `examples/<slug>.js` **as text**,
3. renders the header, the intro (in `<alert-box type="note">`), the tabs "Demo" / "Code" and the knobs (in gcp-css wrappers),
4. fills the `<ace-editor>` of the "Code" tab (see "Code tab" below),
5. sets every knob control from the url,
6. injects the markup of the example (`innerHTML` of `#example`),
7. enables the tabs and opens the one from the url,
8. `import()`s `examples/<slug>.js`, so the script starts with the markup and the controls already in the page,
   in the state of the url,
9. sets `<html data-ready="true">`.

Knobs and the url: a change of a control (`input` / `change`) is written with `store.setParam()`. When the url
changes on its own (back / forward) the shell sets the control and dispatches `input` and `change`, so the
example hears it the way it hears the user.

### The example: `examples/<slug>.htm` + `examples/<slug>.js`

- Plain html and plain JavaScript, no classes, no test ids, no knowledge of the shell.
- The script reads the knobs by id, registers its listeners and applies the initial value once
  (`language.addEventListener("change", apply); apply();`).
- Imports use paths of this repository (`../../../web-component/...`, `../../queryparams/...`).

### Code tab

`standalone()` in `page.ts` puts the two files of the example together into **one complete html page**:

```
<!doctype html> ... <head> script tag of the component from the published site </head>
<body>
  plain html of the knobs (label + select / range / checkbox, with the default value)
  examples/<slug>.htm
  <script type="module"> examples/<slug>.js </script>
</body>
```

The only changes of the text: `../../../web-component/` becomes
`https://stopsopa.github.io/monaco-editor-webcomponent/web-component/` and `../../queryparams/` becomes
`./queryparams/`. Lines which begin inside a template literal are not indented (the spaces would become a part of
the text).

## 6. React flavour

### Build: `vite-project/vite.config.ts`

- Multi page: every `react/*.html` is an input (found with `readdirSync`), so every demo is a real html file and a
  link with a query string survives a reload on GitHub Pages. No router.
- Alias `composite-monaco-diff/<path>` -> `../web-component/<path>.ts` (also `paths` in `tsconfig.app.json`): the
  examples import the package the way a project does and run the sources of this repository.
- Dev server (`npm run dev`): `/demo`, `/web-component`, `/docs`, `/vite-project`, `/gcp-css.css`... are proxied
  to `server.ts` (HOST / PORT from `../.env`), so the links to the native JS flavour work when it is running.

### Entry: `src/demo/main.tsx` and `src/demo/current.ts`

- `current.ts` finds the demo by `<html data-demo>` and creates the two hooks at module level (a hook factory is
  never called inside a component): `usePage` (open tab) and `useKnobs` (the knobs of this demo).
- `main.tsx` loads `examples/<slug>.tsx` twice with `import.meta.glob`: as a component and as text (`?raw`).
- Strict mode is off by default: `?strict` in the url or `enableStrictMode()` / `disableStrictMode()` in the
  console.

### The shell: `src/demo/Page.tsx`

The same header, intro (also in `<alert-box>`, loaded by `react/<slug>.html`), knobs and tabs as the native JS shell,
as React components. The knobs are controlled
inputs bound to `useKnobs()`, and their values are spread as props: `<Example {...values} />`.
The "Code" tab shows the text of `examples/<slug>.tsx` in a read-only `<ace-editor lang="tsx">`.

### The example: `src/demo/examples/<slug>.tsx`

One default-exported component, self-contained (its texts are in the file), with the knobs as props. It imports
`MonacoDiff` from `composite-monaco-diff/react` (demo 10: `MonacoDiffManager` from
`composite-monaco-diff/MonacoDiffManager`).

## 7. Navigation

The header of every demo page, the same in both flavours:

| Link                                      | Target                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------- |
| reset                                     | the same page without its query string: every state back to its default |
| up ..                                     | the dashboard                                                           |
| the same in React / the same in native JS | the same demo in the other flavour **with the current query string**    |
| source                                    | the file of the example on GitHub                                       |
| previous / next                           | the neighbouring demos of the registry, in the same flavour             |

Paths between the flavours: native JS -> `../../vite-project/dist/react/<slug>.html`, React ->
`../../../demo/vanilla/<slug>.html`. Both shells use the same url configs (`demo/urlState.ts`) and both flavours
of demo 9 use the same keys, which is why the other page opens in the same state.

## 8. State in the url (queryParams)

| Key               | Where                 | Meaning                                              |
| ----------------- | --------------------- | ---------------------------------------------------- |
| `t`               | dashboard, demo pages | open tab (`history: "push"`); demo pages: `1` = Code |
| `g`               | dashboard             | skills: install globally, `1` = on                   |
| `s`               | demo 2                | sample: `config` (default), `sum`, `json`            |
| `l`               | demos 3, 10           | language                                             |
| `th`              | demo 3                | theme                                                |
| `w`, `h`          | demo 4                | width in %, height in px (`fastChanging`: sliders)   |
| `e`               | demo 5                | editable: `0` = off (default on)                     |
| `in`              | demo 8                | inline view: `1` = on                                |
| `i`, `l-N`, `m-N` | demo 9                | editors, language and compressed text of editor N    |

Rules which come from the library: a value equal to its default is not in the url; every `decode` validates (the
url is user input) and falls back to the default; keys are written in the order of the config.

## 9. Styling

- `gcp-css.css`: `class="gcp-css"` on links which look like buttons (`secondary` for the quiet variant), knobs in
  `.input-wrapper` / `.checkbox-wrapper`, and on the example area, so plain `<button>` elements of the examples
  are styled without any class in the code shown. Demo 10 opts out (`styled: false`).
- `demo/demo.css`: layout only (header, intro, knobs, example area, dashboard table, skills).
- `demo/tabs/vanilla-tabs.css`: tabs of both flavours.

## 10. Adding a demo

1. Add an entry to `demos` in `demo/demos.ts` (its position is its number).
2. Native JS: copy `demo/vanilla/basic.html` to `<slug>.html`, change `data-demo` and the title; write
   `demo/vanilla/examples/<slug>.htm` and `<slug>.js`.
3. React: copy `vite-project/react/basic.html` to `<slug>.html`, change `data-demo` and the title; write
   `vite-project/src/demo/examples/<slug>.tsx`.
4. Add the slug to `SLUGS` in `demo/demos.e2e.ts` and a test of what the demo does.

## 11. Running and testing

```bash
xx dev                                       # server.ts, prints the link to the dashboard
./node_modules/.bin/tsc -p tsconfig.watch.json   # demo/*.ts -> .js   (or: xx transpile)
(cd vite-project && npm run build)           # React pages -> vite-project/dist  (needed for the dashboard links)
/bin/bash build.sh                           # everything

NODE_API_PROTOCOL=http NODE_API_HOST=0.0.0.0 NODE_API_PORT=8089 /bin/bash playwright.sh -- demo/demos.e2e.ts
```

`demo/demos.e2e.ts` covers: the dashboard (every link answers 200, tab in the url), and for each flavour: every
page renders an editor and shows its code, the link to the other flavour carries the state and leads back,
previous / next, and the behaviour of each demo (knobs reach the editor and the url, broken url values fall back
to defaults).

## 12. Not demos

`web-component/*/index.html` (`from-scripts`, `from-js`, `merge`, `resolve`, `manager`, `urlchange`) and
`docs/example*.html` are not linked from the dashboard: the e2e tests of the component itself run against them.
