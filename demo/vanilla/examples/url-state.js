// https://github.com/stopsopa/queryParams - typed state in the query string
import { createQueryParams } from "../../queryparams/core/queryParams.js";
import { createLocationStore } from "../../queryparams/core/locationStore.js";

// the text of an editor is long: it is kept in the url compressed
import LZString from "https://esm.sh/lz-string@1.5.0";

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
const list = createLocationStore(
  createQueryParams({
    ids: {
      default: [1],
      key: "i",
      encode: (value) => value.join(","),
      decode: (value) =>
        value
          .split(",")
          .filter(Boolean)
          .map(Number)
          .filter((id) => Number.isInteger(id) && id > 0),
    },
  }),
);

// State of one editor: ?l-2=json&m-2=N4Ig...   The second argument makes the keys of every editor its own
const editors = createQueryParams(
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
  (key, id) => `${key}-${id}`,
);

const container = document.getElementById("list");

/** id -> function which removes the editor from the page */
const mounted = new Map();

function mount(id) {
  const store = createLocationStore(editors, id);

  const section = document.createElement("section");

  section.innerHTML = `
    <p>
      <strong>Editor ${id}</strong>
      <select aria-label="Language of editor ${id}">
        ${languages.map((language) => `<option value="${language}">${language}</option>`).join("")}
      </select>
      <button type="button" class="secondary">Remove</button>
    </p>
    <div style="height: 220px">
      <composite-monaco-diff editable></composite-monaco-diff>
    </div>`;

  const el = section.querySelector("composite-monaco-diff");
  const select = section.querySelector("select");

  el.original = before;

  // url -> editor (now, and whenever these keys change: back / forward of the browser)
  function render() {
    const { language, modified } = store.getParams();

    select.value = language;
    el.setAttribute("language", language);

    // not while the user is typing: then the editor already has this text
    if (el.modified !== modified) el.modified = modified;
  }

  const unsubscribe = store.subscribe(render);

  render();

  // editor -> url
  select.addEventListener("change", () => store.setParam("language", select.value));

  el.addEventListener("change", (event) => store.setParam("modified", event.detail.modified));

  section.querySelector("button").addEventListener("click", () => {
    store.remove(); // l-N and m-N out of the url

    list.setParam(
      "ids",
      list.getParams().ids.filter((other) => other !== id),
    );
  });

  container.append(section);

  mounted.set(id, () => {
    unsubscribe();
    store.destroy();
    section.remove();
  });
}

// url -> which editors are on the page
function renderList() {
  const { ids } = list.getParams();

  for (const [id, unmount] of mounted) {
    if (!ids.includes(id)) {
      unmount();
      mounted.delete(id);
    }
  }

  for (const id of ids) {
    if (!mounted.has(id)) mount(id);
  }
}

list.subscribe(renderList);

renderList();

document.getElementById("add").addEventListener("click", () => {
  const { ids } = list.getParams();

  list.setParam("ids", [...ids, Math.max(0, ...ids) + 1]);
});
