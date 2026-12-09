/**
 * Shell of every native JS demo page (demo/vanilla/<slug>.html, which one: <html data-demo="slug">).
 * No bundler, no framework: loaded as ./page.js (this file compiled by `tsc -p tsconfig.watch.json`).
 *
 * It renders what is common: header with the navigation (dashboard, the same demo in React, previous /
 * next demo), the text of the demo and its controls from the registry (../demos.ts), two tabs
 * ("Demo", "Code"). Then it injects the example:
 *
 *   ./examples/<slug>.htm   markup, set as innerHTML of the example area
 *   ./examples/<slug>.js    plain JavaScript, imported once after the markup and the controls are in the page
 *
 * The tab "Code" shows a complete html page put together from exactly these two files (standalone()), so
 * what you read is what runs.
 *
 * State in the url (queryParams, ../urlState.ts): the open tab and the value of every control. The controls
 * are plain elements with id = name of the knob: the script of an example reads them and listens to
 * "change" / "input" and knows nothing about the url. When the url changes on its own (back / forward) this
 * file sets the control and dispatches these two events.
 */
import { createQueryParams } from "../queryparams/core/queryParams.js";
import { createLocationStore, onLocationChange } from "../queryparams/core/locationStore.js";

// tabs: https://github.com/stopsopa/tabs (copied to demo/tabs)
import vanillaTabs from "../tabs/vanilla-tabs.esm.js";

import { demos, site, sourceUrl } from "../demos.js";
import { knobsConfig, pageConfig } from "../urlState.js";
import { techIcon } from "../techIcons.js";

import type { Demo, Knob, KnobValue } from "../demos.js";

const th = (msg: string) => new Error(`demo/vanilla/page.ts error: ${msg}`);

function find<T extends Element>(selector: string, root: ParentNode = document): T {
  const element = root.querySelector<T>(selector);
  if (!element) {
    throw th(`Missing element >${selector}<`);
  }
  return element;
}

const slug = document.documentElement.dataset["demo"];
const found = demos.find((demo) => demo.slug === slug);

if (!found) {
  throw th(`unknown demo >${slug}<, see ../demos.ts`);
}

const demo: Demo = found;
const index = demos.indexOf(demo);
const prev = demos[index - 1];
const next = demos[index + 1];
const knobs = demo.knobs ?? [];

document.title = `${demo.title} (native JS)`;

async function text(url: string): Promise<string> {
  const response = await fetch(url);
  if (!response.ok) {
    throw th(`fetch ${url}: status ${response.status}`);
  }
  return response.text();
}

const [htm, js] = await Promise.all([
  text(`./examples/${demo.slug}.htm`),
  demo.script === false ? "" : text(`./examples/${demo.slug}.js`),
]);

// ─── controls ────────────────────────────────────────────────────────────────

const rangeLabel = (knob: Extract<Knob, { type: "range" }>, value: KnobValue) => `${knob.label}: ${value}${knob.unit}`;

/** a control as it is on this page: in the wrappers of gcp-css */
function knobHtml(knob: Knob): string {
  const testid = `data-testid="knob-${knob.name}"`;

  if (knob.type === "select") {
    return `<div class="input-wrapper">
  <select id="${knob.name}" ${testid}>${knob.values.map((value) => `<option value="${value}">${value}</option>`).join("")}</select>
  <label for="${knob.name}">${knob.label}</label>
</div>`;
  }

  if (knob.type === "range") {
    return `<div class="knob-range">
  <label for="${knob.name}" data-range-label="${knob.name}"></label>
  <input type="range" id="${knob.name}" min="${knob.min}" max="${knob.max}" step="${knob.step}" ${testid} />
</div>`;
  }

  return `<div class="checkbox-wrapper">
  <input type="checkbox" id="${knob.name}" ${testid} />
  <label for="${knob.name}">${knob.label}</label>
</div>`;
}

/** the same control as plain html with its default value: what a reader copies ("Code" tab) */
function knobPlainHtml(knob: Knob): string {
  if (knob.type === "select") {
    return [
      `<label for="${knob.name}">${knob.label}</label>`,
      `<select id="${knob.name}">`,
      ...knob.values.map(
        (value) => `  <option value="${value}"${value === knob.default ? " selected" : ""}>${value}</option>`,
      ),
      `</select>`,
    ].join("\n");
  }

  if (knob.type === "range") {
    return [
      `<label for="${knob.name}">${knob.label} (${knob.unit})</label>`,
      `<input type="range" id="${knob.name}" min="${knob.min}" max="${knob.max}" step="${knob.step}" value="${knob.default}" />`,
    ].join("\n");
  }

  return [
    `<input type="checkbox" id="${knob.name}"${knob.default ? " checked" : ""} />`,
    `<label for="${knob.name}">${knob.label}</label>`,
  ].join("\n");
}

// ─── code shown in the "Code" tab ────────────────────────────────────────────

/**
 * Indents a piece of code. Lines which begin inside a template literal (`...`) are left as they are: there
 * the spaces would become a part of the text. (Backticks are only counted, which is enough for the examples.)
 */
function indent(code: string, spaces: number): string {
  let inTemplate = false;

  return code
    .trim()
    .split("\n")
    .map((line) => {
      const result = inTemplate || !line.trim() ? line : " ".repeat(spaces) + line;
      if ((line.match(/`/g) ?? []).length % 2 === 1) inTemplate = !inTemplate;
      return result;
    })
    .join("\n");
}

/**
 * The two files of the example as one html page which works when saved anywhere. The only change of
 * their text: paths inside this repository are replaced with what a reader has to use.
 */
function standalone(): string {
  const publish = (code: string) =>
    code
      // files of the package: from where the built repository is published
      .replaceAll("../../../web-component/", `${site}/web-component/`)
      // the queryParams library: copied next to the page of the reader
      .replaceAll("../../queryparams/", "./queryparams/");

  const head =
    demo.element === false
      ? ""
      : `
    <script
      type="module"
      src="${site}/web-component/composite-monaco-diff.js"
    ></script>`;

  const controls = knobs.length ? `${indent(knobs.map(knobPlainHtml).join("\n\n"), 4)}\n\n` : "";

  const script = js.trim()
    ? `

    <script type="module">
${indent(publish(js), 6)}
    </script>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />${head}
  </head>
  <body>
${controls}${indent(publish(htm), 4)}${script}
  </body>
</html>
`;
}

// ─── the page ────────────────────────────────────────────────────────────────

find<HTMLElement>("#page").innerHTML = `
<nav class="nav">
  ${techIcon("vanilla")}
  <h1>${index + 1}. ${demo.title}</h1>
  <span class="flavour">native JS</span>
  <a href="./${demo.slug}.html" class="gcp-css" data-testid="reset" title="this page without its query string: every state back to its default">reset</a>
  <a href="../../index.html" class="gcp-css secondary" data-testid="up">up ..</a>
  <a class="gcp-css secondary" id="other-flavour" data-testid="other-flavour">the same in React</a>
  <a href="${sourceUrl(`demo/vanilla/examples/${demo.slug}.${demo.script === false ? "htm" : "js"}`)}" class="gcp-css secondary" target="_blank">source</a>
  <span class="spacer"></span>
  ${prev ? `<a href="./${prev.slug}.html" class="gcp-css secondary" data-testid="prev">&larr; ${index}. ${prev.title}</a>` : ""}
  ${next ? `<a href="./${next.slug}.html" class="gcp-css secondary" data-testid="next">${index + 2}. ${next.title} &rarr;</a>` : ""}
</nav>
<alert-box type="note" class="intro gcp-css">${demo.intro}</alert-box>
<div data-vanilla-tabs id="tabs">
  <div data-buttons>
    <span data-testid="tab-demo">Demo</span>
    <span data-testid="tab-code">Code</span>
  </div>
  <div data-tabs>
    <div>
      ${knobs.length ? `<form class="knobs gcp-css" id="knobs">${knobs.map(knobHtml).join("\n")}</form>` : ""}
      <div class="example${demo.styled === false ? "" : " gcp-css"}" id="example"></div>
    </div>
    <div class="code">
      <p class="cue gcp-css">
        A complete page: save it as an html file and open it. It is put together from the two files which run on
        this page:
        <a href="${sourceUrl(`demo/vanilla/examples/${demo.slug}.htm`)}" target="_blank">${demo.slug}.htm</a>${
          demo.script === false
            ? ""
            : ` and <a href="${sourceUrl(`demo/vanilla/examples/${demo.slug}.js`)}" target="_blank">${demo.slug}.js</a>`
        }.
      </p>
      <ace-editor lang="html" readonly id="code" data-testid="code"></ace-editor>
    </div>
  </div>
</div>`;

// <ace-editor>: assigning .value is safe at any time, also before Ace is loaded
find<HTMLElement & { value: string }>("#code").value = standalone();

// link to the other flavour: with the current query string, so the other page opens in the same state
const otherFlavour = find<HTMLAnchorElement>("#other-flavour");
const renderOtherFlavour = () => {
  otherFlavour.href = `../../vite-project/dist/react/${demo.slug}.html${window.location.search}`;
};
onLocationChange(renderOtherFlavour);
renderOtherFlavour();

// ─── controls <-> url ────────────────────────────────────────────────────────

const control = (knob: Knob) => find<HTMLInputElement | HTMLSelectElement>(`#knobs #${knob.name}`);

function readControl(knob: Knob): KnobValue {
  const element = control(knob);
  if (knob.type === "checkbox") return (element as HTMLInputElement).checked;
  if (knob.type === "range") return Number(element.value);
  return element.value;
}

/** returns true when the control had another value */
function writeControl(knob: Knob, value: KnobValue): boolean {
  const element = control(knob);

  if (knob.type === "range") {
    find<HTMLElement>(`[data-range-label="${knob.name}"]`).textContent = rangeLabel(knob, value);
  }

  if (knob.type === "checkbox") {
    const input = element as HTMLInputElement;
    if (input.checked === value) return false;
    input.checked = Boolean(value);
    return true;
  }

  if (element.value === String(value)) return false;
  element.value = String(value);
  return true;
}

if (knobs.length) {
  const store = createLocationStore(createQueryParams(knobsConfig(knobs)));

  // url -> controls. Before the script of the example runs: it starts with the state of the link
  for (const knob of knobs) {
    writeControl(knob, store.getParams()[knob.name] as KnobValue);
  }

  // user -> url
  for (const knob of knobs) {
    const write = () => {
      const value = readControl(knob);
      writeControl(knob, value); // label of a slider
      store.setParam(knob.name, value);
    };
    control(knob).addEventListener("input", write);
    control(knob).addEventListener("change", write);
  }

  // url changed on its own (back / forward) -> controls -> the example, the way it hears the user
  store.subscribe((params) => {
    for (const knob of knobs) {
      if (writeControl(knob, params[knob.name] as KnobValue)) {
        control(knob).dispatchEvent(new Event("input", { bubbles: true }));
        control(knob).dispatchEvent(new Event("change", { bubbles: true }));
      }
    }
  });
}

// ─── the example ─────────────────────────────────────────────────────────────

find<HTMLElement>("#example").innerHTML = htm;

// ─── the open tab is in the url ──────────────────────────────────────────────

const page = createLocationStore(createQueryParams(pageConfig));

const tabs = find<HTMLElement>("#tabs");

// First enable the tabs, then listen to them: enabling activates the first tab and announces it with
// "vanilla-tabs:change" (index 0). Heard by the listener below it would write t=0 (the default) to the url,
// which removes ?t=1 of a link / reload before renderTab() reads it.
vanillaTabs.autoenable();

tabs.addEventListener("vanilla-tabs:change", (event) => {
  const { parent, index } = (event as CustomEvent<{ parent: Element; index: number }>).detail;
  if (parent === tabs) {
    page.setParam("tab", index);
  }
});

const renderTab = () => vanillaTabs.activeByIndex(tabs, page.getParams().tab);

page.subscribe(renderTab);
renderTab();

// Last: the markup and the controls are in the page, in the state of the url
if (demo.script !== false) {
  await import(`./examples/${demo.slug}.js`);
}

document.documentElement.dataset["ready"] = "true";
