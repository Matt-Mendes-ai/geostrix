// Every lazy component in the app says when its file could not be loaded and can be asked again: they all go through lib/lazyRetry.js
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

const src = fileURLToPath(new URL("../src", import.meta.url));

test("no component is made with React.lazy outside lazyRetry.js", () => {
  const bad = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => /\.jsx?$/.test(f) && !f.endsWith("lazyRetry.js"))
    .filter((f) => /React\.lazy\(|\blazy\(\s*\(\)|import [^\n{]*\{[^}]*\blazy\b[^}]*\} from "react"/.test(fs.readFileSync(path.join(src, f), "utf8")));
  assert.deepEqual(bad, []);
});

test("retryLazy: error with Try again, every copy recovers, the adapter still applies, a dialog can be closed", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gsretry-")), out = path.join(dir, "m.mjs"), require = createRequire(import.meta.url);
  fs.writeFileSync(out, buildSync({ entryPoints: [path.join(src, "lib/lazyRetry.js")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
    external: ["react", "react/jsx-runtime"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text
    .replace(/from "(react|react\/jsx-runtime)"/g, (_m, n) => `from ${JSON.stringify(pathToFileURL(require.resolve(n)).href)}`));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { retryLazy } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;
  const part = path.join(dir, "part.mjs");
  fs.writeFileSync(part, "export const Named = ({ name }) => name + ' adapted';\n");
  let calls = 0, closed = 0;
  const Part = retryLazy(async () => { calls += 1; throw new Error(`Failed to fetch dynamically imported module: ${pathToFileURL(part).href}`); }, (m) => ({ default: m.Named }));
  const two = (extra) => React.createElement(React.Suspense, { fallback: null }, React.createElement(Part, { name: "one", ...extra }), React.createElement(Part, { name: "two", ...extra }));
  let tree;
  const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 60)); });
  try {
    await act(async () => { tree = create(two({ onClose: () => { closed += 1; } })); });
    await settle();
    const buttons = () => tree.root.findAllByType("button");
    assert.equal(buttons().length, 4, "Try again and Close on each");
    await act(async () => { buttons()[1].props.onClick(); });
    assert.equal(closed, 1);
    await act(async () => { buttons()[0].props.onClick(); });
    await settle();
    await act(async () => { buttons()[0]?.props.onClick(); });
    await settle();
    assert.match(JSON.stringify(tree.toJSON()), /one adapted.*two adapted/);
    assert.equal(calls, 1);
    // a part drawn inside an SVG: a <div> there shows nothing, so the message is a <text> that asks again when clicked
    const Mark = retryLazy(async () => { throw new Error("gone"); }, undefined, true);
    let svg;
    await act(async () => { svg = create(React.createElement("svg", null, React.createElement(React.Suspense, { fallback: null }, React.createElement(Mark)))); });
    await settle();
    assert.equal(svg.root.findAllByType("div").length, 0);
    const text = svg.root.findByType("text");
    assert.equal(text.props.role, "alert");
    assert.equal(text.props.className, "ge-lazy-failed"); // and not printed (the PDF export is a print)
    assert.match(fs.readFileSync(path.join(src, "styles/app.css"), "utf8"), /@media print \{\s*text\.ge-lazy-failed \{ display: none !important; \}/);
    assert.match(String(text.props.children), /gone.*↻/);
    assert.equal(typeof text.props.onClick, "function");
    await act(async () => svg.unmount());
    assert.match(fs.readFileSync(path.join(src, "components/SectionWindow.jsx"), "utf8"), /CorePhotoSectionMarks = lazyPart\(\(\) => import\("\.\/CorePhotoSectionMarks\.jsx"\), undefined, true\)/);
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});
