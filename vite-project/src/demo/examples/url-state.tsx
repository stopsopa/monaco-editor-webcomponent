// the text of an editor is long: it is kept in the url compressed
import LZString from "lz-string";

import { MonacoDiff } from "composite-monaco-diff/react";

// https://github.com/stopsopa/queryParams - typed state in the query string
import { createUseQueryParams } from "../../queryparams/react/useQueryParams.ts";

const languages = ["javascript", "typescript", "json", "css"];

const before = `const config = {
  name: "demo",
  version: "1.0.0",
};`;

const after = `const config = {
  name: "demo",
  version: "1.1.0",
  port: 8080,
};`;

// Which editors exist: ?i=1,2
// A param of its own: an editor with everything at default has no key in the url, so the list of editors
// can not be read from the keys which are there.
const { useQueryParams: useList } = createUseQueryParams({
  ids: {
    default: [1] as number[],
    key: "i",
    encode: (value) => value.join(","),
    decode: (value) =>
      value
        .split(",")
        .filter(Boolean)
        .map(Number)
        .filter((id) => Number.isInteger(id) && id > 0),
  },
});

// State of one editor: ?l-2=json&m-2=N4Ig...   The second argument makes the keys of every editor its own
const { useQueryParams: useEditor } = createUseQueryParams(
  {
    language: {
      default: "javascript",
      key: "l",
      encode: (value) => value,
      // the url is user input: only a known language
      decode: (value) => (languages.includes(value) ? value : "javascript"),
    },
    modified: {
      default: after,
      key: "m",
      fastChanging: true, // typing
      encode: (value) => LZString.compressToEncodedURIComponent(value),
      decode: (value) => {
        const text = LZString.decompressFromEncodedURIComponent(value) ?? "";
        // damaged value (it is not what encode() gives for this text): just throw, the default is used then
        if (LZString.compressToEncodedURIComponent(text) !== value) throw new Error("not lz-string");
        return text;
      },
    },
  },
  (key, id: number) => `${key}-${id}`,
);

function Editor({ id, onRemove }: { id: number; onRemove: (id: number) => void }) {
  // the url is the state: no useState, the component rerenders when its own keys change
  const { params, setParam, remove } = useEditor(id);

  return (
    <section>
      <p>
        <strong>Editor {id}</strong>
        <select
          aria-label={`Language of editor ${id}`}
          value={params.language}
          onChange={(event) => setParam("language", event.target.value)}
        >
          {languages.map((language) => (
            <option key={language} value={language}>
              {language}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="secondary"
          onClick={() => {
            remove(); // l-N and m-N out of the url
            onRemove(id);
          }}
        >
          Remove
        </button>
      </p>
      <div style={{ height: 220 }}>
        <MonacoDiff
          editable
          language={params.language}
          original={before}
          modified={params.modified}
          onChange={({ modified }) => setParam("modified", modified)}
        />
      </div>
    </section>
  );
}

export default function UrlState() {
  const { params, setParam } = useList();

  const { ids } = params;

  return (
    <>
      <p>
        <button type="button" id="add" onClick={() => setParam("ids", [...ids, Math.max(0, ...ids) + 1])}>
          Add an editor
        </button>
      </p>

      <div id="list">
        {ids.map((id) => (
          <Editor
            key={id}
            id={id}
            onRemove={(removed) =>
              setParam(
                "ids",
                ids.filter((other) => other !== removed),
              )
            }
          />
        ))}
      </div>
    </>
  );
}
