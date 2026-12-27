// TASKS.csv #5806 — a result box's leader could run across another box (two results stacked in one hole: the upper box's leader through the lower box).
// Two such boxes now change places, or one steps aside. No box is lost for it, the figure grows no further and nothing lands on a hole. Made-up figures.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { FIGURES, measure } from "./helpers/figures5714.mjs";
import { leaderFaults } from "./helpers/sectionOverlaps.mjs";

const PRINT = { textScale: 1.63, printing: true };

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-lb5806-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", packages: "external", loader: { ".js": "jsx" } }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (name, more) => {
    const { data, contacts } = FIGURES[name]();
    const svg = renderToStaticMarkup(React.createElement(SectionReport, { data, contacts, svgRef: null, ...more }));
    return { ...leaderFaults(svg), view: measure(svg).view };
  };
}

test("#5806 stacked boxes on the long section: fewer leaders run across a box (4 on screen and 2 in print before), at no cost", async (t) => {
  const draw = await bundle(t);
  const screen = draw("long"), print = draw("long", PRINT);
  assert.ok(screen.over.length <= 2, `screen: ${screen.over.join("; ")}`);
  assert.deepEqual(print.over, [], "print");
  for (const [f, view] of [[screen, "900x612"], [print, "900x1138" /* #5855: its title block is drawn larger */]]) assert.deepEqual([f.boxes, f.crossed, f.holes, f.view], [8, 0, 0, view]);
  for (const name of ["five", "twelve", "deep"]) for (const more of [{}, PRINT]) assert.deepEqual(draw(name, more).over, [], name);
});
