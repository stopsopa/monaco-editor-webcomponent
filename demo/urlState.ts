/**
 * What the dashboard and the demo pages keep in the url (https://github.com/stopsopa/queryParams, copies:
 * demo/queryparams/ for the plain html pages, vite-project/src/queryparams/ for React).
 * The same configs are used by both flavours, so the links "the same in React" / "the same in native JS"
 * carry the query string over and the other page opens in exactly the same state.
 *
 *   ?t=1            open tab: of the dashboard (demo/home.ts) and of a demo page (0 the demo, 1 its code)
 *   ?l=json ...     controls above an example ("knobs" of a demo in ./demos.ts), every one under its own key:
 *                   s sample, l language, th theme, w width, h height, e editable, in inline
 *   ?i=1,2          demo "url-state" only, written by the example itself: which editors exist
 *   ?l-2=json       ... language of editor 2
 *   ?m-2=N4Ig...    ... text typed into editor 2, compressed with lz-string
 *
 * Only plain objects here (no import of the library): this file is loaded by both flavours.
 */
import type { Knob, KnobValue } from "./demos.js";

export const pageConfig = {
  tab: {
    default: 0,
    key: "t",
    history: "push" as const, // the back button of the browser returns to the previous tab
    encode: (value: number) => String(value),
    decode: (value: string) => (value === "1" ? 1 : 0),
  },
};

type KnobParam = {
  default: KnobValue;
  key: string;
  fastChanging?: boolean;
  encode: (value: KnobValue) => string;
  decode: (value: string) => KnobValue;
};

/** the url is user input: only what the control can produce is accepted, anything else is the default */
function knobParam(knob: Knob): KnobParam {
  if (knob.type === "select") {
    return {
      default: knob.default,
      key: knob.key,
      encode: (value) => String(value),
      decode: (value) => (knob.values.includes(value) ? value : knob.default),
    };
  }

  if (knob.type === "range") {
    return {
      default: knob.default,
      key: knob.key,
      fastChanging: true, // a slider
      encode: (value) => String(value),
      decode: (value) => {
        const number = Number(value);
        if (value.trim() === "" || !Number.isFinite(number)) return knob.default;
        return Math.min(knob.max, Math.max(knob.min, number));
      },
    };
  }

  return {
    default: knob.default,
    key: knob.key,
    encode: (value) => (value ? "1" : "0"),
    decode: (value) => value === "1",
  };
}

/** config of the controls of one demo: { language: {...}, theme: {...} } */
export function knobsConfig(knobs: readonly Knob[]): Record<string, KnobParam> {
  return Object.fromEntries(knobs.map((knob) => [knob.name, knobParam(knob)]));
}
