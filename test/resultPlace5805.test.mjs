// TASKS.csv #5805 — a section Report's result boxes say how far the result is from the section, that its length is downhole, and its true width where
// the structure was given. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { resultPlace } from "../src/lib/resultPlace.js";
import { trueWidthForIntercept } from "../src/lib/trueWidth.js";
import { noHoleDirection } from "../src/lib/desurvey.js";
import { sectionPath, unrollTrace } from "../src/lib/sectionPath.js";
import { sectionSheetData, flipSectionSheet } from "../src/lib/sectionSheetData.js";
import { reportIntercepts } from "../src/lib/sectionReport.js";

const here = path.dirname(fileURLToPath(import.meta.url));
// a hole that starts on the line (heading east) and bends 20 m to the north, its left: away from the viewer
const line = { id: "p", ax: 1000, ay: 5000, bx: 1300, by: 5000, azimuth: 90, corridor: 25 };
const bends = { hole_id: "BENDS", trace: [{ md: 0, x: 1050, y: 5000, z: 300 }, { md: 100, x: 1090, y: 5000, z: 208 }, { md: 200, x: 1130, y: 5020, z: 119 }] };
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test("the distance is taken at the result's own depth, and its sign is the side of the line", () => {
  near(resultPlace({ from: 10, to: 20 }, bends, line).off, 0);
  near(resultPlace({ from: 190, to: 200 }, bends, line).off, 19);
  near(resultPlace({ from: 150, to: 200, shownFrom: 150, shownTo: 160 }, bends, line).off, 11); // the part that is drawn
  const back = { ...line, ax: line.bx, bx: line.ax, azimuth: 270 };
  near(resultPlace({ from: 190, to: 200 }, bends, back).off, -19);
  near(resultPlace({ from: 190, to: 200 }, bends, { ...line, unitM: 0.3048 }).off, 19 * 0.3048); // a map in feet: metres, as the corridor is written
});

test("only a result in the outer quarter of the corridor is marked", () => {
  assert.equal(resultPlace({ from: 190, to: 200 }, bends, line).edge, true); // 19 of 25 m
  assert.equal(resultPlace({ from: 180, to: 190 }, bends, line).edge, false); // 17 m
  assert.equal(resultPlace({ from: 190, to: 200 }, bends, { ...line, corridor: 0 }).edge, false);
});

test("a true width needs the structure and a known direction, and is Best intercepts' own", () => {
  const plane = { dipDir: 270, dip: 60 }, row = { from: 120, to: 130 };
  assert.equal(resultPlace(row, bends, line).width, null);
  near(resultPlace(row, bends, line, { plane }).width, trueWidthForIntercept(bends.trace, 120, 130, 270, 60).trueWidth);
  assert.equal(resultPlace(row, { ...bends, noDirection: true }, line, { plane }).width, null);
  assert.equal(resultPlace({ from: 195, to: 215 }, bends, line, { plane }).width, null); // past the end of the hole
});

test("#5811 a vertical hole needs no azimuth: the section and Best intercepts agree on which holes have no direction", () => {
  const cases = [[{ dip: 90 }, false], [{ dip: -90, azimuth: "" }, false], [{ dip: 60, azimuth: 45 }, false], [{ dip: 60 }, true], [{}, true]];
  for (const [c, none] of cases) assert.equal(noHoleDirection(c, []), none, JSON.stringify(c));
  assert.equal(noHoleDirection({}, [{ depth: 30, azimuth: 45, dip: 60 }]), false);
  assert.equal(noHoleDirection({}, [{ depth: 30, azimuth: null, dip: 60 }]), true);
  const read = (f) => readFileSync(path.join(here, "..", "src", f), "utf8");
  assert.match(read("modules/viewer/drillholeScene.js"), /noHoleDirection\(c, e\.hs\) \? \{ noDirection: true \}/);
  assert.match(read("lib/trueWidth.js"), /if \(noHoleDirection\(c, stations\)\) trace\.noDirection = true;/);
});

test("on a bent line both are those of the hole in the ground", () => {
  const line2 = sectionPath([{ x: 0, y: 0 }, { x: 200, y: 0 }, { x: 200, y: 300 }]), plane = { dipDir: 300, dip: 55 };
  const world = [{ md: 0, x: 188, y: 120, z: 100 }, { md: 80, x: 180, y: 160, z: 35 }]; // beside the second leg, which runs north
  const u = unrollTrace(line2, world), bent = { bends: line2.bends, azimuths: line2.legs.map((l) => l.azimuth) }, section = { ax: 0, ay: 0, bx: line2.length, by: 0, azimuth: 90, corridor: 30 };
  const at = resultPlace({ from: 30, to: 50 }, { trace: u.points, breaks: u.breaks, world }, section, { plane, bent });
  near(at.off, 16); // 200 - 184, to the left of a line going north
  near(at.width, trueWidthForIntercept(world, 30, 50, 300, 55).trueWidth, 1e-6);
  assert.equal(resultPlace({ from: 30, to: 50 }, { trace: u.points }, section, { plane, bent }).width, null); // the hole in the ground is not known
  // #5807: outside the corner every point is nearest the bend itself, so the unrolled hole keeps no direction
  const outside = [{ md: 0, x: 215, y: -10, z: 100 }, { md: 80, x: 245, y: -45, z: 35 }], o = unrollTrace(line2, outside);
  near(resultPlace({ from: 30, to: 50 }, { trace: o.points, breaks: o.breaks, world: outside }, section, { plane, bent }).width, trueWidthForIntercept(outside, 30, 50, 300, 55).trueWidth);
});

const points = [...Array(10)].map((_, i) => ({ hole_id: "BENDS", md: 151 + 2 * i, assay: { sym: "Au", from: 150 + 2 * i, to: 152 + 2 * i, value: 2, u: "g/t" } }));
const data = (rule) => ({ holes: [bends], points, intervals: [], section: { ...line, lengthM: 300 }, title: "Made up", project: { name: "Made up" }, contacts: [], labels: {}, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0, ...rule } });

test("the box says it: downhole, the distance, and the true width only with a structure", async () => {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-br5805-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx"; export { useDictionary } from "../lib/i18n.js";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  const box = (rule, more) => renderToStaticMarkup(React.createElement(SectionReport, { data: { ...data(rule), ...more }, svgRef: null, contacts: [], labels: {} })).split('data-result-box=""')[1].split("</g>")[0];
  const said = (b) => [...b.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
  assert.deepEqual(said(box()).slice(1), ["20.00 m downhole @ 2.00 g/t Au from 150.00 m", "12 m behind the section"]);
  const plane = { trueWidth: { dipDir: 270, dip: 60 } }, wide = said(box(plane));
  assert.match(wide[2], /^true width ≈ \d+\.\d m$/);
  assert.equal(wide[3], "12 m behind the section");
  assert.match(box({}, { section: { ...line, lengthM: 300, corridor: 14 } }), /fill="#a35a00" font-weight="600">12 m behind the section/);
  assert.doesNotMatch(box(), /#a35a00/);
});

test("a sheet's own section keeps what the lines need, and seen from the other side the hole is in front", () => {
  const sheet = sectionSheetData({ ...data({ trueWidth: { dipDir: 270, dip: 60 } }), bent: { bends: [100], azimuths: [90, 0], points: [] }, holes: [{ ...bends, noDirection: true, world: bends.trace }] });
  assert.deepEqual([sheet.results.trueWidth, sheet.bent, sheet.holes[0].noDirection, sheet.holes[0].world], [{ dipDir: 270, dip: 60 }, true, true, bends.trace]);
  const row = sheet.results.rows[0];
  assert.ok(resultPlace(row, bends, sheet.section).off > 0 && resultPlace(row, bends, flipSectionSheet(sheet).section).off < 0);
  assert.equal(reportIntercepts(points, data().bestRule).trueWidth, undefined);
});

test("Best intercepts hands its structure to the report", () => {
  const src = readFileSync(path.join(here, "..", "src", "components", "BestIntercepts.jsx"), "utf8");
  assert.match(src, /set\("bi\.rule", \{[^}]*trueWidth: twEnabled \? \{ dipDir: twDipDir, dip: twDip \} : null/);
});
