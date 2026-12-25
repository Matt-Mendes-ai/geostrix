// The Report's title block: it covers no result box and no leader on a crowded section, and it writes the whole data credit. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { SAMPLE_CREDITS } from "../src/lib/sampleCreditLines.js";
import { overlaps } from "./helpers/sectionOverlaps.mjs";

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkTemp(path.join(cache, "gs-block-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (data, labels, print = false) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, contacts: [], labels, textScale: print ? 1.63 : 1, printing: print }));
}

// two pads near the ends of the line, five holes from each toward the middle, three mineralized runs a hole: both lower corners are taken
const crowded = () => {
  const holes = [], points = [];
  for (const [pad, way] of [[40, 1], [380, -1]]) {
    [40, 50, 60, 70, 80].forEach((dip, i) => {
      const a = (dip * Math.PI) / 180, id = `TP-${way > 0 ? "A" : "B"}${i + 1}`, len = 420;
      const at = (m) => ({ x: pad + way * m * Math.cos(a), y: 0, z: 400 - m * Math.sin(a), md: m });
      holes.push({ hole_id: id, minOffset: -3, maxOffset: 3, trace: Array.from({ length: len / 10 + 1 }, (_, k) => at(k * 10)) });
      for (let m = 0; m < len; m += 2) points.push({ hole_id: id, md: m + 1, assay: { sym: "Au", from: m, to: m + 2, value: [60, 150, 240].some((s) => m >= s && m < s + 6) ? 3 + i : 0.05, u: "g/t" } });
    });
  }
  return { holes, points, section: { id: "t", ax: 0, ay: 0, bx: 420, by: 0, azimuth: 90, lengthM: 420, corridor: 25 }, title: "Two pads", bestRule: { sym: "Au", cutoff: 0.5, dilution: 2, minLength: 0 } };
};

const num = (tag, name) => Number(tag.match(new RegExp(`\\b${name}="([-\\d.]+)"`))[1]);
const rectOf = (tag) => ({ x: num(tag, "x"), y: num(tag, "y"), w: num(tag, "width"), h: num(tag, "height") });
const blockOf = (svg) => rectOf(svg.match(/<g data-title-block=""[^>]*><rect [^>]+>/)[0].match(/<rect [^>]+>/)[0]);
const boxesOf = (svg) => svg.split('data-result-box=""').slice(1).map((g) => {
  const own = g.split("</g>")[0], line = own.match(/<line [^>]+>/)?.[0], path = own.match(/<(?:path|polyline) [^>]+>/)?.[0];
  const pts = line ? [[num(line, "x1"), num(line, "y1")], [num(line, "x2"), num(line, "y2")]] : path ? [...path.match(/(?:points|d)="([^"]+)"/)[1].matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((m) => [+m[1], +m[2]]) : [];
  return { ...rectOf(own.match(/<rect [^>]+>/)[0]), lead: pts };
});
const inside = (r, x, y) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h;

test("on a crowded section the title block covers no result box and no leader", async (t) => {
  const svg = (await bundle(t))(crowded()), block = blockOf(svg), boxes = boxesOf(svg);
  assert.ok(boxes.length >= 4, `${boxes.length} boxes`);
  for (const b of boxes) {
    assert.ok(!(b.x < block.x + block.w && block.x < b.x + b.w && b.y < block.y + block.h && block.y < b.y + b.h), "a box under the block");
    assert.ok(b.lead.length > 1, "a box has its leader");
    b.lead.slice(1).forEach(([bx, by], i) => {
      const [ax, ay] = b.lead[i];
      assert.ok(!Array.from({ length: 201 }, (_, k) => k / 200).some((f) => inside(block, ax + (bx - ax) * f, ay + (by - ay) * f)), "a leader under the block");
    });
  }
});

// small made-up sections that had a hole name, or a box's leader, under the block: each hole [collar l, dip, length, +1 east / -1 west]
const small = (spec) => {
  const holes = [], points = [];
  spec.forEach(([x, dip, len, way], i) => {
    const a = (dip * Math.PI) / 180, id = `HOLE-${i + 1}`, at = (m) => ({ x: x + way * m * Math.cos(a), y: 0, z: 400 - m * Math.sin(a), md: m });
    holes.push({ hole_id: id, minOffset: -3, maxOffset: 3, trace: Array.from({ length: Math.ceil(len / 10) + 1 }, (_, k) => at(Math.min(len, k * 10))) });
    for (let m = 0; m < len; m += 2) points.push({ hole_id: id, md: m + 1, assay: { sym: "Au", from: m, to: m + 2, value: m >= len * 0.4 && m < len * 0.4 + 6 ? 3 + i : 0.05, u: "g/t" } });
  });
  return { holes, points, section: { id: "s", ax: 0, ay: 0, bx: 400, by: 0, azimuth: 90, lengthM: 400, corridor: 25 }, title: "S", bestRule: { sym: "Au", cutoff: 0.5, dilution: 2, minLength: 0 } };
};
const CASES = {
  "a hole name in the corner": small([[40, 40, 60, -1], [320, 30, 180, -1]]),
  "a leader across the corner": small([[350, 40, 210, -1], [180, 45, 130, 1], [270, 75, 170, -1]]),
  "two crowded pads": crowded(),
};

test("nothing lies under the title block, and no box on another: every place, both sizes, call-outs and table", async (t) => {
  const draw = await bundle(t);
  for (const [name, data] of Object.entries(CASES)) for (const block of ["section", "below", "above", "left", "right"]) for (const print of [false, true]) for (const results of ["boxes", "table"]) {
    assert.deepEqual(overlaps(draw(data, { block, offsets: {}, results }, print), print ? 1.63 : 1), [], `${name}, ${block}, ${print ? "print" : "screen"}, ${results}`);
  }
});

const LONGEST = SAMPLE_CREDITS.qld_century; // Queensland's words and Geoscience Australia's
const TYPED = "DRILLING SUPPLIED UNDER AGREEMENT BY THE MADE-UP JOINT VENTURE PARTNERS, NOT TO BE REPRODUCED WITHOUT THEIR WRITTEN PERMISSION " + "https://example.org/" + "licence".repeat(20) + " END";
const creditOf = (svg) => [...svg.matchAll(/<text data-credit="" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)].map((m) => ({ x: +m[1], y: +m[2], text: m[3].replace(/&#x27;/g, "'").replace(/&amp;/g, "&") }));

test("a long data credit is written whole inside the block, on the section, below, above and beside it, at screen and print size", async (t) => {
  const draw = await bundle(t);
  for (const credit of [LONGEST, TYPED]) for (const block of ["section", "below", "above", "left", "right"]) for (const print of [false, true]) {
    const svg = draw({ ...crowded(), project: { name: "Made-up", dataCredit: credit } }, { block, offsets: {} }, print), r = blockOf(svg), lines = creditOf(svg);
    assert.equal(lines.map((l) => l.text).join("").replace(/\s/g, ""), credit.replace(/\s/g, ""), `${block}: the whole credit`);
    for (const word of credit.split(" ").filter((w) => w.length < 20)) assert.ok(lines.some((l) => l.text.split(" ").includes(word)), `${block}: "${word}" is not broken`);
    for (const l of lines) assert.ok(inside(r, l.x, l.y), `${block}: a credit line outside the block`);
  }
});

test("a short data credit stays on its one line, and with none there is no line", async (t) => {
  const draw = await bundle(t), short = "Data: Made-up Survey of Nowhere, 2026 (made-up licence 4.0)";
  assert.ok(short.length > 50 && short.length <= 60);
  assert.deepEqual(creditOf(draw({ ...crowded(), project: { dataCredit: short } })).map((l) => l.text), [short]);
  assert.deepEqual(creditOf(draw(crowded())), []);
});
