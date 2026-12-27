// TASKS.csv #5845 — an automatic result box keeps clear of the ones placed by hand, in the section window's Report look and on a Cross-section
// sheet. Hand-placed boxes stay put, no other box moves unless one covers it, and it is the only one that does. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { sectionSheetData, sheetSectionFit } from "../src/lib/sectionSheetData.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const hole = (id, dx) => ({ hole_id: id, trace: [{ md: 0, x: 1050 + dx, y: 5000, z: 300 }, { md: 100, x: 1090 + dx, y: 5000, z: 208 }, { md: 200, x: 1130 + dx, y: 5004, z: 119 }] });
const points = (id, grade) => [30, 90, 150].flatMap((top, k) => [0, 2].map((d) => ({ hole_id: id, md: top + d + 1, assay: { sym: "Au", from: top + d, to: top + d + 2, value: grade + k, u: "g/t" } })));
const data = { holes: [hole("DH-1", 0), hole("DH-2", 110)], points: [...points("DH-1", 2), ...points("DH-2", 6)], intervals: [], contacts: [], labels: {}, title: "Made up", project: { name: "Made up" },
  section: { id: "p", ax: 1000, ay: 5000, bx: 1350, by: 5000, azimuth: 90, corridor: 14, lengthM: 350 }, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0 } };

async function renderer() {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-hb5845-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  return (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
}
// each box by its key: "box:DH-1|30"
const boxes = (svg) => new Map(svg.split('data-result-box=""').slice(1).map((s) => {
  const b = s.split("</g>")[0], r = b.match(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/), t = [...b.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
  return [`box:${t[0]}|${Number(t.join(" ").match(/from ([\d.]+)/)[1])}`, { x: +r[1], y: +r[2], w: +r[3], h: +r[4] }];
}));
const over = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const sheetProps = () => { const sd = sectionSheetData(data); return { data: sd, sheet: { w: 760, h: 620, fit: sheetSectionFit(sd, 760, 620, [500, 1000, 2000, 2500, 5000]), colour: "none", marks: sd.marks, rocks: sd.rocks, results: sd.results } }; };

for (const [where, props] of [["the Report window", () => ({ data })], ["a Cross-section sheet", sheetProps]]) {
  test(`#5845 in ${where}: a box dropped on another moves that one aside, and no other`, async () => {
    const render = await renderer(), draw = (offsets) => boxes(render({ ...props(), labels: { offsets } }));
    const auto = draw({});
    assert.ok(auto.size >= 4, `${auto.size} boxes`);
    const keys = [...auto.keys()];
    let tried = 0;
    for (const hand of keys) for (const under of keys) {
      if (hand === under) continue;
      const start = draw({ [hand]: [0, 0] }).get(hand), target = auto.get(under);
      if (!start || !target) continue;
      // placed by hand a little off the middle of another box
      const offset = [target.x - start.x + 12, target.y - start.y + 8], now = draw({ [hand]: offset });
      const h = now.get(hand);
      assert.ok(Math.abs(h.x - start.x - offset[0]) < 0.6 && Math.abs(h.y - start.y - offset[1]) < 0.6, `${hand} stays where it was put`);
      for (const [key, b] of now) if (key !== hand) assert.ok(!over(h, b), `${key} under ${hand} (put on ${under})`);
      for (const [key, b] of now) {
        if (key === hand || over(h, auto.get(key) || b)) continue; // one it covers may move
        assert.deepEqual(b, auto.get(key), `${key} moved though ${hand} does not cover it (put on ${under})`);
      }
      const list = [...now.values()];
      assert.ok(!list.some((a, i) => list.slice(i + 1).some((b) => over(a, b))), `boxes on each other with ${hand} on ${under}`);
      tried++;
    }
    assert.ok(tried >= 6, `${tried} drops tried`);
  });

  test(`#5845 in ${where}: a box placed clear of the others moves none of them`, async () => {
    const render = await renderer(), auto = boxes(render(props())), key = [...auto.keys()][0];
    const start = boxes(render({ ...props(), labels: { offsets: { [key]: [0, 0] } } })).get(key);
    const at = auto.get(key), now = boxes(render({ ...props(), labels: { offsets: { [key]: [at.x - start.x, at.y - start.y] } } }));
    assert.deepEqual([...now.keys()].sort(), [...auto.keys()].sort());
    for (const [k, b] of now) assert.ok(Math.abs(b.x - auto.get(k).x) < 0.6 && Math.abs(b.y - auto.get(k).y) < 0.6, k);
  });
}
