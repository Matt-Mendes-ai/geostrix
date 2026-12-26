// TASKS.csv #5800 — a hole entered twice (two collar rows with one id) counted as two holes in the status bar and the HOLES list. Made-up holes only.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { holeCount } from "../src/lib/collarAttrs.js";
import { holesCount } from "../src/lib/sidePanelTabs.js";

const COLLARS = [{ hole_id: "SYN-1", x: 1 }, { hole_id: "SYN-2", x: 2 }, { hole_id: "SYN-1", x: 3 }];

test("#5800 a hole entered twice is one hole in the counts", () => {
  assert.equal(holeCount(COLLARS), 2);
  assert.equal(holeCount([]), 0);
  assert.deepEqual(holesCount(COLLARS, {}), { total: 2, shown: 2, some: false, text: "2" });
  assert.deepEqual(holesCount(COLLARS, { "SYN-1": false }), { total: 2, shown: 1, some: true, text: "1/2" });
});

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-twice5800-"));
const store = { name: "store", setup(b) {
  b.onResolve({ filter: /lib\/store\.jsx$/ }, () => ({ path: "store", namespace: "stub" }));
  b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({ contents: "export const useStore = () => ({ setCollars() {} });", loader: "js" }));
} };
async function component(file, name) {
  const r = await build({ entryPoints: [path.join(here, "..", "src", "modules", "viewer", file)], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", loader: { ".js": "jsx" }, external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "three"], logLevel: "silent", plugins: name === "default" ? [store] : [] });
  const out = path.join(dir, `${file}.mjs`);
  writeFileSync(out, r.outputFiles[0].text);
  return (await import(pathToFileURL(out).href))[name];
}
const draw = async (C, props) => (await import("react-dom/server")).renderToStaticMarkup((await import("react")).default.createElement(C, props));

test("#5800 the holes list has one row for it", async () => {
  const html = await draw(await component("ViewerParts.jsx", "HoleRowList"), { holes: COLLARS, filterKey: "", visibleHoles: {}, onToggle() {}, onOpenStripLog() {} });
  assert.equal((html.match(/role="listitem"/g) || []).length, 2);
});

test("#5800 the filter box counts holes, not rows", async () => {
  const html = await draw(await component("HoleFilterBar.jsx", "default"), { collars: COLLARS, filter: "", setFilter() {}, visibleHoles: {}, setVisibleHoles() {} });
  assert.match(html, />Check 2</);
  assert.match(html, />Uncheck 2</);
  assert.match(html, />2 of 2 checked</);
});

test("#5800 the status bar and the list's heading count holes the same way", () => {
  const src = (f) => readFileSync(path.join(here, "..", "src", f), "utf8");
  assert.match(src("App.jsx"), /\{tr\("Holes:"\)\} <span className="val">\{holeCount\(collars\)\}<\/span>/);
  assert.match(src("modules/ViewerModule.jsx"), /tr\("Holes \(\{n\}\)", \{ n: holeCount\(collars\) \}\)/);
});
