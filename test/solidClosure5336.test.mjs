// TASKS.csv #5336 — Solid tools offered no Combine between two imported closed solids: it read the saved `closure` flag, which an import does not
// carry. The mesh is asked instead (once per mesh); a flag still counts, and an artificially closed shell stays its own case.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { resultClosure, surfaceClosure } from "../src/lib/solidChoices.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(path.join(root, "node_modules/.cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules/.cache/solid5336-"));
let React, renderToStaticMarkup, SolidToolsModal, OtherSolidOptions;

test.before(async () => {
  await build({
    stdin: { contents: 'export { default, OtherSolidOptions } from "./SolidToolsModal.jsx";', resolveDir: path.join(root, "src/components"), loader: "js" },
    bundle: true, platform: "node", format: "esm", outfile: path.join(dir, "solid.mjs"), jsx: "automatic", logLevel: "error", define: { "import.meta.env": "{}" },
    loader: { ".js": "jsx", ".png": "empty", ".svg": "empty", ".css": "empty", ".woff2": "empty", ".wasm": "empty" }, external: ["react", "react-dom", "react/jsx-runtime", "react-dom/server"],
    banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
  });
  React = (await import("react")).default; ({ renderToStaticMarkup } = await import("react-dom/server"));
  ({ default: SolidToolsModal, OtherSolidOptions } = await import(pathToFileURL(path.join(dir, "solid.mjs")).href));
});
test.after(() => rmSync(dir, { recursive: true, force: true }));

// a box as a surface record: flat vertices and indices; `open` leaves out one face
const record = (id, x0, { open = false, closure } = {}) => {
  const vertices = [], indices = [];
  for (const [i, j, k] of [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]) vertices.push(x0 + i * 10, j * 10, k * 10);
  for (const [a, b, c, d] of [[0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]].slice(open ? 1 : 0)) indices.push(a, b, c, a, c, d);
  return { id, name: id, vertices, indices, ...(closure === undefined ? {} : { closure }) };
};
const mesh = (s) => ({ positions: Float64Array.from(s.vertices), indices: Uint32Array.from(s.indices) });

test("the closure of a surface record: the mesh for an import, the flag where a tool set it, artificial on its own", () => {
  assert.equal(surfaceClosure(record("imported", 0)), "closed");
  assert.equal(surfaceClosure(record("imported open", 0, { open: true })), "open");
  assert.equal(surfaceClosure(record("made closed", 0, { closure: "closed" })), "closed");
  assert.equal(surfaceClosure(record("cut left open", 0, { open: true, closure: "open" })), "open");
  assert.equal(surfaceClosure(record("shell", 0, { closure: "artificial" })), "artificial");
  assert.equal(surfaceClosure(record("pit", 0, { open: true, closure: null })), "open");
  assert.equal(surfaceClosure({ id: "no mesh" }), "open");
});

// what the 3D View hands the dialog: a record with no mesh of its own, and meshOf() making new arrays at every call
const inView = (...full) => {
  const calls = [], records = full.map(({ vertices, indices, ...r }) => r);
  const meshOf = (id) => { calls.push(id); return mesh(full.find((s) => s.id === id)); };
  return { records, meshOf, calls };
};

test("in the 3D View the record has no mesh: meshOf is asked, once per record, for an imported one only", () => {
  const v = inView(record("imported", 0), record("open", 0, { open: true }), record("made closed", 0, { closure: "closed" }), record("shell", 0, { closure: "artificial" }));
  const got = () => v.records.map((r) => surfaceClosure(r, v.meshOf));
  assert.deepEqual(got(), ["closed", "open", "closed", "artificial"]);
  assert.deepEqual(got(), ["closed", "open", "closed", "artificial"]);
  assert.deepEqual(v.calls, ["imported", "open", "shell"]);
  assert.equal(surfaceClosure({ id: "not built yet" }, () => null), "open");
});

test("a saved record keeps its mesh: a second call on the same arrays does not scan the indices again", () => {
  const s = record("big", 0);
  let reads = 0;
  s.indices = new Proxy(s.indices, { get: (t, k) => { if (/^\d+$/.test(String(k))) reads++; return t[k]; } });
  surfaceClosure(s);
  const once = reads;
  assert.ok(once > 0);
  surfaceClosure(s);
  assert.equal(reads, once);
});

test("a solid made from an artificially closed one is itself marked artificial", () => {
  assert.equal(resultClosure(true, record("a", 0), record("b", 5)), "closed");
  assert.equal(resultClosure(true, record("a", 0), record("shell", 5, { closure: "artificial" })), "artificial");
  assert.equal(resultClosure(false, record("shell", 0, { closure: "artificial" })), "open");
});

const combineCard = (full) => {
  const v = inView(...full);
  const html = renderToStaticMarkup(React.createElement(SolidToolsModal, { solid: v.records[0], surfaces: v.records, meshOf: v.meshOf, onAdd() {}, onClose() {} }));
  const card = /<button[^>]*>(?:(?!<\/button>).)*Combine with another solid/.exec(html)?.[0];
  assert.ok(card, "the Combine card is drawn");
  return !/<button[^>]*\sdisabled=""[^>]*>(?:(?!<button).)*$/.test(card);
};

test("two imported closed solids can be combined; with an imported open one, Combine is off", () => {
  assert.equal(combineCard([record("a", 0), record("b", 5)]), true);
  assert.equal(combineCard([record("a", 0), record("b", 5, { open: true })]), false);
});

test("the list of other solids: an imported open one still says (not closed), an artificial one says so", () => {
  const v = inView(record("shut", 0), record("holed", 0, { open: true }), record("shell", 0, { closure: "artificial" }));
  const html = renderToStaticMarkup(React.createElement("select", null, React.createElement(OtherSolidOptions, { solids: v.records, meshOf: v.meshOf })));
  assert.match(html, />shut<\/option>/);
  assert.match(html, />holed \(not closed\)<\/option>/);
  assert.match(html, />shell \(closed artificially\)<\/option>/);
});
