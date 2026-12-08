import { Routes, Route, Link } from "react-router-dom";
import MonacoDiffDemoAttr from "./pages/MonacoDiffDemoAttr";
import MonacoDiffDemo from "./pages/MonacoDiffDemo";
import MonacoDiffMergeDemo from "./pages/MonacoDiffMergeDemo";

import "./App.css";

/**
 * Pages outside of this React app (plain html files of the repository). The app is served from
 * <repo root>/vite-project/dist/, also on GitHub Pages where the root is not "/", so the root is taken
 * from the current url. Under the vite dev server (dev.sh) these pages are not served.
 */
const REPO_ROOT = window.location.pathname.match(/^(.*)\/vite-project\/dist/)?.[1] ?? "";

const STATIC_PAGES: { path: string; label: string }[] = [
  { path: "index.html", label: "Main index of the repository" },
  { path: "docs/api.html", label: "API Reference" },
  { path: "web-component/manager/index.html", label: "MonacoDiffManager (no custom element)" },
  {
    path: "web-component/web-component/from-scripts/index.html",
    label: "<composite-monaco-diff> - content in <script> children",
  },
  {
    path: "web-component/web-component/from-js/index.html",
    label: "<composite-monaco-diff> - content from JavaScript",
  },
  {
    path: "web-component/web-component/merge/index.html",
    label: "<composite-monaco-diff> - selective merge (accept / reject changes)",
  },
  {
    path: "web-component/web-component/resolve/index.html",
    label: "<composite-monaco-diff resolve> - arrows on both sides + manual editing",
  },
  { path: "web-component/urlchange/index.html", label: "urlchange - form state in the query string" },
  ...[1, 2, 3, 4, 5].map((n) => ({ path: `docs/example${n}.html`, label: `docs/example${n}.html` })),
];

function Home() {
  return (
    <div className="homepage" style={{ padding: "40px" }}>
      <h1>Monaco Diff React Demos</h1>
      <nav>
        <ul>
          <li>
            <Link to="/composite-monaco-diff" data-testid="composite-monaco-diff-demo" className="gcp-css">
              Monaco Diff Demo
            </Link>
          </li>
          <li>
            <Link to="/composite-monaco-diff-attr" data-testid="composite-monaco-diff-demo-attr" className="gcp-css">
              Monaco Diff Demo Attr
            </Link>
          </li>
          <li>
            <Link to="/composite-monaco-diff-merge" data-testid="composite-monaco-diff-demo-merge" className="gcp-css">
              Monaco Diff Demo Merge (accept / reject changes)
            </Link>
          </li>
        </ul>
      </nav>
      <h2>Web component demos (plain html)</h2>
      <nav>
        <ul>
          {STATIC_PAGES.map(({ path, label }) => (
            <li key={path}>
              <a href={`${REPO_ROOT}/${path}`} data-testid={`static-${path}`} className="gcp-css">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}

function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/composite-monaco-diff" element={<MonacoDiffDemo />} />
      <Route path="/composite-monaco-diff-attr" element={<MonacoDiffDemoAttr />} />
      <Route path="/composite-monaco-diff-merge" element={<MonacoDiffMergeDemo />} />
    </Routes>
  );
}

export default App;
