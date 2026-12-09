import { demos } from "../../../demo/demos.js";

import "../../../gcp-css.css";
import "../../../demo/demo.css";

/**
 * ../../index.html: list of the React demo pages, for the dev server of Vite. The dashboard of the project
 * (both flavours, served by ../../../server.ts) is ../../../index.html.
 */
document.getElementById("root")!.innerHTML = `
<div class="home gcp-css">
  <h1>composite-monaco-diff - React demos</h1>
  <p>
    The dashboard with both flavours of every demo:
    <a href="../../index.html" data-testid="dashboard">index.html in the root of the repository</a>.
  </p>
  <ol class="links">
    ${demos.map((demo) => `<li><a href="./react/${demo.slug}.html" data-testid="react-${demo.slug}">${demo.title}</a></li>`).join("")}
  </ol>
</div>`;
