import type { ComponentType } from "react";

import { useLocationSearch } from "../queryparams/react/useQueryParams.ts";

import { Tabs, Tab } from "./tabs/Tabs.tsx";

import { demos, sourceUrl } from "../../../demo/demos.js";
import { techIcons, techNames } from "../../../demo/techIcons.js";
import { demo, useKnobs, usePage } from "./current.ts";

import type { Knob, KnobValue } from "../../../demo/demos.js";

/**
 * Shell of every React demo page: the same header, texts, controls and tabs as in the native JS flavour
 * (demo/vanilla/page.ts), from the same registry (demo/demos.ts).
 *
 * The example is a component from ./examples/<slug>.tsx. The values of the controls above it are its props,
 * and they are kept in the url together with the open tab (queryParams, demo/urlState.ts): the example
 * itself knows nothing about the url.
 */
type Props = {
  Example: ComponentType<Record<string, KnobValue>>;
  /** text of the file of the example */
  source: string;
};

function KnobControl({
  knob,
  value,
  onChange,
}: {
  knob: Knob;
  value: KnobValue;
  onChange: (value: KnobValue) => void;
}) {
  const testId = `knob-${knob.name}`;

  if (knob.type === "select") {
    return (
      <div className="input-wrapper">
        <select id={knob.name} data-testid={testId} value={String(value)} onChange={(e) => onChange(e.target.value)}>
          {knob.values.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        <label htmlFor={knob.name}>{knob.label}</label>
      </div>
    );
  }

  if (knob.type === "range") {
    return (
      <div className="knob-range">
        <label htmlFor={knob.name}>
          {knob.label}: {String(value)}
          {knob.unit}
        </label>
        <input
          type="range"
          id={knob.name}
          data-testid={testId}
          min={knob.min}
          max={knob.max}
          step={knob.step}
          value={Number(value)}
          onChange={(e) => onChange(Number(e.target.value))}
        />
      </div>
    );
  }

  return (
    <div className="checkbox-wrapper">
      <input
        type="checkbox"
        id={knob.name}
        data-testid={testId}
        checked={Boolean(value)}
        onChange={(e) => onChange(e.target.checked)}
      />
      <label htmlFor={knob.name}>{knob.label}</label>
    </div>
  );
}

export default function Page({ Example, source }: Props) {
  const { params, setParam } = usePage();

  const { params: values, setParam: setKnob } = useKnobs();

  // whole query string, for the link to the other flavour: it opens exactly in the same state
  const search = useLocationSearch();

  const index = demos.indexOf(demo);
  const prev = demos[index - 1];
  const next = demos[index + 1];
  const knobs = demo.knobs ?? [];

  return (
    <>
      <nav className="nav">
        <span
          className="tech-icon"
          role="img"
          title={techNames.react}
          aria-label={techNames.react}
          dangerouslySetInnerHTML={{ __html: techIcons.react }}
        />
        <h1>
          {index + 1}. {demo.title}
        </h1>
        <span className="flavour">React</span>
        {/* the page without its query string: every state kept in the url back to its default */}
        <a
          href={`./${demo.slug}.html`}
          className="gcp-css"
          data-testid="reset"
          title="this page without its query string: every state back to its default"
        >
          reset
        </a>
        <a href="../../../index.html" className="gcp-css secondary" data-testid="up">
          up ..
        </a>
        <a
          href={`../../../demo/vanilla/${demo.slug}.html${search}`}
          className="gcp-css secondary"
          id="other-flavour"
          data-testid="other-flavour"
        >
          the same in native JS
        </a>
        <a
          href={sourceUrl(`vite-project/src/demo/examples/${demo.slug}.tsx`)}
          className="gcp-css secondary"
          target="_blank"
        >
          source
        </a>
        <span className="spacer"></span>
        {prev && (
          <a href={`./${prev.slug}.html`} className="gcp-css secondary" data-testid="prev">
            &larr; {index}. {prev.title}
          </a>
        )}
        {next && (
          <a href={`./${next.slug}.html`} className="gcp-css secondary" data-testid="next">
            {index + 2}. {next.title} &rarr;
          </a>
        )}
      </nav>
      <alert-box type="note" className="intro gcp-css" dangerouslySetInnerHTML={{ __html: demo.intro }} />
      <Tabs id="tabs" index={params.tab} onChange={(tab) => setParam("tab", tab)}>
        <Tab label={<span data-testid="tab-demo">Demo</span>}>
          {knobs.length > 0 && (
            <form className="knobs gcp-css" id="knobs">
              {knobs.map((knob) => (
                <KnobControl
                  key={knob.name}
                  knob={knob}
                  value={values[knob.name]}
                  onChange={(value) => setKnob(knob.name, value)}
                />
              ))}
            </form>
          )}
          <div className={demo.styled === false ? "example" : "example gcp-css"} id="example">
            <Example {...values} />
          </div>
        </Tab>
        <Tab label={<span data-testid="tab-code">Code</span>} className="code">
          <p className="cue gcp-css">
            The component which runs on this page:{" "}
            <a href={sourceUrl(`vite-project/src/demo/examples/${demo.slug}.tsx`)} target="_blank">
              {demo.slug}.tsx
            </a>
            .{knobs.length > 0 && " Its props are the controls above the example."} In your project:{" "}
            <code>npm install composite-monaco-diff</code>
          </p>
          <ace-editor lang="tsx" readonly="" value={source} data-testid="code"></ace-editor>
        </Tab>
      </Tabs>
    </>
  );
}
