/**
 * Dashboard (../index.html): the table of the demos from the registry (./demos.ts), the list of skills,
 * and the open tab kept in the url (?t=1) with queryParams.
 *
 * Loaded as ./home.js: this file compiled by `tsc -p tsconfig.watch.json` (build.sh / xx transpile).
 */
import { createQueryParams } from "./queryparams/core/queryParams.js";
import { createLocationStore } from "./queryparams/core/locationStore.js";

// tabs: https://github.com/stopsopa/tabs (copied to demo/tabs)
import vanillaTabs from "./tabs/vanilla-tabs.esm.js";

import { copyText } from "./copy.js";
import { demos, github } from "./demos.js";
import { techIcon, techNames } from "./techIcons.js";

import type { Tech } from "./techIcons.js";

const th = (msg: string) => new Error(`demo/home.ts error: ${msg}`);

function find<T extends Element>(selector: string): T {
  const element = document.querySelector<T>(selector);
  if (!element) {
    throw th(`Missing element >${selector}<`);
  }
  return element;
}

// ─── table of the demos ──────────────────────────────────────────────────────

/** where the pages of a flavour are, relative to index.html */
const pages: Record<Tech, (slug: string) => string> = {
  react: (slug) => `./vite-project/dist/react/${slug}.html`,
  vanilla: (slug) => `./demo/vanilla/${slug}.html`,
};

const labels: Record<Tech, string> = { react: "React", vanilla: "Native JS" };

document.querySelectorAll<HTMLElement>("#demos th[data-tech]").forEach((cell) => {
  const tech = cell.dataset["tech"] as Tech;
  cell.innerHTML = `<span class="th">${techIcon(tech)} ${labels[tech]}</span>`;
});

find<HTMLElement>("#demos tbody").innerHTML = demos
  .map(
    (demo, i) => `
<tr>
  <td><strong>${i + 1}. ${demo.title}</strong><small>${demo.summary}</small></td>
  ${(["react", "vanilla"] as const)
    .map(
      (tech) =>
        `<td><a href="${pages[tech](demo.slug)}" class="gcp-css" data-testid="${tech}-${demo.slug}" title="${demo.title} - ${techNames[tech]}">${labels[tech]}</a></td>`,
    )
    .join("")}
</tr>`,
  )
  .join("");

// ─── skills ──────────────────────────────────────────────────────────────────

/** what "npx skills add" takes: owner/repository on GitHub */
const repository = "stopsopa/monaco-editor-webcomponent";

type Skill = {
  /** name of the skill = name of its directory in skills/ */
  name: string;
  tech: Tech;
  /** html */
  description: string;
};

const skills: Skill[] = [
  {
    name: "monaco-wc-vanilla",
    tech: "vanilla",
    description:
      "Plain HTML / JavaScript: the <code>&lt;composite-monaco-diff&gt;</code> element loaded with one script tag, no build step.",
  },
  {
    name: "monaco-wc-react",
    tech: "react",
    description: "React: the <code>&lt;MonacoDiff&gt;</code> component from <code>composite-monaco-diff/react</code>.",
  },
];

const copyIcon = `<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`;

/** read-only input with a text to copy (selected on focus) + a button copying it to the clipboard */
const copy = (value: string, label: string, testid: string, className = "", before = "") =>
  `<div class="copy ${className}">${before}<input type="text" readonly value="${value}" size="${value.length}" aria-label="${label}" data-testid="${testid}" /><button type="button" data-copy="${value}" title="copy: ${value}" aria-label="copy ${label}" data-testid="${testid}-copy">${copyIcon}</button></div>`;

const list = find<HTMLElement>("#skills");

list.innerHTML = skills
  .map(
    ({ name, tech, description }) => `
<section class="skill" data-testid="skill-${name}">
  ${copy(name, "name of the skill", `skill-name-${name}`, "skill-name", techIcon(tech))}
  <p>${description}</p>
  ${copy(`npx skills add ${repository} -s ${name} -a claude-code universal -y`, "command installing the skill", `skill-install-${name}`, "install")}
  <p class="github gcp-css">GitHub:
    <a href="${github}/tree/main/skills/${name}" target="_blank">skills/${name}/</a>
    <a href="${github}/blob/main/skills/${name}/SKILL.md" target="_blank">SKILL.md</a>
  </p>
</section>`,
  )
  .concat(
    `
<section class="skill" data-testid="skill-all">
  <p>Both skills in one go, no questions:</p>
  ${copy(`npx skills add ${repository} -a claude-code universal --all -y`, "command installing both skills", "skill-install-all", "install")}
  <p class="github gcp-css">GitHub:
    <a href="${github}" target="_blank" data-testid="skill-repository">${repository}</a>
    <a href="${github}/tree/main/skills" target="_blank">skills/</a>
  </p>
</section>`,
  )
  .join("");

// text to copy: all of it selected on focus / click
list.addEventListener("focusin", (event) => {
  const input = event.target as HTMLElement;
  if (input.matches(".copy input")) (input as HTMLInputElement).select();
});

// copy button: "copied" in a tooltip above the pressed button, one tooltip for all of them
const copied = find<HTMLElement>("#copied");
let hideCopied: ReturnType<typeof setTimeout> | undefined;

list.addEventListener("click", async (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>(".copy button");
  if (!button) return;
  await copyText(button.dataset["copy"] ?? "");
  const { left, top, width } = button.getBoundingClientRect();
  copied.style.left = `${left + width / 2}px`;
  copied.style.top = `${top - 6}px`;
  clearTimeout(hideCopied);
  copied.hidePopover(); // shown at another button: show again
  copied.showPopover();
  hideCopied = setTimeout(() => copied.hidePopover(), 1200);
});

// ─── the open tab is in the url ──────────────────────────────────────────────

const TABS = 3;

const store = createLocationStore(
  createQueryParams({
    // checkbox "Install globally (-g)" of the tab "Skills"
    global: {
      default: false,
      key: "g",
      encode: (value) => (value ? "1" : "0"),
      decode: (value) => value === "1",
    },
    tab: {
      default: 0,
      key: "t",
      history: "push", // the back button of the browser returns to the previous tab
      encode: (value) => String(value),
      // the url is user input: only an existing tab
      decode: (value) => {
        const index = Number(value);
        return Number.isInteger(index) && index >= 0 && index < TABS ? index : 0;
      },
    },
  }),
);

const tabs = find<HTMLElement>("#tabs");

// First enable the tabs, then listen to them: enabling activates the first tab and announces it with
// "vanilla-tabs:change" (index 0). Heard by the listener below it would write t=0 (the default) to the url,
// which removes ?t=1 of a link / reload before render() reads it.
vanillaTabs.autoenable();

// user opened a tab -> url
tabs.addEventListener("vanilla-tabs:change", (event) => {
  const { parent, index } = (event as CustomEvent<{ parent: Element; index: number }>).detail;
  if (parent === tabs) {
    store.setParam("tab", index);
  }
});

// url -> tab (page load, back / forward)
const render = () => vanillaTabs.activeByIndex(tabs, store.getParams().tab);

store.subscribe(render);
render();

// ─── skills: "Install globally (-g)" ─────────────────────────────────────────

const globalCheckbox = find<HTMLInputElement>("#skill-global");

/** every install command: with or without -g at its end, in the input and in what its button copies */
function renderGlobal() {
  const { global } = store.getParams();
  globalCheckbox.checked = global;
  list.querySelectorAll<HTMLElement>(".copy.install").forEach((box) => {
    const input = box.querySelector<HTMLInputElement>("input");
    const button = box.querySelector<HTMLButtonElement>("button");
    if (!input || !button) return;
    const command = (input.dataset["command"] ??= input.value) + (global ? " -g" : "");
    input.value = command;
    input.size = command.length;
    button.dataset["copy"] = command;
    button.title = `copy: ${command}`;
  });
}

globalCheckbox.addEventListener("change", () => store.setParam("global", globalCheckbox.checked));

store.subscribe(renderGlobal);
renderGlobal();
