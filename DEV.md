# launch for development

```bash
# terminal 1
xx server

# terminal 2
xx transpile

# ocassionally run
xx typecheck

# terminal 3
cd vite-project
/bin/bash dev.sh
  # when any changes done beyond vite-project/
  # then stop and run again /bin/bash dev.sh


```

urls

```
# the dashboard: the only entry point, it leads to every demo in both flavours
http://0.0.0.0:8089/index.html

```

# demos

Every demo exists in two flavours which do the same thing, and each page links to the other one.
The list (order, titles, texts, controls) is one registry for the dashboard and both flavours: `demo/demos.ts`.

| what             | where                                                                                    |
| ---------------- | ---------------------------------------------------------------------------------------- |
| dashboard        | `index.html` + `demo/home.ts`                                                            |
| native JS demo   | `demo/vanilla/<slug>.html` (shell: `demo/vanilla/page.ts`)                               |
| ... its example  | `demo/vanilla/examples/<slug>.htm` + `<slug>.js` (plain JavaScript, run and shown as is) |
| React demo       | `vite-project/react/<slug>.html` (shell: `vite-project/src/demo/Page.tsx`)               |
| ... its example  | `vite-project/src/demo/examples/<slug>.tsx` (rendered and shown as is)                   |
| state in the url | `demo/urlState.ts` (queryParams: open tab, value of every control)                       |
| styles           | `gcp-css.css` (controls, buttons, links), `demo/demo.css` (layout), `demo/tabs/` (tabs)  |
| tests            | `demo/demos.e2e.ts` (every test runs against both flavours)                              |

To add a demo: an entry in `demo/demos.ts`, the example files of both flavours, and a copy of an existing pair
of html files with another `<html data-demo="slug">`.

The native JS pages are served as they are (`xx transpile` compiles `demo/*.ts`), the React pages have to be
built (`cd vite-project && npm run build`) to be reachable from the dashboard. `npm run dev` in `vite-project`
serves the React pages with HMR and sends the links to the native JS pages to the server from terminal 1.

The pages under `web-component/*/index.html` and `docs/example*.html` are not demos any more: they are what
the e2e tests of the component run against.

# to run tests

```
/bin/bash pw.sh
# that will run server, run build, run playwright tests and stop server

# go see
xx playwright
# for more sophisticated ways to run tests

```

# unit tests

```
# after a build (or `xx transpile`) - the tests import compiled .js siblings
CONCURRENCY=10 node --test "web-component/**/*.test.ts"
```

# checks before publishing

```
/bin/bash build.sh
node scripts/check-package.ts
# package.json vs package.dev.json shared fields, exports targets exist (wildcard: .js and .d.ts sets match), tarball whitelist
```

# what is published to npm

Only what `tsconfig.build.json` compiles (`dist/esm`, `dist/types`) plus `web-component/Module.js` (the bundle for CDN use).
`package.json` "exports" uses a wildcard (`"./*"` → `dist/esm/*.js` + `dist/types/*.d.ts`), so every file in `dist` is
importable as `composite-monaco-diff/<path>` and is public API. What lands in `dist` is decided by "include" in
`tsconfig.build.json` - add a file there to publish it, nothing to change in `package.json`. Demo pages are never published.
The package is ESM only.
