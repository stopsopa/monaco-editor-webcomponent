/**
 * Registry of the demos: the order (from the simplest to the most advanced), titles, texts and controls.
 * One source for the dashboard (../index.html, ./home.ts) and for both flavours of every demo:
 *
 *   native JS   demo/vanilla/<slug>.html            shell: demo/vanilla/page.ts
 *               demo/vanilla/examples/<slug>.htm    markup of the example, injected to the page and shown as it is
 *               demo/vanilla/examples/<slug>.js     script of the example, plain JavaScript, run and shown as it is
 *
 *   React       vite-project/react/<slug>.html      shell: vite-project/src/demo/Page.tsx
 *               vite-project/src/demo/examples/<slug>.tsx   component, rendered and shown as it is
 *
 * Adding a demo: an entry here + the files above (copy an existing pair of html files, they differ only
 * in <html data-demo="slug">). The React html files are found by vite.config.ts on their own.
 *
 * Imported by the native JS pages as ./demos.js (this file compiled by tsc -p tsconfig.watch.json) and
 * by the React pages through Vite, so: only relative imports with the .js extension, no dependencies.
 */

/**
 * A control above the example, the same in both flavours. Its value is kept in the url (./urlState.ts).
 *   native JS: an element with id = name, the script of the example reads it (document.getElementById)
 *   React:     a prop of the example with that name
 */
export type Knob =
  | { type: "select"; name: string; key: string; label: string; values: readonly string[]; default: string }
  | {
      type: "range";
      name: string;
      key: string;
      label: string;
      min: number;
      max: number;
      step: number;
      default: number;
      unit: string;
    }
  | { type: "checkbox"; name: string; key: string; label: string; default: boolean };

export type KnobValue = string | number | boolean;

export type Demo = {
  /** name of the files of the demo */
  slug: string;
  title: string;
  /** one sentence for the dashboard */
  summary: string;
  /** html, above the example in both flavours */
  intro: string;
  knobs?: Knob[];
  /** false: the example has no script (native JS flavour: no examples/<slug>.js) */
  script?: boolean;
  /** false: the example does not use <composite-monaco-diff>, its page does not have to load it */
  element?: boolean;
  /**
   * false: the example is not inside a "gcp-css" area. For an editor mounted in the light DOM
   * (MonacoDiffManager), where the styles of the page would reach the elements of Monaco.
   */
  styled?: boolean;
};

export const github = "https://github.com/stopsopa/monaco-editor-webcomponent";

/** where the built repository is published (GitHub Pages): files of the package can be loaded from here */
export const site = "https://stopsopa.github.io/monaco-editor-webcomponent";

export const sourceUrl = (path: string) => `${github}/blob/main/${path}`;

export const LANGUAGES = ["javascript", "typescript", "json", "css", "html", "python", "plaintext"] as const;

export const THEMES = ["vs", "vs-dark", "hc-black", "hc-light"] as const;

const language: Knob = {
  type: "select",
  name: "language",
  key: "l",
  label: "Language",
  values: LANGUAGES,
  default: "javascript",
};

export const demos: Demo[] = [
  {
    slug: "basic",
    title: "Show a diff",
    summary: "Two texts side by side, read-only. No JavaScript in the native flavour, two props in React.",
    intro: `<p>The smallest use: the original text on the left, the modified one on the right. The editor is a
      read-only viewer. It fills its parent, so <strong>the parent decides the size</strong> (without a height
      of the parent the editor is 200px tall).</p>
      <p>Monaco itself is never loaded by you: the component downloads it from a CDN when the first editor is
      created.</p>`,
    script: false,
  },
  {
    slug: "texts",
    title: "Texts from JavaScript",
    summary: "Replace both texts and the language at any time, with no waiting for the editor.",
    intro: `<p>Texts usually come from code: a response of a server, two versions of a file. Set them with the
      properties <code>original</code> / <code>modified</code> (React: props). It works at any time, also
      before Monaco is loaded: the values are kept and shown when the editor is ready.</p>
      <p>Choose another sample: the same editor shows other texts in another language.</p>`,
    knobs: [
      {
        type: "select",
        name: "sample",
        key: "s",
        label: "Sample",
        values: ["config", "sum", "json"],
        default: "config",
      },
    ],
  },
  {
    slug: "options",
    title: "Language and theme",
    summary: "Syntax highlighting of both sides and the theme of Monaco, changed while the editor is running.",
    intro: `<p><code>language</code> is the syntax highlighting of both sides (an id of Monaco:
      <code>typescript</code>, <code>json</code>, <code>python</code>... not <code>ts</code>, <code>py</code>).
      <code>theme</code> is one of <code>vs</code>, <code>vs-dark</code>, <code>hc-black</code>,
      <code>hc-light</code>.</p>
      <p>Mind that the theme is <strong>one per page</strong>: Monaco changes every editor on the page, so do
      not set it per editor.</p>`,
    knobs: [language, { type: "select", name: "theme", key: "th", label: "Theme", values: THEMES, default: "vs" }],
  },
  {
    slug: "size",
    title: "Size: the parent decides",
    summary: "The editor always fills its parent and follows it when the parent is resized.",
    intro: `<p>The component has no size of its own: it is <code>width: 100%; height: 100%</code> of its parent
      and it lays the editor out again whenever the parent changes. Resize the parent the way you resize
      anything else: CSS, a flex / grid layout, a splitter.</p>`,
    knobs: [
      { type: "range", name: "width", key: "w", label: "Width", min: 30, max: 100, step: 5, default: 100, unit: "%" },
      {
        type: "range",
        name: "height",
        key: "h",
        label: "Height",
        min: 150,
        max: 600,
        step: 10,
        default: 300,
        unit: "px",
      },
    ],
  },
  {
    slug: "editable",
    title: "Editable: the change event",
    summary: "Let the user type in the right side and receive every change.",
    intro: `<p>With <code>editable</code> the right (modified) side can be typed in and every edit of the user is
      reported: the <code>change</code> event (React: <code>onChange</code>) with both texts. Setting a text
      from code does not fire it, like in a native textarea.</p>
      <p>Type in the right side, then switch <code>editable</code> off: the editor is a viewer again.</p>`,
    knobs: [{ type: "checkbox", name: "editable", key: "e", label: "editable", default: true }],
  },
  {
    slug: "resolve",
    title: "Resolve mode",
    summary: "Both sides editable, an arrow per difference on each side. Done when both sides are the same.",
    intro: `<p>One attribute, <code>resolve</code>, and the diff editor itself is the tool: for every difference
      the <strong>&rarr;</strong> in the margin of the left side copies the left block to the right side, the
      <strong>&larr;</strong> in the margin of the right side copies the right block to the left side, and both
      sides can be typed in. Ctrl/Cmd+Z undoes an arrow like any other edit.</p>
      <p>The arrows need no code. The code of this example only watches (how many differences are left) and
      shows how to press the arrows from your own buttons.</p>`,
  },
  {
    slug: "merge",
    title: "Selective merge",
    summary: "Accept or reject single changes and get the merged text, without touching the two sides.",
    intro: `<p>Here the editor only <em>shows</em> the differences. The list below it is a UI of this example,
      built on the merge API: every change can be accepted (taken from the modified side), rejected (the
      original stays) or replaced with your own text, in any order. Neither side of the editor is edited by
      that: the merged text is a third string, <code>result</code>.</p>`,
  },
  {
    slug: "monaco-api",
    title: "The whole Monaco API",
    summary: "whenReady() gives the diff editor, the two text models and the monaco namespace.",
    intro: `<p>Everything the component does not expose itself is one promise away:
      <code>whenReady()</code> resolves with <code>{ monaco, editor, original, modified }</code>, where
      <code>editor</code> is the diff editor of Monaco and <code>original</code> / <code>modified</code> are its
      text models. Options, navigation, cursor, decorations, commands: use them as in any Monaco project.</p>`,
    knobs: [{ type: "checkbox", name: "inline", key: "in", label: "inline view (one column)", default: false }],
  },
  {
    slug: "url-state",
    title: "Many editors, state in the url",
    summary: "Any number of editors on a page, each with its language and its edited text kept in the url.",
    intro: `<p>Several independent editors, added and removed at runtime. All of the state is in the query string:
      which editors exist (<code>i=1,2</code>), the language of each (<code>l-2=json</code>) and the text typed
      into each, compressed (<code>m-2=...</code>). Reload the page or send the link: it opens in the same
      state.</p>
      <p>The url is handled by <a href="https://github.com/stopsopa/queryParams" target="_blank">queryParams</a>:
      a config says how every value is written and read, the editors only follow it.</p>`,
  },
  {
    slug: "manager",
    title: "Without the custom element",
    summary: "MonacoDiffManager: the engine of the component, mounted in a plain div.",
    intro: `<p><code>MonacoDiffManager</code> is the class behind <code>&lt;composite-monaco-diff&gt;</code>. Use it
      directly when a custom element (and its shadow DOM) is not wanted: give it a container which has a
      height, and call <code>destroy()</code> when the container goes away. It has the same features as methods:
      <code>setOriginal()</code>, <code>setLanguage()</code>, <code>onChange()</code>,
      <code>whenReady()</code>...</p>`,
    knobs: [language],
    element: false,
    styled: false,
  },
  {
    slug: "script-tag",
    title: "A closing script tag in the text: data-lt",
    summary: "What the texts in the markup cannot contain, and the two ways to show such a text.",
    intro: `<p>In the native flavour the texts can be in the markup, in two <code>&lt;script&gt;</code> children.
      Such a text cannot contain <code>&lt;/script&gt;</code>: the browser ends the script there. Two ways
      out:</p>
      <p><code>data-lt</code> on the script: write <code>&amp;lt;/script&gt;</code>, every
      <code>&amp;lt;</code> of that script is shown as <code>&lt;</code> (without the attribute nothing is
      decoded). Or set the text from JavaScript, with the properties <code>original</code> /
      <code>modified</code>.</p>
      <p>React has no such limit: props are strings.</p>`,
  },
];
