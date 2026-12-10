/**
 * Monaco diff editor manager — the engine behind `<composite-monaco-diff>`.
 *
 * Purpose:
 *   - loads Monaco once per page through its AMD loader (CDN list below, with fallback + timeout),
 *   - mounts one side-by-side diff editor into a container (also inside a shadow root),
 *   - owns the two text models, their languages, the theme and the read-only state.
 *
 * Usage (run in a browser, any directory — it only needs a sized container):
 *
 *   import { MonacoDiffManager, configureMonaco } from "./MonacoDiffManager.js";
 *
 *   // optional, must happen before the first editor is created:
 *   configureMonaco({ vs: "https://my.cdn/monaco-editor@0.55.1/min/vs" });
 *
 *   const mgr = new MonacoDiffManager(container, { original: "a", modified: "b", language: "javascript" });
 *   const { editor, monaco, original, modified } = await mgr.whenReady();
 *   mgr.setLanguage("typescript");      // both sides, unless a per-side language is set
 *   mgr.setModifiedLanguage("json");    // per-side language always wins over the shared one
 *   mgr.setOriginal("new text");        // safe before ready - queued
 *   mgr.destroy();
 *
 * Selective merge (accept / reject individual changes of the diff, see "Selective merge" below in this file):
 *
 *   const changes = await mgr.whenChangesReady();   // [{ id, index, status: "pending", kind, ...lines }]
 *   mgr.acceptChange(changes[0].id);                // take this change from `modified`
 *   mgr.rejectChange(changes[1].id);                // keep `original` here
 *   mgr.editChange(changes[2].id, "own text");      // neither side: put this text in place of the change
 *   mgr.getResult();                                // original + accepted changes, a plain string
 *   mgr.onDidChangeResult(({ result }) => {});      // also: onDidResolveChange(), onDidUpdateChanges()
 *
 * Resolve mode (work on the two texts themselves until they are the same, see "Resolve mode" below):
 *
 *   const mgr = new MonacoDiffManager(container, { original, modified, resolve: true });
 *   // both sides can be typed in; every difference has an arrow on each side:
 *   //   ->  (original side)   copy the original block to the modified side   = mgr.takeOriginal(id)
 *   //   <-  (modified side)   copy the modified block to the original side   = mgr.takeModified(id)
 *   mgr.onChange(({ original, modified }) => { if (original === modified) { ...resolved } });
 *
 * Important:
 *   - Every setter is safe to call before `whenReady()` resolves: the value is stored and used when
 *     the editor is created.
 *   - The editor is read-only by default (it is a diff *viewer*). Pass `editorOptions: { readOnly: false }`
 *     or call `setReadOnly(false)` to allow editing of the modified side, and subscribe with `onChange()`.
 *   - Monaco's theme is global: `setTheme()` re-themes every Monaco editor on the page.
 *   - `destroy()` before ready makes `whenReady()` reject with `MonacoDiffDestroyedError`.
 *   - The `// autogenerate` block is rewritten by: npm run monaco -- --skip
 */

import type * as Monaco from "monaco-editor";
import trimLeft from "./trimLeft.js";

const th = (msg: string) => new Error(`web-component/MonacoDiffManager.ts error: ${msg}`);

// autogenerate v
export const MONACO_GENERATED = {
  "version": "0.55.1",
  "vs": [
    "https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs",
    "https://unpkg.com/monaco-editor@0.55.1/min/vs",
    "https://cdnjs.cloudflare.com/ajax/libs/monaco-editor/0.55.1/min/vs",
    "/monaco/vs"
  ]
} as const;
// autogenerate ^

export type MonacoGenerated = typeof MONACO_GENERATED;

type AmdRequire = {
  config: (cfg: { paths: Record<string, string> }) => void;
  (deps: string[], cb: () => void, errCb?: (err: unknown) => void): void;
};

type MonacoWindow = Window & {
  require?: unknown;
  define?: unknown;
  monaco?: typeof Monaco;
};

/** How long one source may take (loader + editor.main) before the next one is tried. */
const DEFAULT_LOAD_TIMEOUT_MS = 15_000;

/** How long we wait for Monaco's stylesheet inside a shadow root before giving up on it (editor still mounts). */
const STYLESHEET_TIMEOUT_MS = 10_000;

let cachedMonaco: typeof Monaco | null = null;
/** Base URL Monaco was loaded from *by this module*. Stays null when the page already had `window.monaco`. */
let cachedVsBase: string | null = null;
let loadingPromise: Promise<typeof Monaco> | null = null;

let configuredVs: string[] | null = null;
let configuredTimeoutMs: number = DEFAULT_LOAD_TIMEOUT_MS;

/** `<script src=".../loader.js">` added by this module, kept only until Monaco is loaded. */
let injectedLoaderScript: HTMLScriptElement | null = null;

export type MonacoConfig = {
  /**
   * Base URL(s) of Monaco's `min/vs` directory, tried in order.
   * Example: "https://cdn.jsdelivr.net/npm/monaco-editor@0.55.1/min/vs" or "/assets/monaco/vs" (self-hosted).
   */
  vs?: string | readonly string[];
  /** Per-source timeout in milliseconds. Default 15000. */
  timeoutMs?: number;
};

function effectiveVs(): readonly string[] {
  return configuredVs ?? MONACO_GENERATED.vs;
}

/**
 * Overrides where Monaco is loaded from (self-hosting, air-gapped environments, pinning a version).
 * Must be called before the first editor is created. Calling it later with a different `vs` throws,
 * because Monaco can be loaded only once per page.
 */
export function configureMonaco(config: MonacoConfig): void {
  if (config.timeoutMs !== undefined) {
    if (!(config.timeoutMs > 0)) {
      throw th(`configureMonaco(): timeoutMs must be a positive number, got >${config.timeoutMs}<`);
    }
    configuredTimeoutMs = config.timeoutMs;
  }

  if (config.vs === undefined) {
    return;
  }

  const list = (typeof config.vs === "string" ? [config.vs] : Array.from(config.vs)).map((vs) => {
    if (typeof vs !== "string" || !vs.trim()) {
      throw th(`configureMonaco(): every 'vs' entry must be a non-empty string, got >${String(vs)}<`);
    }
    return vs.trim().replace(/\/+$/, "");
  });

  if (list.length === 0) {
    throw th(`configureMonaco(): 'vs' must contain at least one url`);
  }

  if (loadingPromise || cachedMonaco) {
    if (JSON.stringify(list) !== JSON.stringify(effectiveVs())) {
      throw th(
        `configureMonaco(): Monaco already started loading from >${effectiveVs().join(", ")}<, ` +
          `call configureMonaco() before the first editor is created`,
      );
    }
    return;
  }

  configuredVs = list;
}

/** Monaco AMD injects editor CSS into `document`; shadow roots need their own copy. */
const MONACO_VS_STYLESHEET = /\/vs\/(base|editor|platform)/;

/**
 * Marker on `<link rel="stylesheet">` nodes we inject into a shadow root.
 * Purpose: tag “our” Monaco CSS copies so we do not insert duplicates on reconnect
 * or second editor in the same shadow tree. Usage: set on each cloned/created link
 * before append; `ensureMonacoStylesInShadowRoot` bails out if one is already present.
 */
const MONACO_SHADOW_STYLES_ATTR = "data-monaco-shadow-styles";

/**
 * Waits until a CSS file linked in the page has finished loading (or is already loaded).
 * Never rejects: a missing stylesheet must not prevent the editor from mounting, so a failure
 * or a timeout is only reported with console.warn.
 */
function loadStylesheetLink(link: HTMLLinkElement): Promise<void> {
  if (link.sheet) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    const timer = setTimeout(() => {
      console.warn(`web-component/MonacoDiffManager.ts: Monaco stylesheet still not loaded, continuing: ${link.href}`);
      resolve();
    }, STYLESHEET_TIMEOUT_MS);

    link.addEventListener(
      "load",
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
    link.addEventListener(
      "error",
      () => {
        clearTimeout(timer);
        console.warn(`web-component/MonacoDiffManager.ts: failed to load Monaco stylesheet: ${link.href}`);
        resolve();
      },
      { once: true },
    );
  });
}

/**
 * Puts Monaco’s CSS inside the web component’s shadow DOM so the editor looks correct
 * there (normal page CSS does not reach inside a shadow root).
 *
 * Each injected stylesheet is marked with {@link MONACO_SHADOW_STYLES_ATTR} so this
 * runs only once per shadow root.
 */
async function ensureMonacoStylesInShadowRoot(container: HTMLElement): Promise<void> {
  const root = container.getRootNode();
  if (!(root instanceof ShadowRoot)) {
    return;
  }

  if (root.querySelector(`[${MONACO_SHADOW_STYLES_ATTR}]`)) {
    return;
  }

  const documentLinks = Array.from(document.querySelectorAll<HTMLLinkElement>("link[rel='stylesheet']")).filter(
    (link) => {
      const href = link.getAttribute("href") ?? "";
      return MONACO_VS_STYLESHEET.test(href);
    },
  );

  const loads: Promise<void>[] = [];

  for (const documentLink of documentLinks) {
    const clone = documentLink.cloneNode(true) as HTMLLinkElement;
    clone.setAttribute(MONACO_SHADOW_STYLES_ATTR, "");
    loads.push(loadStylesheetLink(clone));
    root.insertBefore(clone, root.firstChild);
  }

  // Only when this module loaded Monaco itself do we know which base (and version) the CSS belongs to.
  if (documentLinks.length === 0 && cachedVsBase) {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = `${cachedVsBase}/editor/editor.main.css`;
    link.setAttribute(MONACO_SHADOW_STYLES_ATTR, "");
    loads.push(loadStylesheetLink(link));
    root.insertBefore(link, root.firstChild);
  }

  await Promise.all(loads);
}

function isAmdRequire(value: unknown): value is AmdRequire {
  return typeof value === "function" && typeof (value as { config?: unknown }).config === "function";
}

/**
 * Cleans up after a failed attempt so the next source gets a fair try.
 *
 * - The loader script itself did not load: remove our <script> tag, the next source injects its own.
 * - The loader is there but a module failed (editor.main blocked, 404, timeout): the loader cannot be
 *   loaded a second time (it declares top-level `const`s), so it is kept and only asked to forget what
 *   it knows (`require.reset()`), otherwise it would never request the failed module again.
 */
function resetLoaderAfterFailure(): void {
  const amdRequire = (window as unknown as MonacoWindow).require;

  if (isAmdRequire(amdRequire)) {
    const reset = (amdRequire as unknown as { reset?: unknown }).reset;
    if (typeof reset === "function") {
      try {
        reset.call(amdRequire);
      } catch {
        // a loader without a working reset(): nothing more we can do, the next source is tried anyway
      }
    }
    return;
  }

  injectedLoaderScript?.remove();
  injectedLoaderScript = null;
}

/**
 * Downloads and starts Monaco from a given base URL (CDN or self-hosted `.../vs`),
 * using the same loader script the official samples use.
 *
 * Resolves with `vsBase: null` when Monaco was already on the page and nothing had to be loaded.
 */
function loadMonaco(vsBase: string, timeoutMs: number): Promise<{ monaco: typeof Monaco; vsBase: string | null }> {
  return new Promise((resolve, reject) => {
    const win = window as unknown as MonacoWindow;

    let settled = false;

    const timer = setTimeout(() => {
      fail(th(`timed out after ${timeoutMs}ms while loading Monaco from ${vsBase}`));
    }, timeoutMs);

    const fail = (err: unknown) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err instanceof Error ? err : th(`loading Monaco from ${vsBase} failed: ${String(err)}`));
    };

    const succeed = (monaco: typeof Monaco, base: string | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({ monaco, vsBase: base });
    };

    const requireEditor = (amdRequire: AmdRequire) => {
      try {
        amdRequire.config({ paths: { vs: vsBase } });
        amdRequire(
          ["vs/editor/editor.main"],
          () => {
            if (win.monaco) {
              succeed(win.monaco, vsBase);
            } else {
              fail(th(`Monaco did not initialize from ${vsBase}`));
            }
          },
          (err) => {
            fail(th(`failed to load vs/editor/editor.main from ${vsBase}: ${describeError(err)}`));
          },
        );
      } catch (err) {
        fail(err);
      }
    };

    if (win.monaco?.editor) {
      succeed(win.monaco, null);
      return;
    }

    if (win.require !== undefined) {
      if (!isAmdRequire(win.require)) {
        fail(
          th(
            `a global 'require' that is not an AMD loader is present (CommonJS / Electron nodeIntegration?), ` +
              `Monaco's AMD loader cannot be used next to it. Load Monaco yourself (window.monaco) before creating the editor`,
          ),
        );
        return;
      }

      // An AMD loader (Monaco's own or RequireJS) is already on the page - reuse it.
      requireEditor(win.require);
      return;
    }

    const script = document.createElement("script");
    script.src = `${vsBase}/loader.js`;
    script.async = true;
    script.onload = () => {
      if (isAmdRequire(win.require)) {
        requireEditor(win.require);
      } else {
        fail(th(`${vsBase}/loader.js loaded but did not define an AMD 'require'`));
      }
    };
    script.onerror = () => fail(th(`failed to load Monaco loader from ${vsBase}/loader.js`));
    injectedLoaderScript = script;
    document.head.appendChild(script);
  });
}

function describeError(err: unknown): string {
  if (err instanceof Error) return err.message;
  try {
    return JSON.stringify(err);
  } catch {
    return String(err);
  }
}

/**
 * Loads Monaco once and keeps it in memory. Tries each configured URL until one works,
 * so the app still runs if a CDN is down. Sources come from {@link configureMonaco} or,
 * by default, from {@link MONACO_GENERATED}.
 */
export function hydrateCache(): Promise<typeof Monaco> {
  if (cachedMonaco) {
    return Promise.resolve(cachedMonaco);
  }

  if (loadingPromise) {
    return loadingPromise;
  }

  const sources = effectiveVs();
  const timeoutMs = configuredTimeoutMs;

  loadingPromise = (async () => {
    const errors: Error[] = [];

    for (const vsBase of sources) {
      try {
        const loaded = await loadMonaco(vsBase, timeoutMs);
        cachedMonaco = loaded.monaco;
        cachedVsBase = loaded.vsBase;
        // the loader stays on the page from now on - Monaco keeps using it for lazy language chunks
        injectedLoaderScript = null;
        return cachedMonaco;
      } catch (err) {
        errors.push(err instanceof Error ? err : new Error(String(err)));
        resetLoaderAfterFailure();
      }
    }

    loadingPromise = null;
    throw new AggregateError(
      errors,
      `web-component/MonacoDiffManager.ts error: failed to load monaco-editor from all sources: ` +
        errors.map((e) => e.message).join(" | "),
    );
  })();

  return loadingPromise;
}

/**
 * Sets Monaco's theme. The theme is a global Monaco setting - this changes every Monaco editor on the page,
 * not just one `<composite-monaco-diff>`. Loads Monaco first when needed.
 */
export async function setMonacoTheme(theme: string): Promise<void> {
  const monaco = await hydrateCache();
  monaco.editor.setTheme(theme);
}

export const SCRIPT_TYPE_ORIGINAL = "text/original" as const;
export const SCRIPT_TYPE_MODIFIED = "text/modified" as const;

export interface DeclarativeDiffContent {
  original: string;
  modified: string;
  originalLanguage?: string;
  modifiedLanguage?: string;
}

/**
 * Reads the optional `data-offset` attribute: how many spaces to put in front of every line
 * after the common indentation was removed. Missing / empty means 0.
 */
export function readOffset(raw: string | null, type: string): number {
  if (raw === null || raw.trim() === "") {
    return 0;
  }

  if (!/^\d+$/.test(raw.trim())) {
    throw th(
      `<composite-monaco-diff> <script type="${type}">: data-offset must be a non-negative integer, got >${raw}<`,
    );
  }

  return Number(raw.trim());
}

/**
 * Turns the raw text of a `<script type="text/original|text/modified">` into editor content:
 * drops the line break right after the opening tag and the whitespace-only line before the closing tag,
 * removes the common indentation and then indents by `offset` spaces.
 */
export function normalizeDeclarativeText(text: string, offset: number): string {
  return trimLeft(text.replace(/^[ \t]*\r?\n/, "").replace(/\r?\n[ \t]*$/, ""), offset);
}

/**
 * `data-lt` on a `<script type="text/original|text/modified">`: every `&lt;` of its text is `<`.
 *
 * The text of a script cannot contain `</script>` (the parser of the browser ends the element there), and
 * nothing inside a script is decoded by the browser. With `data-lt` the tag is written as `&lt;/script>`.
 * Only this one entity is decoded, so with `data-lt` a text cannot contain a literal `&lt;`.
 */
export function decodeLt(text: string, attribute: string | null): string {
  return attribute === null ? text : text.replaceAll("&lt;", "<");
}

/**
 * Reads the “before” and “after” code from `<script>` tags inside the element (HTML-first setup).
 * Returns nothing if there are no such scripts; throws if the markup is incomplete or wrong.
 *
 * Only direct children with type="text/original" / type="text/modified" are considered, any other
 * `<script>` child is ignored. The scripts are left in the DOM: they stay the source of truth,
 * so the element can be moved or re-attached (and React can keep owning them).
 */
export function readDeclarativeDiffScripts(host: HTMLElement): DeclarativeDiffContent | null {
  const scripts = Array.from(
    host.querySelectorAll<HTMLScriptElement>(
      `:scope > script[type="${SCRIPT_TYPE_ORIGINAL}"], :scope > script[type="${SCRIPT_TYPE_MODIFIED}"]`,
    ),
  );

  if (scripts.length === 0) {
    return null;
  }

  let originalScript: HTMLScriptElement | undefined;
  let modifiedScript: HTMLScriptElement | undefined;

  for (const script of scripts) {
    const type = script.getAttribute("type");

    if (type === SCRIPT_TYPE_ORIGINAL) {
      if (originalScript) {
        throw th(`<composite-monaco-diff>: duplicate <script type="${SCRIPT_TYPE_ORIGINAL}">`);
      }
      originalScript = script;
    } else if (type === SCRIPT_TYPE_MODIFIED) {
      if (modifiedScript) {
        throw th(`<composite-monaco-diff>: duplicate <script type="${SCRIPT_TYPE_MODIFIED}">`);
      }
      modifiedScript = script;
    }
  }

  if (!originalScript || !modifiedScript) {
    const missing = !originalScript ? SCRIPT_TYPE_ORIGINAL : SCRIPT_TYPE_MODIFIED;
    throw th(`<composite-monaco-diff>: missing <script type="${missing}">`);
  }

  const originalOffset = readOffset(originalScript.getAttribute("data-offset"), SCRIPT_TYPE_ORIGINAL);
  const modifiedOffset = readOffset(modifiedScript.getAttribute("data-offset"), SCRIPT_TYPE_MODIFIED);

  return {
    original: normalizeDeclarativeText(
      decodeLt(originalScript.textContent ?? "", originalScript.getAttribute("data-lt")),
      originalOffset,
    ),
    modified: normalizeDeclarativeText(
      decodeLt(modifiedScript.textContent ?? "", modifiedScript.getAttribute("data-lt")),
      modifiedOffset,
    ),
    originalLanguage: originalScript.getAttribute("lang") || undefined,
    modifiedLanguage: modifiedScript.getAttribute("lang") || undefined,
  };
}

export const DEFAULT_LANGUAGE = "javascript";

/**
 * Figures out what text and per-side language to show: explicit options win, then the HTML scripts,
 * then empty strings. The shared language is not resolved here - see `MonacoDiffManager._languageFor()`.
 */
function resolveDiffContent(options: MonacoDiffManagerOptions): {
  original: string;
  modified: string;
  originalLanguage: string | undefined;
  modifiedLanguage: string | undefined;
} {
  const declarative = options.host ? readDeclarativeDiffScripts(options.host) : null;

  return {
    original: options.original ?? declarative?.original ?? "",
    modified: options.modified ?? declarative?.modified ?? "",
    originalLanguage: options.originalLanguage ?? declarative?.originalLanguage,
    modifiedLanguage: options.modifiedLanguage ?? declarative?.modifiedLanguage,
  };
}

export interface MonacoDiffManagerOptions {
  /** When set, reads optional declarative `<script>` children before creating models. */
  host?: HTMLElement;
  /** Wins over the declarative `<script type="text/original">`. */
  original?: string;
  /** Wins over the declarative `<script type="text/modified">`. */
  modified?: string;
  /** Applies to a side only when that side has no language of its own. */
  language?: string;
  /** Wins over `<script lang>` and over the shared `language`. */
  originalLanguage?: string;
  /** Wins over `<script lang>` and over the shared `language`. */
  modifiedLanguage?: string;
  /**
   * Resolve mode: both sides editable and an arrow per difference on each side that copies the block to
   * the other side. See `setResolveMode()`. Default false.
   */
  resolve?: boolean;
  /** Extra Monaco options. Defaults: `readOnly: true`, `originalEditable: false` (diff viewer). */
  editorOptions?: Monaco.editor.IStandaloneDiffEditorConstructionOptions;
}

/** What `whenReady()` resolves with - everything needed to work with the editor without null checks. */
export interface MonacoDiffReady {
  monaco: typeof Monaco;
  editor: Monaco.editor.IStandaloneDiffEditor;
  original: Monaco.editor.ITextModel;
  modified: Monaco.editor.ITextModel;
}

export interface MonacoDiffContent {
  original: string;
  modified: string;
}

export type MonacoDiffChangeListener = (content: MonacoDiffContent) => void;

/** Rejection reason of `whenReady()` when the manager was destroyed before (or after) it became ready. */
export class MonacoDiffDestroyedError extends Error {
  constructor() {
    super("web-component/MonacoDiffManager.ts error: MonacoDiffManager was destroyed");
    this.name = "MonacoDiffDestroyedError";
  }
}

type Side = "original" | "modified";

/**
 * Selective merge - accept / reject individual changes of the diff.
 *
 * Monaco's diff editor only computes and shows the differences. Which of them end up in the final text is
 * decided here: `result` = the original text + the changes that were accepted. The two models are never
 * edited by accepting / rejecting; the result is rebuilt from the snapshots every time (no stale ranges).
 */
export type MonacoDiffChangeStatus = "pending" | "accepted" | "rejected" | "edited";

export type MonacoDiffChangeKind = "insert" | "delete" | "replace";

/** The four line numbers of Monaco's `ILineChange` (what `IDiffEditor.getLineChanges()` returns). */
export type MonacoLineChange = Pick<
  Monaco.editor.ILineChange,
  "originalStartLineNumber" | "originalEndLineNumber" | "modifiedStartLineNumber" | "modifiedEndLineNumber"
>;

/**
 * One change (hunk) of the diff. A plain serialisable object - a copy, changing it changes nothing.
 *
 * Line numbers follow Monaco's `ILineChange` (1-based, inclusive):
 *   - `originalEndLineNumber === 0`  insertion: nothing is replaced, the lines go AFTER `originalStartLineNumber`
 *                                    (which is 0 for an insertion at the very beginning),
 *   - `modifiedEndLineNumber === 0`  deletion: nothing is added, in `modified` the gap is AFTER `modifiedStartLineNumber`.
 */
export interface MonacoDiffChange extends MonacoLineChange {
  /** Stable during a comparison session, unique on the page. Never reused by a later session. */
  id: string;
  /** Position in `getChanges()`, top to bottom. */
  index: number;
  status: MonacoDiffChangeStatus;
  kind: MonacoDiffChangeKind;
  /** Lines of `original` that this change replaces (empty for an insertion). */
  originalLines: readonly string[];
  /** Lines of `modified` that this change brings (empty for a deletion). */
  modifiedLines: readonly string[];
  /** The lines given to `editChange()`; `null` unless `status` is `"edited"`. */
  editedLines: readonly string[] | null;
}

export interface MonacoDiffChangesEvent {
  changes: MonacoDiffChange[];
}

export interface MonacoDiffResolveEvent {
  id: string;
  index: number;
  previousStatus: MonacoDiffChangeStatus;
  status: MonacoDiffChangeStatus;
  /** The merged text after this resolution. */
  result: string;
  change: MonacoDiffChange;
}

export interface MonacoDiffResultEvent {
  result: string;
}

export type MonacoDiffChangesListener = (event: MonacoDiffChangesEvent) => void;
export type MonacoDiffResolveListener = (event: MonacoDiffResolveEvent) => void;
export type MonacoDiffResultListener = (event: MonacoDiffResultEvent) => void;

/** Same line splitting as a Monaco model: "a\n" is two lines, "a" and "". */
export function splitLines(text: string): string[] {
  return text.split(/\r\n|\r|\n/);
}

/** `ILineChange` start/end (1-based, inclusive, end 0 = empty range after `start`) -> 0-based [from, to). */
function lineSlice(startLineNumber: number, endLineNumber: number, lineCount: number): [number, number] {
  const from = endLineNumber === 0 ? startLineNumber : startLineNumber - 1;
  const to = endLineNumber === 0 ? startLineNumber : endLineNumber;
  const clamp = (n: number) => Math.min(lineCount, Math.max(0, n));
  return [clamp(from), Math.max(clamp(from), clamp(to))];
}

/**
 * Turns Monaco's line changes into `MonacoDiffChange` objects (all `pending`), copying the lines each
 * change covers. `idPrefix` has to be different for every comparison session.
 */
export function lineChangesToDiffChanges(
  lineChanges: readonly MonacoLineChange[],
  originalLines: readonly string[],
  modifiedLines: readonly string[],
  idPrefix: string,
): MonacoDiffChange[] {
  return lineChanges.map((lineChange, index) => {
    const [originalFrom, originalTo] = lineSlice(
      lineChange.originalStartLineNumber,
      lineChange.originalEndLineNumber,
      originalLines.length,
    );
    const [modifiedFrom, modifiedTo] = lineSlice(
      lineChange.modifiedStartLineNumber,
      lineChange.modifiedEndLineNumber,
      modifiedLines.length,
    );

    const kind: MonacoDiffChangeKind =
      originalFrom === originalTo ? "insert" : modifiedFrom === modifiedTo ? "delete" : "replace";

    return {
      id: `${idPrefix}-${index}`,
      index,
      status: "pending",
      kind,
      originalStartLineNumber: lineChange.originalStartLineNumber,
      originalEndLineNumber: lineChange.originalEndLineNumber,
      modifiedStartLineNumber: lineChange.modifiedStartLineNumber,
      modifiedEndLineNumber: lineChange.modifiedEndLineNumber,
      originalLines: Object.freeze(originalLines.slice(originalFrom, originalTo)),
      modifiedLines: Object.freeze(modifiedLines.slice(modifiedFrom, modifiedTo)),
      editedLines: null,
    };
  });
}

/**
 * The lines of the merged text: `originalLines` with every `accepted` change replaced by its
 * `modifiedLines` and every `edited` change by its `editedLines`. Pending and rejected changes keep the
 * original lines.
 *
 * The output is built in one pass over the original from top to bottom, so the order in which changes
 * were accepted does not matter and no line number is ever used after the text it refers to has moved.
 * `changes` have to be in document order (as Monaco returns them).
 */
export function mergeDiffChanges(originalLines: readonly string[], changes: readonly MonacoDiffChange[]): string[] {
  const merged: string[] = [];
  let cursor = 0;

  for (const change of changes) {
    const [sliceFrom, sliceTo] = lineSlice(
      change.originalStartLineNumber,
      change.originalEndLineNumber,
      originalLines.length,
    );
    // never go backwards, whatever the input is: an original line is emitted at most once
    const from = Math.max(cursor, sliceFrom);
    const to = Math.max(from, sliceTo);

    for (let i = cursor; i < from; i += 1) merged.push(originalLines[i]!);

    if (change.status === "accepted") {
      merged.push(...change.modifiedLines);
    } else if (change.status === "edited" && change.editedLines) {
      merged.push(...change.editedLines);
    } else {
      for (let i = from; i < to; i += 1) merged.push(originalLines[i]!);
    }

    cursor = to;
  }

  for (let i = cursor; i < originalLines.length; i += 1) merged.push(originalLines[i]!);

  return merged;
}

/**
 * True when `changes` are a real diff of these two texts: every change changes something, and the
 * original with all changes applied is the modified text. Lines are compared without leading / trailing
 * whitespace, because that is how Monaco compares them with `ignoreTrimWhitespace` (its default); a diff
 * computed for other texts does not pass in either mode.
 */
export function diffChangesDescribe(
  changes: readonly MonacoDiffChange[],
  originalLines: readonly string[],
  modifiedLines: readonly string[],
): boolean {
  const same = (a: readonly string[], b: readonly string[], trim: boolean) =>
    a.length === b.length && a.every((line, i) => (trim ? line.trim() === b[i]!.trim() : line === b[i]));

  if (changes.some((change) => same(change.originalLines, change.modifiedLines, false))) return false;

  const merged = mergeDiffChanges(
    originalLines,
    changes.map((change): MonacoDiffChange => ({ ...change, status: "accepted" })),
  );

  return same(merged, modifiedLines, true);
}

/** Everything that belongs to one comparison of two fixed texts. Replaced as a whole when an input changes. */
type MergeSession = {
  /** false until Monaco delivered the diff of the current texts */
  computed: boolean;
  original: string;
  modified: string;
  originalLines: string[];
  /** line break used to join the result: the one of the original model */
  eol: string;
  changes: MonacoDiffChange[];
  /** the line numbers of `changes`, to notice that a recomputed diff is the same one */
  signature: string;
};

/** Text of the result for a session - see `MonacoDiffManager.getResult()` for the rules. */
function sessionResult(session: MergeSession): string {
  const count = (status: MonacoDiffChangeStatus) => session.changes.filter((change) => change.status === status).length;

  if (count("accepted") + count("edited") === 0) return session.original;
  if (count("accepted") === session.changes.length) return session.modified;

  return mergeDiffChanges(session.originalLines, session.changes).join(session.eol);
}

/**
 * Resolve mode - the other way of working with the differences: instead of building a third text, the
 * two texts themselves are changed (by the arrows, or by typing) until they are the same.
 */
const TAKE_GLYPH_CLASS = "composite-monaco-diff-take";

/** Per side: the arrow points to the side that receives the block. */
const TAKE_GLYPH: Record<Side, { className: string; icon: string; hover: string }> = {
  original: {
    className: "composite-monaco-diff-take-original",
    icon: "codicon-arrow-right",
    hover: "Take this: copy the block to the modified side",
  },
  modified: {
    className: "composite-monaco-diff-take-modified",
    icon: "codicon-arrow-left",
    hover: "Take this: copy the block to the original side",
  },
};

const RESOLVE_STYLE_ATTRIBUTE = "data-composite-monaco-diff-resolve";

/** The arrow lives in Monaco's glyph margin; the only thing to add is that it looks clickable. */
function ensureResolveStyles(container: HTMLElement): void {
  const root = container.getRootNode();
  const parent: ParentNode = root instanceof ShadowRoot ? root : document.head;

  if (parent.querySelector(`style[${RESOLVE_STYLE_ATTRIBUTE}]`)) return;

  const style = document.createElement("style");
  style.setAttribute(RESOLVE_STYLE_ATTRIBUTE, "");
  style.textContent = `.${TAKE_GLYPH_CLASS} { cursor: pointer; opacity: 0.7; } .${TAKE_GLYPH_CLASS}:hover { opacity: 1; }`;
  parent.appendChild(style);
}

/**
 * The edit that replaces the lines [from, to) (0-based, `to` exclusive, `from === to` = insert before
 * line index `from`) of a model with `lines`. Returns null when there is nothing to do.
 *
 * Whole lines are replaced, so the line break that separates the block from its neighbours has to be
 * part of the edit when lines are added or removed - which neighbour depends on where the block is.
 */
export function replaceLinesEdit(
  model: Pick<Monaco.editor.ITextModel, "getLineCount" | "getLineMaxColumn">,
  from: number,
  to: number,
  lines: readonly string[],
): { range: Monaco.IRange; text: string } | null {
  const lineCount = model.getLineCount();
  const range = (startLineNumber: number, startColumn: number, endLineNumber: number, endColumn: number) => ({
    startLineNumber,
    startColumn,
    endLineNumber,
    endColumn,
  });
  const text = lines.join("\n");

  if (from === to) {
    if (lines.length === 0) return null;

    if (from < lineCount) {
      // before an existing line
      return { range: range(from + 1, 1, from + 1, 1), text: `${text}\n` };
    }
    // after the last line
    const column = model.getLineMaxColumn(lineCount);
    return { range: range(lineCount, column, lineCount, column), text: `\n${text}` };
  }

  if (lines.length > 0) {
    return { range: range(from + 1, 1, to, model.getLineMaxColumn(to)), text };
  }

  if (to < lineCount) {
    // remove the lines together with the line break after them
    return { range: range(from + 1, 1, to + 1, 1), text: "" };
  }
  if (from > 0) {
    // the block is at the end: remove the line break before it instead
    return { range: range(from, model.getLineMaxColumn(from), to, model.getLineMaxColumn(to)), text: "" };
  }
  // the block is the whole text
  return { range: range(1, 1, to, model.getLineMaxColumn(to)), text: "" };
}

/** Shared by all managers on the page, so that an id of a change is never seen twice. */
let mergeSessionCounter = 0;

export class MonacoDiffManager {
  private _readyPromise: Promise<MonacoDiffReady>;
  private _ready: MonacoDiffReady | null = null;
  private _destroyed = false;
  private _resizeObserver: ResizeObserver | null = null;
  private _layoutRaf: number | null = null;
  private _disposables: Monaco.IDisposable[] = [];
  private _changeListeners = new Set<MonacoDiffChangeListener>();

  private _session: MergeSession = MonacoDiffManager._emptySession("", "");
  private _lastResult = "";
  private _changesListeners = new Set<MonacoDiffChangesListener>();
  private _resolveListeners = new Set<MonacoDiffResolveListener>();
  private _resultListeners = new Set<MonacoDiffResultListener>();
  private _changesWaiters: { resolve: (changes: MonacoDiffChange[]) => void; reject: (error: Error) => void }[] = [];

  /** Text to use when the models are created; kept up to date by setOriginal()/setModified() before ready. */
  private _content: MonacoDiffContent = { original: "", modified: "" };
  private _sharedLanguage: string | undefined;
  private _sideLanguage: Record<Side, string | undefined> = { original: undefined, modified: undefined };
  private _theme: string | undefined;
  private _readOnly: boolean;
  private _resolve: boolean;
  private _internalEdit = false;
  /** What the caller asked for, to go back to when resolve mode is switched off. */
  private _baseEditorOptions: {
    originalEditable: boolean;
    ignoreTrimWhitespace: boolean | undefined;
    glyphMargin: boolean;
    useInlineViewWhenSpaceIsLimited: boolean | undefined;
    renderMarginRevertIcon: boolean;
    renderGutterMenu: boolean;
  };
  private _takeGlyphs: Record<Side, Monaco.editor.IEditorDecorationsCollection> | null = null;

  protected _container: HTMLElement;

  /**
   * Mounts a side-by-side diff editor into the given element: loads Monaco, applies styles,
   * fills in original/modified text, and starts watching size changes.
   *
   * Never throws: wrong declarative markup or a failed Monaco download reject `whenReady()`.
   */
  constructor(container: HTMLElement, options: MonacoDiffManagerOptions = {}) {
    this._container = container;
    // A container with no size of its own fills its parent. A size the caller gave it in its style attribute
    // (<div style="height: 300px">) stays: overwritten with 100% of a parent which has no height it would
    // collapse to a few pixels.
    if (!container.style.height) container.style.height = "100%";
    if (!container.style.width) container.style.width = "100%";

    this._sharedLanguage = options.language || undefined;
    this._theme = options.editorOptions?.theme;
    this._readOnly = options.editorOptions?.readOnly ?? true;
    this._resolve = options.resolve === true;
    this._baseEditorOptions = {
      originalEditable: options.editorOptions?.originalEditable ?? false,
      ignoreTrimWhitespace: options.editorOptions?.ignoreTrimWhitespace,
      glyphMargin: options.editorOptions?.glyphMargin ?? false,
      useInlineViewWhenSpaceIsLimited: options.editorOptions?.useInlineViewWhenSpaceIsLimited,
      renderMarginRevertIcon: options.editorOptions?.renderMarginRevertIcon ?? true,
      renderGutterMenu: options.editorOptions?.renderGutterMenu ?? true,
    };

    this._readyPromise = this._init(options);

    // Whoever awaits whenReady() still gets the rejection; this only stops the browser from reporting
    // "unhandled promise rejection" when nobody does (e.g. element removed while Monaco was loading).
    this._readyPromise.catch(() => {});
  }

  private async _init(options: MonacoDiffManagerOptions): Promise<MonacoDiffReady> {
    // Synchronous part (runs inside the constructor): a markup error becomes a rejection of whenReady().
    const content = resolveDiffContent(options);
    this._content = { original: content.original, modified: content.modified };
    this._sideLanguage = { original: content.originalLanguage, modified: content.modifiedLanguage };
    this._startSession();

    const container = this._container;

    const monaco = await hydrateCache();
    this._assertAlive();

    await ensureMonacoStylesInShadowRoot(container);
    this._assertAlive();

    const editor = monaco.editor.createDiffEditor(container, {
      automaticLayout: false,
      scrollbar: {
        vertical: "auto",
        // a wheel which the editor cannot use (nothing to scroll, or already at the top / bottom) scrolls the
        // page: by default Monaco swallows every wheel event over it, so the page stops under the cursor
        alwaysConsumeMouseWheel: false,
      },
      scrollBeyondLastLine: false,
      originalEditable: false,
      ...options.editorOptions,
      // these can be changed through setters while Monaco was loading - the latest value wins
      // (read-only state and everything that differs between a viewer / editable diff and resolve mode)
      ...this._resolveOptions(),
      ...(this._theme ? { theme: this._theme } : {}),
    });

    const original = monaco.editor.createModel(this._content.original, this._languageFor("original"));
    const modified = monaco.editor.createModel(this._content.modified, this._languageFor("modified"));

    editor.setModel({ original, modified });

    for (const model of [original, modified]) {
      this._disposables.push(
        model.onDidChangeContent((event) => {
          // any change of an input (typed or set from code) is a new comparison: decisions are dropped
          this._startSession();
          // isFlush = setValue(): programmatic replacement, not an edit made by the user
          if (event.isFlush) return;
          // housekeeping of this class (line break style before a "take"), not an edit of the text
          if (this._internalEdit) return;
          this._emitChange();
        }),
      );
    }

    this._disposables.push(editor.onDidUpdateDiff(() => this._captureChanges()));

    // resolve mode: the "take this" arrows are glyphs in the margin of each side, one click handler per side
    ensureResolveStyles(container);
    const sideEditors = { original: editor.getOriginalEditor(), modified: editor.getModifiedEditor() };
    this._takeGlyphs = {
      original: sideEditors.original.createDecorationsCollection(),
      modified: sideEditors.modified.createDecorationsCollection(),
    };
    for (const side of ["original", "modified"] as const) {
      this._disposables.push(
        sideEditors[side].onMouseDown((event) => {
          if (!this._resolve) return;
          if (event.target.type !== monaco.editor.MouseTargetType.GUTTER_GLYPH_MARGIN) return;
          if (!event.target.element?.classList.contains(TAKE_GLYPH[side].className)) return;

          const lineNumber = event.target.position.lineNumber;
          const change = this._session.changes.find((candidate) => this._takeGlyphLine(candidate, side) === lineNumber);
          if (change) this._take(change.id, side);
        }),
      );
    }

    this._ready = { monaco, editor, original, modified };

    // the models hold the text from now on (Monaco may have normalised the line breaks)
    this._startSession();
    this._captureChanges();

    this._scheduleLayout();

    this._resizeObserver = new ResizeObserver(() => this._scheduleLayout());
    this._resizeObserver.observe(container);

    return this._ready;
  }

  private _assertAlive(): void {
    if (this._destroyed) {
      throw new MonacoDiffDestroyedError();
    }
  }

  /** One rule for both init and later changes: per-side language, else shared language, else the default. */
  private _languageFor(side: Side): string {
    return this._sideLanguage[side] ?? this._sharedLanguage ?? DEFAULT_LANGUAGE;
  }

  private _applyLanguages(): void {
    const ready = this._ready;
    if (!ready) return;

    for (const side of ["original", "modified"] as const) {
      const language = this._languageFor(side);
      if (ready[side].getLanguageId() !== language) {
        ready.monaco.editor.setModelLanguage(ready[side], language);
      }
    }
  }

  private _emitChange(): void {
    if (this._changeListeners.size === 0) return;
    const content = this.getContent();
    for (const listener of Array.from(this._changeListeners)) {
      listener(content);
    }
  }

  private _setSide(side: Side, value: string): void {
    if (typeof value !== "string") {
      throw th(`${side} content must be a string, got >${value === null ? "null" : typeof value}<`);
    }

    if (this._destroyed) return;

    const changed = this._content[side] !== value;
    this._content[side] = value;

    const model = this._ready?.[side];
    if (model) {
      // onDidChangeContent starts the new comparison session
      if (model.getValue() !== value) {
        model.setValue(value);
      }
    } else if (changed) {
      this._startSession();
    }
  }

  private static _emptySession(original: string, modified: string): MergeSession {
    return { computed: false, original, modified, originalLines: [], eol: "\n", changes: [], signature: "" };
  }

  private static _copyChange(change: MonacoDiffChange): MonacoDiffChange {
    return { ...change };
  }

  /**
   * New comparison session: the current texts become the snapshots, all decisions are gone, the list of
   * changes is empty until Monaco delivers the diff (`_captureChanges()`).
   */
  private _startSession(): void {
    const hadChanges = this._session.changes.length > 0;

    this._session = MonacoDiffManager._emptySession(this.getOriginal(), this.getModified());

    if (hadChanges) this._emitChanges();
    this._syncResult();
    this._renderResolveGlyphs();
  }

  /** The line of one side's editor that carries the "take this" arrow of a change. */
  private _takeGlyphLine(change: MonacoDiffChange, side: Side): number {
    // an empty range (insertion / deletion) has no line of its own on that side: the arrow sits on the
    // line the gap follows
    return Math.max(1, side === "original" ? change.originalStartLineNumber : change.modifiedStartLineNumber);
  }

  private _renderResolveGlyphs(): void {
    const ready = this._ready;
    if (!ready || !this._takeGlyphs) return;

    for (const side of ["original", "modified"] as const) {
      if (!this._resolve) {
        this._takeGlyphs[side].clear();
        continue;
      }

      const glyph = TAKE_GLYPH[side];

      this._takeGlyphs[side].set(
        this._session.changes.map((change) => {
          const lineNumber = this._takeGlyphLine(change, side);
          return {
            range: new ready.monaco.Range(lineNumber, 1, lineNumber, 1),
            options: {
              description: glyph.className,
              glyphMarginClassName: `codicon ${glyph.icon} ${TAKE_GLYPH_CLASS} ${glyph.className}`,
              glyphMarginHoverMessage: { value: glyph.hover },
            },
          };
        }),
      );
    }
  }

  private _resolveOptions(): Monaco.editor.IDiffEditorOptions {
    const base = this._baseEditorOptions;

    return {
      readOnly: this._resolve ? false : this._readOnly,
      originalEditable: this._resolve ? true : base.originalEditable,
      // "no arrow left" has to mean "the texts are the same", so whitespace-only differences count -
      // unless the caller decided about this option
      ignoreTrimWhitespace: base.ignoreTrimWhitespace ?? !this._resolve,
      // the arrows are glyphs (the diff editor has the glyph margin of the modified side off by default)
      glyphMargin: this._resolve || base.glyphMargin,
      // Monaco's own revert arrow (between the panes, visible on hover only) would be a second `->`
      renderMarginRevertIcon: this._resolve ? false : base.renderMarginRevertIcon,
      // ...and so would the arrow of Monaco's gutter menu between the panes. Besides, that gutter throws
      // "Illegal value for lineNumber" when it renders an outdated diff after the last line was removed -
      // which is exactly what an arrow does at the end of a text.
      renderGutterMenu: this._resolve ? false : base.renderGutterMenu,
      // resolving needs to see both sides, and the original side has no glyph margin in the inline view:
      // no automatic switch to the inline view in a narrow container - unless the caller decided
      useInlineViewWhenSpaceIsLimited: base.useInlineViewWhenSpaceIsLimited ?? !this._resolve,
    };
  }

  private _applyResolveOptions(): void {
    this._ready?.editor.updateOptions(this._resolveOptions());
    this._renderResolveGlyphs();
  }

  /** Copies the lines of one side of a change over the lines of the other side. Undoable (Ctrl+Z). */
  private _take(id: string, source: Side): boolean {
    const ready = this._ready;
    if (this._destroyed || !ready) return false;

    const change = this._session.changes.find((candidate) => candidate.id === id);
    if (!change) return false;

    const target = ready[source === "original" ? "modified" : "original"];

    const [from, to] =
      source === "original"
        ? lineSlice(change.modifiedStartLineNumber, change.modifiedEndLineNumber, target.getLineCount())
        : lineSlice(change.originalStartLineNumber, change.originalEndLineNumber, target.getLineCount());

    const edit = replaceLinesEdit(target, from, to, source === "original" ? change.originalLines : change.modifiedLines);
    if (!edit) return true;

    // A text without any line break has no line break style of its own - Monaco gives such a model the
    // default of the platform (CRLF on Windows). Without this the block would arrive with other line breaks
    // than it has on the source side, and the two texts would never be equal as strings.
    const sourceEOL = ready[source].getEOL();
    if (target.getLineCount() === 1 && target.getEOL() !== sourceEOL) {
      const { EndOfLineSequence } = ready.monaco.editor;
      this._internalEdit = true;
      try {
        target.setEOL(sourceEOL === "\n" ? EndOfLineSequence.LF : EndOfLineSequence.CRLF);
      } finally {
        this._internalEdit = false;
      }
    }

    // on the model, not on the editor: works also when that side is read-only for the user
    target.pushStackElement();
    target.pushEditOperations([], [edit], () => null);
    target.pushStackElement();

    return true;
  }

  /**
   * Takes the diff Monaco has just computed as the list of changes of the current session.
   *
   * Monaco recomputes the diff also when nothing in the texts changed (an option was switched, a stale
   * computation finished). Such an update is taken only while every change is still pending; after the
   * first decision the list is frozen until an input changes, so ids and decisions stay valid.
   */
  private _captureChanges(): void {
    const ready = this._ready;
    if (!ready) return;

    const lineChanges = ready.editor.getLineChanges();
    // null = not computed yet, onDidUpdateDiff will call again
    if (!lineChanges) return;

    const previous = this._session;

    if (previous.computed && previous.changes.some((change) => change.status !== "pending")) return;

    const signature = JSON.stringify(
      lineChanges.map((c) => [
        c.originalStartLineNumber,
        c.originalEndLineNumber,
        c.modifiedStartLineNumber,
        c.modifiedEndLineNumber,
      ]),
    );

    if (!previous.computed || previous.signature !== signature) {
      const originalLines = ready.original.getLinesContent();
      const modifiedLines = ready.modified.getLinesContent();

      const changes = lineChangesToDiffChanges(lineChanges, originalLines, modifiedLines, "");

      // Monaco also delivers a diff that was computed for texts which changed in the meantime (it shifts
      // the old ranges instead of waiting). Such a diff does not describe the current texts; the one that
      // does is on its way, because every change of a text schedules a new computation.
      if (!diffChangesDescribe(changes, originalLines, modifiedLines)) return;

      mergeSessionCounter += 1;
      const idPrefix = `change-${mergeSessionCounter}`;
      for (const change of changes) {
        change.id = `${idPrefix}-${change.index}`;
      }

      this._session = {
        computed: true,
        original: ready.original.getValue(),
        modified: ready.modified.getValue(),
        originalLines,
        eol: ready.original.getEOL(),
        changes,
        signature,
      };

      this._emitChanges();
      this._syncResult();
    }

    this._renderResolveGlyphs();

    const waiters = this._changesWaiters;
    this._changesWaiters = [];
    for (const waiter of waiters) {
      waiter.resolve(this.getChanges());
    }
  }

  private _emitChanges(): void {
    if (this._changesListeners.size === 0) return;
    for (const listener of Array.from(this._changesListeners)) {
      listener({ changes: this.getChanges() });
    }
  }

  /** Fires onDidChangeResult when the result is not the text the listeners were told last. */
  private _syncResult(): void {
    const result = sessionResult(this._session);
    if (result === this._lastResult) return;
    this._lastResult = result;

    for (const listener of Array.from(this._resultListeners)) {
      listener({ result });
    }
  }

  /**
   * One code path for accept / reject / edit / bulk / reset. Returns how many changes were touched.
   * `editedLines` is used only with the status "edited"; every other status forgets an earlier edit.
   */
  private _setStatuses(
    targets: readonly MonacoDiffChange[],
    status: MonacoDiffChangeStatus,
    editedLines: readonly string[] | null = null,
  ): number {
    const resolved: { change: MonacoDiffChange; previousStatus: MonacoDiffChangeStatus }[] = [];

    const lines = status === "edited" ? Object.freeze([...(editedLines ?? [])]) : null;

    for (const change of targets) {
      const sameLines =
        lines === null ||
        (change.editedLines !== null &&
          change.editedLines.length === lines.length &&
          change.editedLines.every((line, i) => line === lines[i]));

      if (change.status === status && sameLines) continue;

      resolved.push({ change, previousStatus: change.status });
      change.status = status;
      change.editedLines = lines;
    }

    if (resolved.length === 0) return 0;

    // a reset is not a resolution: onDidResolveChange is only about accepted / rejected / edited
    if (status !== "pending" && this._resolveListeners.size > 0) {
      const result = sessionResult(this._session);

      for (const { change, previousStatus } of resolved) {
        const event: MonacoDiffResolveEvent = {
          id: change.id,
          index: change.index,
          previousStatus,
          status,
          result,
          change: MonacoDiffManager._copyChange(change),
        };
        for (const listener of Array.from(this._resolveListeners)) {
          listener(event);
        }
      }
    }

    this._emitChanges();
    this._syncResult();

    return resolved.length;
  }

  private _resolveOne(
    id: string,
    status: MonacoDiffChangeStatus,
    editedLines: readonly string[] | null = null,
  ): boolean {
    if (this._destroyed) return false;

    const change = this._session.changes.find((candidate) => candidate.id === id);
    if (!change) return false;

    this._setStatuses([change], status, editedLines);
    return true;
  }

  private _getSide(side: Side): string {
    return this._ready ? this._ready[side].getValue() : this._content[side];
  }

  /**
   * Promise that resolves with `{ monaco, editor, original, modified }` when the editor is safe to use.
   * Rejects when the markup was wrong, Monaco could not be loaded, or the manager was destroyed.
   */
  public whenReady(): Promise<MonacoDiffReady> {
    if (this._destroyed) {
      return Promise.reject(new MonacoDiffDestroyedError());
    }
    return this._readyPromise;
  }

  public isDestroyed(): boolean {
    return this._destroyed;
  }

  /** Returns the underlying Monaco diff editor instance (or null if not ready yet / destroyed). */
  public getEditor(): Monaco.editor.IStandaloneDiffEditor | null {
    return this._ready?.editor ?? null;
  }

  /** Returns the global Monaco API instance (or null if not loaded yet). */
  public getMonaco(): typeof Monaco | null {
    return cachedMonaco;
  }

  /** Replaces the text of the original (left) side. Before ready the value is kept and used on creation. */
  public setOriginal(value: string): void {
    this._setSide("original", value);
  }

  /** Replaces the text of the modified (right) side. Before ready the value is kept and used on creation. */
  public setModified(value: string): void {
    this._setSide("modified", value);
  }

  public getOriginal(): string {
    return this._getSide("original");
  }

  public getModified(): string {
    return this._getSide("modified");
  }

  public getContent(): MonacoDiffContent {
    return { original: this.getOriginal(), modified: this.getModified() };
  }

  /**
   * The changes (hunks) between the two texts, top to bottom, with the decision made for each.
   * Empty until Monaco has computed the diff of the current texts - use `whenChangesReady()` or
   * `onDidUpdateChanges()`. The objects are copies.
   *
   * A comparison session lasts as long as both texts stay the same. `setOriginal()`, `setModified()` with a
   * different text, or the user typing in an editable editor start a new one: new changes, new ids, all pending.
   */
  public getChanges(): MonacoDiffChange[] {
    return this._session.changes.map(MonacoDiffManager._copyChange);
  }

  /**
   * Resolves with `getChanges()` as soon as the diff of the current texts is known (immediately when it
   * already is). Rejects with `MonacoDiffDestroyedError` when the manager is destroyed first, and with the
   * reason of `whenReady()` when the editor could not be created.
   */
  public whenChangesReady(): Promise<MonacoDiffChange[]> {
    if (this._destroyed) {
      return Promise.reject(new MonacoDiffDestroyedError());
    }

    if (this._session.computed) {
      return Promise.resolve(this.getChanges());
    }

    return new Promise<MonacoDiffChange[]>((resolve, reject) => {
      const waiter = { resolve, reject };
      this._changesWaiters.push(waiter);
      // init failed: no diff will ever arrive
      this._readyPromise.catch((error: Error) => {
        if (this._changesWaiters.includes(waiter)) reject(error);
      });
    });
  }

  /**
   * The merged text: `original` with the accepted changes taken from `modified`. Pending and rejected
   * changes keep the original lines. Always up to date, usable before ready (then it is the original text).
   *
   *   - nothing accepted or edited  -> exactly the original text,
   *   - every change accepted       -> exactly the modified text,
   *   - anything else               -> lines joined with the line break of the original text
   *                                    (an edited change contributes the lines given to `editChange()`).
   *
   * What Monaco does not report as a change is not a change here either: with the default
   * `ignoreTrimWhitespace: true` a line that differs only in leading / trailing whitespace stays as in the
   * original (pass `editorOptions: { ignoreTrimWhitespace: false }` to get such lines as changes).
   */
  public getResult(): string {
    return sessionResult(this._session);
  }

  /**
   * Takes this change from `modified` into the result. Returns false when there is no change with this id
   * in the current session (an id from before the texts changed) - nothing happens then.
   */
  public acceptChange(id: string): boolean {
    return this._resolveOne(id, "accepted");
  }

  /** Keeps the original text for this change. Returns false for an unknown id, see `acceptChange()`. */
  public rejectChange(id: string): boolean {
    return this._resolveOne(id, "rejected");
  }

  /**
   * Resolves this change with a text of your own: these lines go into the result in place of the change,
   * whatever the two sides say. This is how a change is modified further after (or instead of) taking a
   * side - start from `change.modifiedLines` or `change.originalLines`, let the user edit, pass it here.
   * Can be called again with another text; `acceptChange()` / `rejectChange()` / `resetChanges()` drop it.
   *
   *   - a string is split into lines; an empty string means "no lines" (the change leaves nothing behind),
   *   - an array is the lines as they are (`[""]` = one empty line, `[]` = no lines).
   *
   * The status becomes `"edited"` and `change.editedLines` holds the lines. Neither model is touched.
   * Returns false for an unknown id, see `acceptChange()`.
   */
  public editChange(id: string, content: string | readonly string[]): boolean {
    if (typeof content !== "string" && !(Array.isArray(content) && content.every((line) => typeof line === "string"))) {
      throw th(`editChange: content must be a string or an array of strings`);
    }

    const lines = typeof content === "string" ? (content === "" ? [] : splitLines(content)) : content;

    return this._resolveOne(id, "edited", lines);
  }

  /**
   * Resolve mode on / off (also available as the `resolve` option). While it is on:
   *
   *   - both sides can be typed in, whatever `setReadOnly()` says,
   *   - every difference has two arrows: `->` in the margin of the original side copies the original block
   *     to the modified side (`takeOriginal()`), `<-` in the margin of the modified side copies the
   *     modified block to the original side (`takeModified()`),
   *   - the side by side layout is kept also in a narrow container,
   *   - lines that differ only in leading / trailing whitespace are differences too
   *     (unless `editorOptions.ignoreTrimWhitespace` was given).
   *
   * The work is done when both texts are the same: `getOriginal() === getModified()`, no change left.
   * Every arrow click and every keystroke fires `onChange()` and starts a new comparison session.
   */
  public setResolveMode(resolve: boolean): void {
    this._resolve = resolve === true;
    this._applyResolveOptions();
  }

  public isResolveMode(): boolean {
    return this._resolve;
  }

  /**
   * EDITS THE MODIFIED TEXT: replaces the lines of this change on the modified side with the lines of
   * the original side, after which the change is gone. What the `->` arrow does. Works in any mode,
   * fires `onChange()`, can be undone in the editor. Returns false for an unknown id or before ready.
   */
  public takeOriginal(id: string): boolean {
    return this._take(id, "original");
  }

  /**
   * EDITS THE ORIGINAL TEXT: replaces the lines of this change on the original side with the lines of
   * the modified side. What the `<-` arrow does. See `takeOriginal()`.
   */
  public takeModified(id: string): boolean {
    return this._take(id, "modified");
  }

  /** Accepts every change: the result becomes the modified text. */
  public acceptAllChanges(): void {
    if (this._destroyed) return;
    this._setStatuses(this._session.changes, "accepted");
  }

  /** Rejects every change: the result is the original text. */
  public rejectAllChanges(): void {
    if (this._destroyed) return;
    this._setStatuses(this._session.changes, "rejected");
  }

  /** Every change back to `pending`, the result back to the original text. Does not fire onDidResolveChange. */
  public resetChanges(): void {
    if (this._destroyed) return;
    this._setStatuses(this._session.changes, "pending");
  }

  /**
   * The list returned by `getChanges()` changed: a diff was computed for new texts, or a status changed.
   * Returns an unsubscribe function (as all `on...` methods here).
   */
  public onDidUpdateChanges(listener: MonacoDiffChangesListener): () => void {
    this._changesListeners.add(listener);
    return () => {
      this._changesListeners.delete(listener);
    };
  }

  /** A change was accepted, rejected or edited (one call per change, also for the bulk methods). */
  public onDidResolveChange(listener: MonacoDiffResolveListener): () => void {
    this._resolveListeners.add(listener);
    return () => {
      this._resolveListeners.delete(listener);
    };
  }

  /** `getResult()` returns a different text than before. */
  public onDidChangeResult(listener: MonacoDiffResultListener): () => void {
    this._resultListeners.add(listener);
    return () => {
      this._resultListeners.delete(listener);
    };
  }

  /**
   * Sets the shared language. It applies to a side only when that side has no language of its own
   * (`setOriginalLanguage()` / `setModifiedLanguage()` / `<script lang>`). `undefined` = no shared language.
   */
  public setLanguage(language: string | undefined): void {
    this._sharedLanguage = language || undefined;
    this._applyLanguages();
  }

  /** Per-side language, wins over the shared one. `undefined` hands the side back to the shared language. */
  public setOriginalLanguage(language: string | undefined): void {
    this._sideLanguage.original = language || undefined;
    this._applyLanguages();
  }

  /** Per-side language, wins over the shared one. `undefined` hands the side back to the shared language. */
  public setModifiedLanguage(language: string | undefined): void {
    this._sideLanguage.modified = language || undefined;
    this._applyLanguages();
  }

  /** The three language inputs as they were set (not the effective languages). */
  public getLanguages(): { language?: string; originalLanguage?: string; modifiedLanguage?: string } {
    return {
      language: this._sharedLanguage,
      originalLanguage: this._sideLanguage.original,
      modifiedLanguage: this._sideLanguage.modified,
    };
  }

  /** Sets Monaco's theme. WARNING: global - it changes every Monaco editor on the page. */
  public setTheme(theme: string): void {
    if (typeof theme !== "string" || !theme) return;
    this._theme = theme;
    this._ready?.monaco.editor.setTheme(theme);
  }

  /** `false` lets the user type in the modified side (subscribe with `onChange()`), `true` = viewer. */
  public setReadOnly(readOnly: boolean): void {
    this._readOnly = readOnly;
    // resolve mode keeps both sides editable; the value is used again when it is switched off
    if (this._resolve) return;
    this._ready?.editor.updateOptions({ readOnly });
  }

  public isReadOnly(): boolean {
    return this._readOnly;
  }

  /**
   * Subscribes to edits made by the user in the editor (not to setOriginal()/setModified()).
   * Returns an unsubscribe function.
   */
  public onChange(listener: MonacoDiffChangeListener): () => void {
    this._changeListeners.add(listener);
    return () => {
      this._changeListeners.delete(listener);
    };
  }

  /**
   * Tears down the editor, frees memory, and stops listening for resize events. Safe to call at any
   * moment (also while Monaco is still loading) and more than once.
   */
  public destroy(): void {
    if (this._destroyed) return;
    this._destroyed = true;

    this._resizeObserver?.disconnect();
    this._resizeObserver = null;

    if (this._layoutRaf !== null) {
      cancelAnimationFrame(this._layoutRaf);
      this._layoutRaf = null;
    }

    for (const disposable of this._disposables) {
      disposable.dispose();
    }
    this._disposables = [];
    this._changeListeners.clear();
    this._changesListeners.clear();
    this._resolveListeners.clear();
    this._resultListeners.clear();

    const waiters = this._changesWaiters;
    this._changesWaiters = [];
    for (const waiter of waiters) {
      waiter.reject(new MonacoDiffDestroyedError());
    }

    const ready = this._ready;
    this._ready = null;

    if (ready) {
      // keep the last text readable through getOriginal()/getModified() after the models are gone
      this._content = { original: ready.original.getValue(), modified: ready.modified.getValue() };
      // Note: when a diff computation is still pending (text set a moment ago) Monaco logs
      // "Uncaught (in promise) Canceled" on dispose. It is Monaco's own CancellationError, harmless,
      // and cannot be intercepted from here when Monaco comes from a CDN (cross-origin script).
      ready.editor.dispose();
      ready.original.dispose();
      ready.modified.dispose();
    }
  }

  /** Resizes the editor to match its container on the next animation frame (avoids jank). */
  private _scheduleLayout() {
    if (this._layoutRaf !== null) return;

    this._layoutRaf = requestAnimationFrame(() => {
      this._layoutRaf = null;

      const editor = this._ready?.editor;
      if (!editor) return;

      const { width, height } = this._container.getBoundingClientRect();

      if (width === 0 || height === 0) {
        return;
      }

      editor.layout({ width, height });
    });
  }
}
