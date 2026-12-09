Copy of the `queryparams` skill (https://github.com/stopsopa/queryParams) for the plain html pages:
`core/*.js` + `core/*.d.ts`, generated files, never edit them.

Used by `demo/home.ts` (dashboard) and `demo/vanilla/page.ts` (native JS demos) to keep the open tab and the
values of the controls in the url. What is kept under which key: `demo/urlState.ts`.

The React demos have the TypeScript sources of the same library: `vite-project/src/queryparams/`.
