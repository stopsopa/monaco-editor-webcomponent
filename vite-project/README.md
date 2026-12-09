# React flavour of the demos

Multi page Vite project: every demo is a real html file (`react/<slug>.html`), one entry for all of them
(`src/demo/main.tsx`), no router. The example of a demo is one component, `src/demo/examples/<slug>.tsx`,
rendered and shown as source on its page.

The dashboard of the project (both flavours) is `../index.html`; the list of the demos is `../demo/demos.ts`.
See "demos" in `../DEV.md`.

```bash
npm run build   # dist/, served by ../server.ts under /vite-project/dist/
npm run dev     # dev server with HMR, / lists the React pages
```

The examples import `composite-monaco-diff/react` the way a project does; here it is an alias to the sources
in `../web-component` (`vite.config.ts`, `tsconfig.app.json`).
