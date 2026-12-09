import fs from "node:fs";
import { fileURLToPath } from "node:url";

import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

/**
 * Vite builds the React flavour of the demos, multi page: every demo is a real html file (react/<slug>.html),
 * so a link with a query string survives a reload also on GitHub Pages. No router.
 *
 *   react/<slug>.html     one per demo, they differ only in <html data-demo="slug">; found here on their own
 *   src/demo/main.tsx     the one entry of all of them
 *   index.html            list of the pages, for the dev server only (the dashboard is ../index.html)
 *
 * The native JS flavour (../demo/vanilla) and the dashboard (../index.html) are NOT processed by Vite: they
 * are served as they are by ../server.ts (and by GitHub Pages).
 */
const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const reactPages = fs
  .readdirSync(here("./react"))
  .filter((name) => name.endsWith(".html"))
  .map((name) => `react/${name}`);

/** HOST / PORT of ../server.ts from ../.env: the dev server of Vite sends there what it does not have itself */
function serverOrigin(): string {
  const env = fs.readFileSync(here("../.env"), "utf8");
  const read = (name: string, fallback: string) =>
    new RegExp(`^${name}=(\\S+)`, "m").exec(env)?.[1].replace(/^["']|["']$/g, "") ?? fallback;
  return `http://${read("HOST", "0.0.0.0")}:${read("PORT", "8089")}`;
}

export default defineConfig({
  base: "./",
  plugins: [react()],
  resolve: {
    // files outside of this directory (../web-component, ../demo) import "react" too: one copy, the one from here
    dedupe: ["react", "react-dom"],
    alias: [
      // The examples import the package the way a project does ("composite-monaco-diff/react"), and get the
      // sources of this repository. Also in ./tsconfig.app.json ("paths").
      { find: /^composite-monaco-diff\/(.+)$/, replacement: `${here("../web-component")}/$1.ts` },
    ],
  },
  server: {
    fs: {
      // ../web-component, ../demo, ../gcp-css.css
      allow: [here("..")],
    },
    // `npm run dev`: the links to the dashboard and to the native JS flavour work when ../server.ts is running
    proxy: Object.fromEntries(
      [
        "/demo",
        "/web-component",
        "/docs",
        "/vite-project",
        "/gcp-css.css",
        "/floating-label-pattern.css",
        "/monaco",
      ].map((path) => [path, serverOrigin()]),
    ),
  },
  optimizeDeps: {
    entries: reactPages,
  },
  build: {
    rollupOptions: {
      input: ["index.html", ...reactPages],
    },
  },
});
