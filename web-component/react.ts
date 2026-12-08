/**
 * React wrapper for `<composite-monaco-diff>`.
 *
 *   import { MonacoDiff } from "composite-monaco-diff/react";
 *
 *   <MonacoDiff theme="vs-dark" language="javascript" original={a} modified={b} />
 *
 *   // editable + controlled:
 *   <MonacoDiff editable modified={text} onChange={({ modified }) => setText(modified)} />
 *
 *   // access to the element / Monaco:
 *   const ref = useRef<MonacoDiffElement>(null);
 *   <MonacoDiff ref={ref} />
 *   const { editor, monaco } = await ref.current.whenReady();
 *
 *   // selective merge: accept / reject single changes, the methods are on the element (ref)
 *   <MonacoDiff
 *     ref={ref}
 *     original={a}
 *     modified={b}
 *     onChangesUpdate={({ changes }) => setChanges(changes)}
 *     onResultChange={({ result }) => setResult(result)}
 *   />
 *   ref.current.acceptChange(changes[0].id);
 *
 * Important:
 *   - `react` is an optional peer dependency of the package; this file is the only one that needs it.
 *   - `theme` is global in Monaco (all Monaco editors on the page change), see composite-monaco-diff.ts.
 *   - `language` is the shared language; `originalLanguage` / `modifiedLanguage` win over it per side.
 *   - Without `editable` the editor is a read-only viewer and `onChange` never fires.
 *   - Props are pushed to the element synchronously in a layout effect, so the first editor model is
 *     created with the right text already (no empty first frame).
 */
import * as React from "react";
import "./composite-monaco-diff.js";
import type { MonacoDiffElement } from "./composite-monaco-diff.js";
import type {
  MonacoDiffChange,
  MonacoDiffChangesEvent,
  MonacoDiffContent,
  MonacoDiffResolveEvent,
  MonacoDiffResultEvent,
} from "./MonacoDiffManager.js";

export type {
  MonacoDiffElement,
  MonacoDiffContent,
  MonacoDiffChange,
  MonacoDiffChangesEvent,
  MonacoDiffResolveEvent,
  MonacoDiffResultEvent,
};

export type MonacoDiffProps = {
  className?: string;
  style?: React.CSSProperties;
  id?: string;

  /** Monaco theme. Global: changes every Monaco editor on the page. */
  theme?: string;
  /** Shared language of both sides. */
  language?: string;

  original?: string;
  modified?: string;
  /** Wins over `language` for the original side. */
  originalLanguage?: string;
  /** Wins over `language` for the modified side. */
  modifiedLanguage?: string;

  /** Allow typing in the modified side. Default: false (viewer). */
  editable?: boolean;
  /**
   * Resolve mode: both sides editable, an arrow per difference on each side copies the block to the other
   * side. Done when `original === modified` in `onChange`. See composite-monaco-diff.ts.
   */
  resolve?: boolean;
  /** Called when the user edits the text (requires `editable` or `resolve`). */
  onChange?: (content: MonacoDiffContent) => void;

  /** The list of changes is different: a diff was computed for new texts, or a status changed. */
  onChangesUpdate?: (event: MonacoDiffChangesEvent) => void;
  /** One change was accepted or rejected (through the ref: `ref.current.acceptChange(id)`...). */
  onChangeResolve?: (event: MonacoDiffResolveEvent) => void;
  /** The merged text (`ref.current.getResult()`) is different. */
  onResultChange?: (event: MonacoDiffResultEvent) => void;

  children?: React.ReactNode;
};

export const MonacoDiff: React.ForwardRefExoticComponent<MonacoDiffProps & React.RefAttributes<MonacoDiffElement>> =
  React.forwardRef<MonacoDiffElement, MonacoDiffProps>(function MonacoDiff(props, ref) {
    const {
      theme,
      language,
      original,
      modified,
      originalLanguage,
      modifiedLanguage,
      editable,
      resolve,
      onChange,
      onChangesUpdate,
      onChangeResolve,
      onResultChange,
      children,
      ...rest
    } = props;

    const internalRef = React.useRef<MonacoDiffElement | null>(null);

    const setRef = React.useCallback(
      (node: MonacoDiffElement | null) => {
        internalRef.current = node;
        if (typeof ref === "function") {
          ref(node);
        } else if (ref) {
          ref.current = node;
        }
      },
      [ref],
    );

    const handlersRef = React.useRef({ onChange, onChangesUpdate, onChangeResolve, onResultChange });
    handlersRef.current = { onChange, onChangesUpdate, onChangeResolve, onResultChange };

    // Layout effect declared BEFORE the one that pushes the texts: the listeners have to be there when
    // `original` is assigned (first `resultchange`) and when the first diff arrives (first `changesupdate`).
    React.useLayoutEffect(() => {
      const el = internalRef.current;
      if (!el) return;

      // the events also bubble up from other elements when children are rendered inside
      const own = (event: Event) => event.target === el;

      const listeners: Record<string, (event: Event) => void> = {
        change: (event) => {
          if (own(event)) handlersRef.current.onChange?.((event as CustomEvent<MonacoDiffContent>).detail);
        },
        changesupdate: (event) => {
          if (own(event)) {
            handlersRef.current.onChangesUpdate?.((event as CustomEvent<MonacoDiffChangesEvent>).detail);
          }
        },
        changeresolve: (event) => {
          if (own(event)) {
            handlersRef.current.onChangeResolve?.((event as CustomEvent<MonacoDiffResolveEvent>).detail);
          }
        },
        resultchange: (event) => {
          if (own(event)) {
            handlersRef.current.onResultChange?.((event as CustomEvent<MonacoDiffResultEvent>).detail);
          }
        },
      };

      for (const [type, listener] of Object.entries(listeners)) {
        el.addEventListener(type, listener);
      }
      return () => {
        for (const [type, listener] of Object.entries(listeners)) {
          el.removeEventListener(type, listener);
        }
      };
    }, []);

    // Text: only real strings are forwarded (a broken URL decoder handing over null must not reach Monaco).
    React.useLayoutEffect(() => {
      const el = internalRef.current;
      if (!el) return;
      if (typeof original === "string" && el.original !== original) el.original = original;
      if (typeof modified === "string" && el.modified !== modified) el.modified = modified;
    }, [original, modified]);

    // Per-side languages. The shared `language` travels as an attribute; the element applies one
    // precedence rule (per-side wins), so the order in which these change does not matter.
    React.useLayoutEffect(() => {
      const el = internalRef.current;
      if (!el) return;
      el.originalLanguage = originalLanguage;
      el.modifiedLanguage = modifiedLanguage;
    }, [originalLanguage, modifiedLanguage]);

    const wcProps: Record<string, unknown> = { ...rest, ref: setRef };

    if (theme !== undefined) wcProps["theme"] = theme;
    if (language !== undefined) wcProps["language"] = language;
    // "" / undefined instead of true / false: React 18 would stringify `false` into editable="false"
    if (editable) wcProps["editable"] = "";
    if (resolve) wcProps["resolve"] = "";

    return React.createElement("composite-monaco-diff", wcProps, children);
  });

export default MonacoDiff;
