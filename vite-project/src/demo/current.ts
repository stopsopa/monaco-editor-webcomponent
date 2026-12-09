import { createUseQueryParams } from "../queryparams/react/useQueryParams.ts";

import { demos } from "../../../demo/demos.js";
import { knobsConfig, pageConfig } from "../../../demo/urlState.js";

import type { Demo } from "../../../demo/demos.js";

/**
 * The demo of the current page (which one: <html data-demo="slug"> in react/<slug>.html) and the hooks for
 * what the page keeps in the url. Here, at module level, because a hook factory is called once and never
 * inside a component.
 */
const slug = document.documentElement.dataset.demo;

const found = demos.find((demo) => demo.slug === slug);

if (!found) {
  throw new Error(`vite-project/src/demo/current.ts error: unknown demo >${slug}<, see demo/demos.ts`);
}

export const demo: Demo = found;

// the open tab: ?t=1
export const { useQueryParams: usePage } = createUseQueryParams(pageConfig);

// controls above the example: ?l=json&th=vs-dark ...
export const { useQueryParams: useKnobs } = createUseQueryParams(knobsConfig(demo.knobs ?? []));
