// TASKS.csv #5701 — geology drawn as outlines filled the figure, and 1 result box of 9 was placed (on a collar): a box may stand on an outline when
// there is no clear room, never on a collar, an end depth or an elevation mark; dragging a box selects no text. Made-up holes and outlines.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { placeBoxes, densify } from "../src/lib/sectionReport.js";

const item = (key, x, y) => ({ key, x, y, w: 100, h: 40, bar: densify([[x, y - 8], [x, y + 8]], 4) });
const frame = { x: 0, y: 0, w: 600, h: 300 };
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const hit = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

test("an outline is stood on only where there is no clear room, and before a hole is covered", () => {
  const one = [item("a", 300, 150)], box = (got) => ({ ...got.get("a"), w: 100, h: 40 });
  const beside = box(placeBoxes(one, { frame, bodies: [rect(310, 0, 290, 300)] }));
  assert.ok(beside.x + 100 <= 310, "the clear side");
  assert.equal(placeBoxes(one, { frame, bodies: [rect(0, 0, 600, 300)] }).size, 1, "an outline everywhere: placed all the same");
  const holesLeft = [];
  for (let x = 0; x <= 280; x += 8) for (let y = 0; y <= 300; y += 8) holesLeft.push([x, y]);
  assert.ok(box(placeBoxes(one, { frame, bodies: [rect(310, 0, 290, 300)], taken: holesLeft })).x > 300, "on the outline rather than on the holes");
});

test("the figure: nearly all boxed; none on a collar, an end depth or an elevation mark; a drag selects no text", async (t) => {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(path.join(cache, "gs-sr5701-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), source = path.join(here, "..", "src", "components", "SectionReport.jsx");
  writeFileSync(out, buildSync({ entryPoints: [source], bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");

  // four holes; a steep outline about 40 m wide through the middle and one filling the right third
  const holes = [], points = [];
  [222, 247, 230, 210].forEach((len, i) => {
    const hole_id = `MU-0${i + 1}`, x = 30 + 65 * i, dip = (65 * Math.PI) / 180;
    holes.push({ hole_id, trace: [0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: x + f * len * Math.cos(dip), y: 0, z: 400 - f * len * Math.sin(dip), md: f * len })) });
    const zones = [[40 + 6 * i, 6], [100 + 4 * i, 8], ...(i === 1 ? [[150, 4]] : [])];
    for (let m = 0; m < len - 2; m += 2) points.push({ hole_id, assay: { sym: "Au", from: m, to: m + 2, value: zones.some(([a, w]) => m >= a && m < a + w) ? 5 + i / 10 : 0.05, u: "ppm" } });
  });
  const ring = (xy) => xy.map(([x, z]) => ({ x, y: 0, z }));
  const contacts = [{ id: "d", unit: "DYKE", kind: "outline", points: ring([[140, 410], [180, 410], [235, 150], [195, 150]]) }, { id: "g", unit: "GRD", kind: "outline", points: ring([[235, 410], [350, 410], [350, 150], [255, 150]]) }];
  const data = { holes, points, section: { ax: 0, ay: 0, bx: 340, by: 0, azimuth: 90, lengthM: 340 }, bestRule: { sym: "Au", cutoff: 0.5 } };
  const svg = renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, geomRef: null, contacts, onMoveLabel: () => {} }));

  const num = (tag, name) => Number(new RegExp(` ${name}="(-?[\\d.]+)"`).exec(tag)[1]);
  const boxes = [...svg.matchAll(/<g data-result-box="".*?(<rect [^>]*>)/g)].map((m) => ({ x: num(m[1], "x"), y: num(m[1], "y"), w: num(m[1], "width"), h: num(m[1], "height") }));
  assert.ok(boxes.length >= 8, `${boxes.length} boxes of 9 intercepts (8 at most)`);
  const collars = [...svg.matchAll(/<path data-collar="" d="M(-?[\d.]+) (-?[\d.]+)l/g)].map((m) => ({ x: Number(m[1]) - 7, y: Number(m[2]) - 10.5, w: 14, h: 10.5 })); // #5704: a pin, its point on the collar
  assert.equal(collars.length, 4);
  const texts = [...svg.matchAll(/<text ([^>]*)>([\d ]+ m)<\/text>/g)].map((m) => {
    const tag = ` ${m[1]}`, size = num(tag, "font-size"), w = m[2].length * size * 0.55, anchor = /text-anchor="(\w+)"/.exec(tag)?.[1];
    return { text: m[2], x: num(tag, "x") - (anchor === "middle" ? w / 2 : anchor === "end" ? w : 0), y: num(tag, "y") - size * 0.8, w, h: size };
  }).filter((r) => r.text !== "50 m"); // the scale bar's, inside the title block
  assert.ok(texts.some((r) => r.text === "222 m") && texts.some((r) => r.text === "200 m"), texts.map((r) => r.text).join());
  for (const b of boxes) {
    for (const c of collars) assert.ok(!hit(b, c), "a box on a collar");
    for (const r of texts) assert.ok(!hit(b, r), `a box on '${r.text}'`);
  }
  assert.match(svg, /<svg [^>]*user-select:none/);
  assert.match(readFileSync(source, "utf8"), /onPointerDown: \(e\) => \{ e\.preventDefault\(\);/);
  assert.doesNotMatch(renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, geomRef: null, contacts })), /user-select/);
});
