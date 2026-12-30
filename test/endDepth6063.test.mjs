// TASKS.csv #6063 — the depth at the end of a hole that ends beside the frame's edge was cut off ("855 m" read "855"). Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
let render;
test.before(async () => {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-ed6063-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  render = (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
});

const edgeHole = (endX, endZ) => ({ hole_id: "MU-7", trace: [{ md: 0, x: 1150, y: 5000, z: 300 }, { md: 855, x: endX, y: 5000, z: endZ }] });
const depthOf = (svg, text) => { const m = svg.match(new RegExp(`<text x="([\\d.-]+)" y="([\\d.-]+)" text-anchor="middle" font-size="([\\d.]+)"[^>]*>${text}<`)); return m && { x: +m[1], y: +m[2], size: +m[3] }; };
const frameOf = (svg) => { const m = svg.match(/<clipPath id="sectionReport\w*?"><rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/); return { x: +m[1], y: +m[2], w: +m[3], h: +m[4] }; };
for (const printing of [false, true]) test(`#6063 the depth of a hole that ends near the edge is written whole${printing ? " in print" : ""}`, () => {
  const section = { id: "e", ax: 1000, ay: 5000, bx: 2000, by: 5000, azimuth: 90, corridor: 50, lengthM: 1000 };
  let near = 0;
  for (const [x, z] of [[1995, 150], [1985, -100], [1998, 280], [1970, -300], [1005, 100], [1015, -250]]) for (const bottom of [undefined, z - 8]) {
    const svg = render({ data: { holes: [edgeHole(x, z)], points: [], intervals: [], contacts: [], labels: {}, title: "Section A", project: { name: "Made up" }, section: { ...section, zBottom: bottom } }, printing, textScale: printing ? 1.6 : 1 });
    const d = depthOf(svg, "855 m"), f = frameOf(svg);
    assert.ok(d, `written (end at ${x}, ${z}, bottom ${bottom})`);
    const half = (5 * d.size * 0.54) / 2;
    assert.ok(d.x - half >= f.x - 0.5 && d.x + half <= f.x + f.w + 0.5, `cut at the side: ${d.x.toFixed(0)} ± ${half.toFixed(0)} in ${f.x}-${f.x + f.w} (end at ${x}, ${z})`);
    assert.ok(d.y <= f.y + f.h && d.y - d.size * 0.72 >= f.y, `cut below: ${d.y} in ${f.y}-${f.y + f.h} (end at ${x}, ${z}, bottom ${bottom})`);
    // and on nothing: neither the hole itself nor an elevation at the side
    const box = { x: d.x - half, y: d.y - d.size * 0.72, w: 2 * half, h: d.size * 0.72 }, end = svg.match(/data-eoh="" cx="([\d.-]+)" cy="([\d.-]+)"/).slice(1).map(Number);
    const top = svg.match(/data-collar="" d="M([\d.-]+) ([\d.-]+)/).slice(1).map(Number);
    for (let k = 0; k <= 400; k++) { const px = top[0] + ((end[0] - top[0]) * k) / 400, py = top[1] + ((end[1] - top[1]) * k) / 400; assert.ok(!(px > box.x && px < box.x + box.w && py > box.y && py < box.y + box.h), `on its hole (end at ${x}, ${z}, bottom ${bottom})`); }
    for (const m of svg.matchAll(/<text x="([\d.-]+)" y="([\d.-]+)" text-anchor="(start|end)" font-size="([\d.]+)"[^>]*>(-?[\d ]+ m)</g)) {
      const w = m[5].length * m[4] * 0.54, l = m[3] === "end" ? m[1] - w : +m[1];
      assert.ok(!(l < box.x + box.w && l + w > box.x && m[2] - m[4] * 0.72 < box.y + box.h && +m[2] > box.y), `on the elevation ${m[5]} (end at ${x}, ${z}, bottom ${bottom})`);
    }
    near++;
  }
  assert.equal(near, 12);
});
