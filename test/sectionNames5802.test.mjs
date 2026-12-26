// TASKS.csv #5802 — on a section Report two hole names written along their traces could cross each other. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { apartNames } from "../src/lib/sectionReport.js";
import { labelClashes } from "./helpers/sectionOverlaps.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
// two holes that cross where their names are written, 72 % down, and a third well away
const hole = (hole_id, x0, x1) => ({ hole_id, minOffset: -3, maxOffset: 3, trace: [0, 1, 2, 3, 4, 5].map((i) => ({ x: x0 + ((x1 - x0) * i) / 5, y: 5000, z: 500 - 20 * i, md: 22 * i })) });
const data = {
  holes: [hole("MADE-UP-001", 1000, 1100), hole("MADE-UP-002", 1095, 1085), hole("MADE-UP-003", 1250, 1300)], points: [], intervals: [],
  section: { id: "p", ax: 950, ay: 5000, bx: 1350, by: 5000, azimuth: 90, lengthM: 400, corridor: 25 }, title: "Made up", project: { name: "Made up" }, contacts: [], labels: {},
};

test("a name that would cross another is written a little along its hole, and one that would not stays", async (t) => {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(path.join(cache, "gs-br5802-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const svg = renderToStaticMarkup(React.createElement(SectionReport, { data, contacts: [], svgRef: null, labels: {} }));
  for (const h of data.holes) assert.ok(svg.includes(`>${h.hole_id}</text>`), `${h.hole_id} is named`);
  assert.deepEqual(labelClashes(svg).names, []);
});

test("each name takes its first clear place, and its first of all where none is clear", () => {
  const fs = (n) => n, here_ = { x: 100, y: 100, ang: 30 }, across = { x: 100, y: 100, ang: -30 }, away = { x: 400, y: 100, ang: -30 };
  const set = apartNames([{ id: "A-1", spots: [here_] }, { id: "A-2", spots: [across, away] }, { id: "A-3", spots: [across, here_] }, { id: "A-4", spots: [away] }], fs);
  assert.deepEqual(set.map(({ id, x, ang }) => [id, x, ang]), [["A-1", 100, 30], ["A-2", 400, -30], ["A-3", 100, -30], ["A-4", 400, -30]]);
});

// the other half of the row: a count of result boxes on end depths, which the sweep and the title-block test use
test("a result box on an end depth is counted, and one beside it is not", () => {
  const drawing = (boxX) => `<svg viewBox="0 0 800 600"><clipPath id="f"><rect x="0" y="0" width="800" height="600"></rect></clipPath><text x="200" y="300" text-anchor="middle">240 m</text><g data-result-box=""><rect x="${boxX}" y="290" width="100" height="40"></rect></g></svg>`;
  assert.deepEqual(labelClashes(drawing(210)).depth, ["240 m"]); // over the m
  assert.deepEqual(labelClashes(drawing(230)).depth, []);
});
