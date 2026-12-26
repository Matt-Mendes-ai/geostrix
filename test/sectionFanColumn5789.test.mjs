// TASKS.csv #5789 — holes fanned from one pad: their result boxes stand in one column beside the fan, in the order the holes cut it, and no
// leader crosses another. Made-up fans cutting one steep vein.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { columnBoxes } from "../src/lib/sectionReport.js";

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-fan5789-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (data) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, contacts: data.contacts, labels: data.labels, textScale: 1 }));
}

// one pad at x 40 (flip: at x 380, the holes dipping west); the vein leans 0.12 m a metre
const fan = (dips, flip = false) => {
  const holes = [], points = [], X = (x) => (flip ? 420 - x : x);
  dips.forEach((dip, i) => {
    const a = (dip * Math.PI) / 180, id = `FN-${String(i + 1).padStart(2, "0")}`, vein = (m) => 40 + m * Math.cos(a) - (190 + m * Math.sin(a) * 0.12);
    let hit = 0; while (vein(hit) < 0 && hit < 420) hit += 1;
    const len = Math.min(440, hit + 60), at = (m) => ({ x: X(40 + m * Math.cos(a)), y: 0, z: 400 - m * Math.sin(a), md: m });
    holes.push({ hole_id: id, minOffset: -3, maxOffset: 3, trace: Array.from({ length: Math.ceil(len / 10) + 1 }, (_, k) => at(Math.min(len, k * 10))) });
    for (let m = 0; m < len; m += 2) points.push({ hole_id: id, md: m + 1, assay: { sym: "Au", from: m, to: Math.min(len, m + 2), value: m >= hit && m < hit + 6 ? 9 + i : m >= hit - 6 && m < hit + 12 ? 2.4 + i / 10 : 0.05, u: "g/t" } });
  });
  return { holes, points, section: { id: "f", ax: 0, ay: 0, bx: 420, by: 0, azimuth: 90, lengthM: 420, corridor: 25 }, title: "Fan", bestRule: { sym: "Au", cutoff: 0.5, includeCutoff: "5", dilution: 2, minLength: 0 }, elevationProfile: Array.from({ length: 22 }, (_, i) => ({ d: i * 20, z: 400 })), project: { epsg: 32719, name: "MADE-UP FAN" }, contacts: [], labels: {} };
};
const SIX = [35, 45, 54, 62, 69, 75], TEN = [28, 35, 41, 47, 53, 58, 63, 68, 72, 76];
const SIXTEEN = Array.from({ length: 16 }, (_, i) => 30 + (i * 40) / 15);
// a result with no box is listed in the title block, "FN-03: … from … m"
const listedIds = (svg) => [...svg.matchAll(/>(FN-\d+): [^<]* from /g)].map((m) => m[1]);

const num = (tag, name) => Number(tag.match(new RegExp(`\\b${name}="([-\\d.]+)"`))[1]);
// each result box: its rectangle, its leader [ax, ay, bx, by] (b: the interval) and hole id
const boxes = (svg) => svg.split('data-result-box=""').slice(1).map((g) => {
  const line = g.match(/<line [^>]+>/)[0], rect = g.match(/<rect [^>]+>/)[0];
  return { id: g.match(/font-weight="700"[^>]*>([^<]+)</)[1], x: num(rect, "x"), y: num(rect, "y"), w: num(rect, "width"), h: num(rect, "height"), lead: [num(line, "x1"), num(line, "y1"), num(line, "x2"), num(line, "y2")] };
});
const turn = (ax, ay, bx, by, cx, cy) => Math.sign((bx - ax) * (cy - ay) - (by - ay) * (cx - ax));
const cross = (a, b) => turn(a[0], a[1], a[2], a[3], b[0], b[1]) * turn(a[0], a[1], a[2], a[3], b[2], b[3]) < 0 && turn(b[0], b[1], b[2], b[3], a[0], a[1]) * turn(b[0], b[1], b[2], b[3], a[2], a[3]) < 0;

const column = (list, side) => {
  const near = list.map((b) => (side > 0 ? b.x : b.x + b.w));
  assert.ok(Math.max(...near) - Math.min(...near) < 0.5, `one column: ${near.map(Math.round)}`);
  const down = [...list].sort((a, b) => a.y - b.y);
  assert.deepEqual(down.map((b) => b.lead[3]), down.map((b) => b.lead[3]).sort((a, b) => a - b), "in the order the holes cut");
  down.slice(1).forEach((b, i) => assert.ok(b.y >= down[i].y + down[i].h, "no box on another"));
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => assert.ok(!cross(a.lead, b.lead), `${a.id} and ${b.id} leaders cross`)));
  list.forEach((b) => assert.ok(side * (near[0] - b.lead[2]) > 0, "every interval is on the fan's side of the column"));
};

test("six holes from one pad: one column, no leaders crossing (#5789)", async (t) => {
  const draw = await bundle(t), got = boxes(draw(fan(SIX)));
  assert.equal(got.length, 6);
  column(got, 1);
});

test("a fan dipping the other way has its column on the left (#5789)", async (t) => {
  const draw = await bundle(t), got = boxes(draw(fan(TEN, true)));
  assert.ok(got.length > 6, `${got.length} boxes`);
  column(got, -1);
});

test("ten holes: the column, and no sky kept above the ground for a grid (#5789)", async (t) => {
  const draw = await bundle(t), svg = draw(fan(TEN)), got = boxes(svg);
  assert.equal(got.length, 10, "every result, not six: they all fit");
  assert.deepEqual(listedIds(svg), []);
  column(got, 1);
  const ground = Number(svg.match(/data-ground="" points="[\d.]+,[\d.]+ [\d.]+,([\d.]+)/)[1]);
  assert.ok(ground < 120, `no band of sky: the ground at ${ground}`); // 283 with the grid
});

test("sixteen holes: as many boxes as the column takes, the rest listed (#5789)", async (t) => {
  const draw = await bundle(t), svg = draw(fan(SIXTEEN)), got = boxes(svg), listed = listedIds(svg);
  assert.ok(got.length >= 11 && got.length < 16, `${got.length} boxes`);
  column(got, 1);
  assert.ok(listed.length > 0, "what has no box is listed");
  const nr = (id) => Number(id.slice(3)); // the made-up grade rises with the hole's number
  // the best ten are boxed; of the rest one with a place may stand before a better one with none (#5805: boxes a line taller)
  for (let n = 7; n <= 16; n++) assert.ok(got.some((b) => nr(b.id) === n), `FN-${n} is not boxed: ${listed}`);
  for (const id of listed) assert.ok(!got.some((b) => b.id === id), `${id} is boxed or listed, not both`);
  const more = Number(svg.match(/>\+(\d+) more/)?.[1] || 0);
  assert.equal(got.length + listed.length + more, 16, "none lost");
});

test("columnBoxes: none where the boxes cannot all stand in the frame (#5789)", () => {
  const frame = { x: 0, y: 0, w: 600, h: 200 }, items = [0, 1, 2, 3].map((k) => ({ key: `k${k}`, x: 100, y: 40 + k * 30, w: 120, h: 70 }));
  assert.equal(columnBoxes(items, { side: 1, frame, ink: [[200, 100]] }), null);
  const two = columnBoxes(items.slice(0, 2), { side: 1, frame, ink: [[200, 100]] });
  assert.deepEqual([...two.values()].map((s) => s.x), [216, 216]);
});

test("columnBoxes: a box and its leader keep off the title block (#5789)", () => {
  const frame = { x: 0, y: 0, w: 800, h: 600 }, block = { x: 250, y: 20, w: 300, h: 100 };
  const got = columnBoxes([{ key: "a", x: 150, y: 100, w: 120, h: 50 }], { side: 1, frame, ink: [[300, 100]], keep: [block] });
  const at = got.get("a");
  assert.ok(at.y > block.y + block.h, "below the block");
});
