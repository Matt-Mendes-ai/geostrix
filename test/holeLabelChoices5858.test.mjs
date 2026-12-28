// TASKS.csv #5858 — "Hole labels" in the Report: every choice of the list works, "along the hole" is its default, and the "at the collar" a section
// was saved with before is the Working view's, never read as a choice for the Report. Made-up holes and grades.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";

const here = path.dirname(fileURLToPath(import.meta.url)), root = path.join(here, "..");
const cache = path.join(root, "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const out = path.join(mkTemp(path.join(cache, "gs-hl5858-")), "sr.bundle.mjs");
writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./components/SectionReport.jsx"; export { default as SectionFigure } from "./components/SectionFigure.jsx"; export { sectionFigure } from "./lib/layoutSheets.js";', resolveDir: path.join(root, "src") }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "silent", define: { "import.meta.env.DEV": "false" } }).outputFiles[0].text);
const { default: SectionReport, SectionFigure, sectionFigure } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const draw = (data, labels = {}, more = {}) => renderToStaticMarkup(React.createElement(SectionReport, { data, textScale: 1, svgRef: null, contacts: [], labels: { offsets: {}, ...labels }, ...more }));

const hole = (id, x, dx, len = 260, up = 1) => ({ hole_id: id, trace: [0, len / 2, len].map((md) => ({ md, x: x + dx * md * 0.5, y: 5000, z: 300 - up * md * 0.86 })) });
const made = (holes) => ({ holes, points: holes.flatMap((h, k) => Array.from({ length: 4 }, (_, i) => ({ hole_id: h.hole_id, md: 40 + 2 * i, assay: { sym: "Au", from: 40 + 2 * i, to: 42 + 2 * i, value: 2 + k * 0.1, u: "g/t" } }))),
  intervals: [], contacts: [], labels: {}, title: "Made up", project: { name: "Made up" }, section: { id: "p", ax: 1000, ay: 5000, bx: 1300, by: 5000, azimuth: 90, corridor: 14, lengthM: 300 }, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0 } });
const apart = made([hole("MU-01", 1040, 0.4), hole("MU-02", 1120, 0.4), hole("MU-03", 1200, 0.4, 200)]);
const close = made(Array.from({ length: 7 }, (_, i) => hole(`MU-24-1${i}`, 1140 + i * 3, (i - 3) * 0.25, 180 + i * 10)));

const n = (t, k) => Number(t.match(new RegExp(`\\s${k}="([-\\d.]+)"`))?.[1]);
const read = (svg) => ({
  names: [...svg.matchAll(/<text transform="rotate\(([-\d.]+) ([-\d.]+) ([-\d.]+)\)"[^>]*data-hole-name[^>]*>([^<]*)</g)].map((m) => {
    const f = n(m[0], "font-size"), up = +m[1] === -90, x = n(m[0], "x"), y = n(m[0], "y"), w = m[4].length * f * 0.56, c = x - +m[2], v = y - +m[3];
    return { id: m[4], ang: +m[1], r: up ? { x: +m[2] + v - 0.7 * f, y: +m[3] - c - w / 2, w: 0.75 * f, h: w } : { x: x - w / 2, y: y - 0.7 * f, w, h: 0.75 * f } };
  }),
  boxes: svg.split('data-result-box=""').slice(1).map((g) => { const r = g.match(/<rect [^>]*>/)[0]; return { id: g.match(/font-weight="700"[^>]*>([^<]+)</)[1], r: { x: n(r, "x"), y: n(r, "y"), w: n(r, "width"), h: n(r, "height") } }; }),
  collars: [...svg.matchAll(/data-collar="" d="M([-\d.]+) ([-\d.]+)l-([\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2], r: { x: +m[1] - +m[3], y: +m[2] - 1.5 * m[3], w: 2 * m[3], h: 1.5 * m[3] } })),
  ends: [...svg.matchAll(/data-eoh="" cx="([-\d.]+)" cy="([-\d.]+)"/g)].map((m) => ({ x: +m[1], y: +m[2] })),
  eastings: [...svg.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" text-anchor="middle" font-size="([\d.]+)"[^>]*>[^<]+ m[EN]</g)].map((m) => ({ r: { x: +m[1] - 30, y: +m[2] - m[3] * 0.7, w: 60, h: m[3] * 0.75 } })),
  said: Number(svg.replace(/<\/text><text [^>]*>/g, " ").match(/(\d+) labels? not written/)?.[1] || 0),
});
const meet = ({ r: a }, { r: b }) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const clear = (d) => { d.names.forEach((a, i) => { for (const b of [...d.names.slice(i + 1), ...d.boxes, ...d.collars, ...d.eastings]) assert.ok(!meet(a, b), `${a.id} meets ${b.id || JSON.stringify(b.r)}`); }); };

test("#5858: a section saved with \"at the collar\", or with nothing, opens as before: the names along the holes", () => {
  for (const data of [apart, close]) for (const more of [{}, { textScale: 1.31, printing: true }]) {
    const plain = draw(data, {}, more);
    for (const mode of ["collar", "end", "both", "off"]) assert.equal(draw(data, { mode, leaders: "auto" }, more), plain, `Working's "${mode}" is not the Report's`);
    assert.equal(draw(data, { names: "along" }, more), plain);
  }
  assert.ok(read(draw(apart)).names.every((m) => m.ang !== 0));
});

test("#5858: at the collar, at the end, at both ends and off, on screen and in print", () => {
  for (const more of [{}, { textScale: 1.31, printing: true }]) {
    const at = read(draw(apart, { names: "collar" }, more));
    assert.deepEqual(at.names.map((m) => m.id).sort(), ["MU-01", "MU-02", "MU-03"]);
    for (const m of at.names) assert.ok(at.collars.some((c) => Math.abs(c.x - (m.r.x + m.r.w / 2)) < 2 && c.y - m.r.y > 0 && c.y - m.r.y < 45), `${m.id} is over its collar`);
    clear(at);
    const end = read(draw(apart, { names: "end" }, more));
    assert.equal(end.names.length, 3);
    for (const m of end.names) assert.ok(end.ends.some((e) => Math.abs(e.x - (m.r.x + m.r.w / 2)) < 90 && Math.abs(e.y - m.r.y) < 60), `${m.id} is at its end`);
    clear(end);
    const both = read(draw(apart, { names: "both" }, more));
    assert.equal(both.names.length, 6); clear(both);
    const off = read(draw(apart, { names: "off" }, more));
    assert.equal(off.names.length, 0);
    assert.deepEqual(off.boxes.map((b) => b.id).sort(), read(draw(apart, {}, more)).boxes.map((b) => b.id).sort(), "the result boxes keep their names");
  }
});

test("#5858: collars close together: no name on another, a box, a collar mark or an easting, and a name left out is counted on the figure", () => {
  for (const names of ["collar", "end", "both"]) for (const more of [{}, { textScale: 1.31, printing: true }]) {
    const d = read(draw(close, { names }, more));
    clear(d);
    assert.ok(d.said >= close.holes.length * (names === "both" ? 2 : 1) - d.names.length, `${names}: ${d.names.length} written, ${d.said} said to be left out`);
  }
  assert.equal(read(draw(close, { names: "collar" })).names.length, 7, "seven collars in 18 m all named, upright");
  const tight = made(Array.from({ length: 80 }, (_, i) => hole(`MU-24-${100 + i}`, 1010 + i * 3.4, 0.05, 150))), t = read(draw(tight, { names: "collar" }));
  clear(t); assert.ok(t.names.length < 80 && t.said >= 80 - t.names.length, "too many for the width: the rest are counted");
});

test("#5858: a collar at the side has its name over it where no elevation stands, else beside the elevation, never left out", () => {
  const side = (up) => made([hole("MU-LONG-01", 1012, 0.4), hole("MU-LONG-02", 1090, 0.4), hole("MU-LONG-03", 1288, -0.4)].map((h) => ({ ...h, trace: h.trace.map((p) => ({ ...p, z: p.z + up })) })));
  for (const [up, gap] of [[20, 2], [0, 30]]) for (const more of [{}, { textScale: 1.31, printing: true }]) {
    const reach = gap * (more.textScale || 1);
    const d = read(draw(side(up), { names: "collar" }, more)); clear(d);
    assert.deepEqual(d.names.map((m) => m.id).sort(), ["MU-LONG-01", "MU-LONG-02", "MU-LONG-03"]);
    for (const m of d.names) assert.ok(d.collars.some((c) => c.x > m.r.x - reach && c.x < m.r.x + m.r.w + reach), `${m.id} is over its collar (${up})`);
  }
});

test("#5858: an end name is never nearer another hole's end than its own", async () => {
  const { endNames } = await import("../src/lib/sectionReport.js"), fs = (v) => v, frame = { x: 0, y: 0, w: 400, h: 400 };
  const own = { id: "MU-24-008", x: 300, y: 220, at: [300, 200], depthW: 40 }, other = { id: "MU-24-007", x: 236, y: 268, at: [236, 248], depthW: 40 };
  const depths = [own, other].map((e) => ({ x: e.x - 20, y: e.y - 11, w: 40, h: 14 })), label = { x: 330, y: 215, w: 60, h: 30 }; // an elevation at the right
  const marks = [own, other].map((e) => ({ id: e.id, x: e.at[0], y: e.at[1] })), off = ({ box: r }, [x, y]) => Math.hypot(Math.max(r.x - x, 0, x - r.x - r.w), Math.max(r.y - y, 0, y - r.y - r.h));
  const [a] = endNames([own], fs, { frame, rects: [...depths, label], marks });
  assert.ok(!a.skip && off(a, own.at) <= off(a, other.at), "8 is by its own circle");
  const [b] = endNames([own], fs, { frame, rects: [...depths, label], marks: [] });
  assert.ok(!b.skip);
  const [c] = endNames([own], fs, { frame, rects: [...depths, { x: 200, y: 186, w: 200, h: 45 }], marks: [marks[0], { id: "MU-24-007", x: 300, y: 262 }] });
  assert.ok(c.skip, "with no such place it is left out, and counted");
});

test("#5858: a hole drilled upward is named under its collar, and one whose collar is outside the figure where it comes in", () => {
  const up = made([hole("MU-UP", 1150, 0, 100, -1), hole("MU-02", 1250, 0, 100)]), d = read(draw(up, { names: "collar" })), m = d.names.find((x) => x.id === "MU-UP");
  assert.ok(m.r.y > arrMin(d.collars.map((c) => c.y)), "not across its own trace"); clear(d);
  const far = read(draw(made([hole("MU-FAR", 900, 1.6), hole("MU-02", 1200, 0.2)]), { names: "collar" })), w = far.names.find((x) => x.id === "MU-FAR");
  assert.ok(w && w.ang !== 0 && w.r.x < 500);
});
const arrMin = (a) => a.reduce((x, y) => Math.min(x, y));

test("#5858: a Cross-section sheet has its names over the collars until told otherwise, and takes the choice made in the Report", () => {
  const sheetOf = (names, chosen) => { // as Layout makes it: the picture the section window sent, redrawn at a round scale
    const el = sectionFigure({ type: "image", sheetData: sectionSheetData(apart, { contacts: [], textFont: "Arial", names: chosen }), figureOpts: names ? { names } : undefined }, 900, 1000, [500, 1000, 2000, 5000]);
    assert.ok(el, "a scale fits");
    return renderToStaticMarkup(React.createElement(SectionFigure, { el }));
  };
  const asNow = sheetOf();
  assert.equal(sheetOf("collar"), asNow);
  assert.ok(!("names" in sectionSheetData(apart, {})), "nothing new saved until chosen");
  assert.equal(read(asNow).names.length, 3);
  assert.ok(read(asNow).names.every((m) => m.ang === 0));
  assert.ok(read(sheetOf(null, "along")).names.every((m) => m.ang !== 0) && read(sheetOf(null, "along")).names.length > 0);
  assert.equal(read(sheetOf("off")).names.length, 0);
  assert.ok(read(sheetOf("both")).names.length > 3); clear(read(sheetOf("both"))); clear(read(sheetOf("end")));
});

test("#5858: the list writes the Report's own choice, and shows it", () => {
  const src = (readFileSync(path.join(root, "src/components/SectionWindow.jsx"), "utf8") + readFileSync(path.join(root, "src/components/SectionControls.jsx"), "utf8"));
  assert.match(src, /value=\{report \? labels\.names \|\| "along" : labels\.mode\}/);
  assert.match(src, /\[report \? "names" [^\]]*: "mode"\]: v \}/);
});
