// TASKS.csv #5714 — two leftovers of the section Report look: with no assay element ticked it showed no results and did not say why; and a
// list cut at six ended "+2 more" with room to spare, without saying what the two were. Made-up numbers only.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-left5714-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (data, more) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, geomRef: { current: null }, ...more }));
}

// one steep hole with `runs` separate results, the grade falling down the hole, so the list is in depth order
function section(runs, more = {}) {
  const len = runs * 20 + 20, trace = Array.from({ length: 11 }, (_, k) => ({ x: 100 + k, y: 0, z: 1000 - (k / 10) * len, md: (k / 10) * len }));
  const points = Array.from({ length: runs * 2 + 1 }, (_, i) => ({ hole_id: "MU-101", md: i * 10 + 5, assay: { sym: "Au", from: i * 10, to: i * 10 + 10, value: i % 2 ? 40 - i / 2 : 0.01, u: "ppm" } }));
  return { holes: [{ hole_id: "MU-101", trace }], points, section: { ax: 0, ay: 0, bx: 400, by: 0, azimuth: 90, lengthM: 400 }, bestRule: { sym: "Au", cutoff: 1 }, ...more };
}
const listed = (svg) => [...svg.matchAll(/>MU-101: [^<]*<\/text>/g)].length;

test("#5714 no element ticked: the report says so; with one ticked, or no assays, it does not", async (t) => {
  const draw = await bundle(t);
  const none = section(3, { points: [] });
  assert.match(draw({ ...none, noElement: true }), />No assay element ticked\.<\/text>/);
  assert.doesNotMatch(draw(none), /No assay element/);
  assert.doesNotMatch(draw(section(3)), /No assay element/);
  assert.match(readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8"), /noElement: assays\.length > 0 && !assayDisplayElements\.length/);
});

test("#5714 results with no box are all listed when there is room, up to twelve; the rest are said to rank lower", async (t) => {
  const draw = await bundle(t), labels = { block: "below", boxes: 1 };
  const eight = draw(section(9), { labels });
  assert.equal(listed(eight), 8);
  assert.doesNotMatch(eight, /more/);
  const many = draw(section(20), { labels });
  assert.equal(listed(many), 12);
  assert.match(many, /\+7 more, lower grade × length/);
});
