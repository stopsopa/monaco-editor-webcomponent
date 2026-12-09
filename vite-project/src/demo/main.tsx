import { StrictMode } from "react";
import type { ComponentType } from "react";
import { createRoot } from "react-dom/client";

import "../../../gcp-css.css";
import "../../../demo/tabs/vanilla-tabs.css";
import "../../../demo/demo.css";

import { demo } from "./current.ts";
import Page from "./Page.tsx";

import type { KnobValue } from "../../../demo/demos.js";

/**
 * One entry for all React demo pages (react/<slug>.html): <html data-demo="slug"> says which one.
 * The example is loaded twice: as a component and as text (?raw) - what you read is what runs.
 *
 * No router: every demo is a separate html page and queryParams subscribes components to the url on its own.
 *
 * Strict mode: add ?strict to the url or run enableStrictMode() / disableStrictMode() in the console.
 */
declare global {
  interface Window {
    enableStrictMode: () => void;
    disableStrictMode: () => void;
  }
}

window.enableStrictMode = () => {
  localStorage.setItem("strict", "true");
  window.location.reload();
};

window.disableStrictMode = () => {
  localStorage.removeItem("strict");
  window.location.reload();
};

const components = import.meta.glob<{ default: ComponentType<Record<string, KnobValue>> }>("./examples/*.tsx");

const sources = import.meta.glob<string>("./examples/*.tsx", { query: "?raw", import: "default" });

const file = `./examples/${demo.slug}.tsx`;

if (!components[file]) {
  throw new Error(`vite-project/src/demo/main.tsx error: missing ${file}`);
}

const [{ default: Example }, source] = await Promise.all([components[file](), sources[file]()]);

document.title = `${demo.title} (React)`;

const page = <Page Example={Example} source={source} />;

const strict = new URLSearchParams(window.location.search).has("strict") || localStorage.getItem("strict") === "true";

console.log(`React Strict Mode is ${strict ? "ON" : "OFF"} - enableStrictMode() / disableStrictMode() to toggle`);

createRoot(document.getElementById("root")!).render(strict ? <StrictMode>{page}</StrictMode> : page);
