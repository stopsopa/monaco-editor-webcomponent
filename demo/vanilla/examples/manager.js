// with a bundler: import { MonacoDiffManager } from "composite-monaco-diff/MonacoDiffManager";
import { MonacoDiffManager } from "../../../web-component/MonacoDiffManager.js";

const original = `const config = {
  name: "demo",
  version: "1.0.0",
};`;

const modified = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`;

const language = document.getElementById("language");

const manager = new MonacoDiffManager(document.getElementById("container"), {
  original,
  modified,
  language: language.value,
});

// methods in place of attributes and properties. They can be called before the editor is ready
language.addEventListener("change", () => manager.setLanguage(language.value));

// the same promise as el.whenReady() of the custom element: { monaco, editor, original, modified }
await manager.whenReady();

// when the container goes away: manager.destroy();
