// The Report's title block: it covers no result box and no leader on a crowded section, and it writes the whole data credit. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";

async function bundle(t) {
  const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const dir = mkdtempSync(path.join(cache, "gs-block-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const out = path.join(dir, "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default;
  const { renderToStaticMarkup } = await import("react-dom/server");
  return (data, labels) => renderToStaticMarkup(React.createElement(SectionReport, { data, svgRef: null, contacts: [], labels, textScale: 1 }));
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

test("a long data credit is written whole inside the block, on the section and beside it", async (t) => {
  const draw = await bundle(t), credit = "Drilling data from a made-up open database, report M00001, © Made-up Survey of Nowhere 2026, licensed under Creative Commons Attribution 4.0.";
  for (const block of ["section", "below", "right"]) {
    const svg = draw({ ...crowded(), project: { name: "Made-up", dataCredit: credit } }, { block, offsets: {} }), r = blockOf(svg);
    const lines = [...svg.matchAll(/<text data-credit="" x="([\d.]+)" y="([\d.]+)"[^>]*>([^<]*)</g)];
    assert.equal(lines.map((m) => m[3]).join(" "), credit, `${block}: the whole credit`);
    for (const [, x, y] of lines) assert.ok(inside(r, Number(x), Number(y)), `${block}: a credit line outside the block`);
  }
});
