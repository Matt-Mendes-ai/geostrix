// TASKS.csv #5701 — on five steep holes two leaders crossed over the middle, a box stood across the figure from its hole, and boxes covered holes
// while there was free room. Made-up porphyry (test/helpers/porphyry5701.mjs).
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { placeBoxes, densify } from "../src/lib/sectionReport.js";
import { porphyry, fourHoles } from "./helpers/porphyry5701.mjs";
import { FIG_VALUES } from "../src/help/diagrams/figureStyle.js";

const item = (key, x, y) => ({ key, x, y, w: 100, h: 40, bar: densify([[x, y - 8], [x, y + 8]], 4) });
const turn = (a, b, c) => Math.sign((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]));
const cross = ([a, b], [c, d]) => turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

test("a box stays on its hole's side, though there is room nearer across the middle", () => {
  const taken = []; // holes: everything left of the middle but a column far out
  for (let x = 60; x <= 300; x += 6) for (let y = 0; y <= 300; y += 6) taken.push([x, y]);
  taken.push([600, 150]); // the middle is at 330
  const got = placeBoxes([item("a", 310, 150)], { frame: { x: -100, y: 0, w: 700, h: 300 }, taken }).get("a");
  assert.ok(got.x >= 260, "near the middle either side will do");
  const left = placeBoxes([item("a", 200, 150)], { frame: { x: -100, y: 0, w: 700, h: 300 }, taken }).get("a");
  assert.ok(left.x + 50 < 330 && left.x + 100 <= 60, `${left.x}: clear of the holes, on the left`);
});

test("five steep holes: no leaders cross, each box on its hole's side, none over a hole", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-sr5701p-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  const contents = 'export { default } from "./SectionReport.jsx"; export { layoutStats } from "../lib/sectionReport.js";';
  writeFileSync(out, buildSync({ stdin: { contents, resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport, layoutStats } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { data, contacts } = porphyry();
  const draw = (more) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, geomRef: null, contacts, ...more }));
  const svg = draw();
  // the work is pinned by count, not time: one layout, and no more places tried than this (2 366 when written; 10 613 with the lines of #5805, whose taller boxes no longer all stand on the section)
  assert.equal(layoutStats.runs, 1);
  assert.ok(layoutStats.tried < 12000, `${layoutStats.tried} places tried`);
  // drawn again, and with a box dragged to another place: nothing is worked out again
  draw();
  assert.equal(layoutStats.runs, 1, "worked out again");
  // #5714: a box placed by hand is measured from where it stood on the section alone: worked out once more, then kept
  draw({ labels: { offsets: { [`box:PX-101|96`]: [40, -30] } }, onMoveLabel: () => {} });
  draw({ labels: { offsets: { [`box:PX-101|96`]: [80, -10] } }, onMoveLabel: () => {} });
  assert.equal(layoutStats.runs, 2);
  draw({ textScale: 1.2 }); // a setting that changes the boxes' size does
  assert.equal(layoutStats.runs, 3);
  const before = layoutStats.tried, long = fourHoles();
  draw({ data: long.data, contacts: long.contacts });
  // #5714: on the section a box would lie over a hole here, so a second layout with room beside it (19 983 when written)
  assert.ok(layoutStats.tried - before < 23000, `${layoutStats.tried - before} places tried on the heaviest figure`);

  const boxes = [...svg.matchAll(/<g data-result-box="".*?<line x1="(-?[\d.]+)" y1="(-?[\d.]+)" x2="(-?[\d.]+)" y2="(-?[\d.]+)".*?<rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="(-?[\d.]+)" height="(-?[\d.]+)".*?<text [^>]*>([^<]*)<\/text>/g)]
    .map((m) => ({ lead: [[+m[1], +m[2]], [+m[3], +m[4]]], x: +m[5], y: +m[6], w: +m[7], h: +m[8], id: m[9] }));
  assert.equal(boxes.length, 6);
  for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(!cross(a.lead, b.lead), `leaders of ${a.id} and ${b.id} cross`);
  const middle = boxes.find((b) => b.id === "PX-103").lead[1][0]; // the upright hole in the middle
  for (const b of boxes.filter((o) => o.id !== "PX-103")) assert.equal(b.x + b.w / 2 < middle, b.lead[1][0] < middle, `${b.id} on its own side`);
  const holes = [...svg.matchAll(new RegExp(`<polyline points="([^"]+)"(?: fill="none")? stroke="(?:#2b4a85" stroke-width="2\\.6"|${FIG_VALUES.light.ink}" stroke-width="2")`, "g"))].map((m) => densify(m[1].split(" ").map((p) => p.split(",").map(Number)), 3));
  assert.equal(holes.length, 5, "the five hole traces");
  for (const b of boxes) assert.ok(!holes.some((h) => h.some(([x, y]) => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h)), `${b.id} covers a hole`);
});
