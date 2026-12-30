// TASKS.csv #6063 (Matt: "we should be able to remove call outs and edits text") — the Report figure with call-outs taken off and text typed over, on
// screen, at print size and on a Cross-section sheet. Made-up holes.
import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { mkTemp } from "./helpers/mkTemp.mjs";
import { sectionSheetData, sheetSectionFit } from "../src/lib/sectionSheetData.js";
import { reportIntercepts } from "../src/lib/sectionReport.js";
import { sectionAssayRows } from "../src/lib/sectionIntercepts.js";
import { removeCallout, editCallout, editBlock } from "../src/lib/callouts.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const hole = (id, dx) => ({ hole_id: id, trace: [{ md: 0, x: 1050 + dx, y: 5000, z: 300 }, { md: 100, x: 1090 + dx, y: 5000, z: 208 }, { md: 200, x: 1130 + dx, y: 5004, z: 119 }] });
const points = (id, grade) => [30, 90, 150].flatMap((top, k) => [0, 2].map((d) => ({ hole_id: id, md: top + d + 1, assay: { sym: "Au", from: top + d, to: top + d + 2, value: grade + k, u: "g/t" } })));
const make = (more = {}) => ({ holes: [hole("DH-1", 0), hole("DH-2", 110)], points: [...points("DH-1", 2), ...points("DH-2", 6)], intervals: [], contacts: [], labels: {}, title: "Section A", project: { name: "Made up" },
  section: { id: "p", ax: 1000, ay: 5000, bx: 1350, by: 5000, azimuth: 90, corridor: 14, lengthM: 350 }, bestRule: { sym: "Au", cutoff: 1, includeCutoff: "", dilution: 2, minLength: 0 }, ...more });
const data = make();
const rowsOf = (d) => reportIntercepts(sectionAssayRows(d), d.bestRule, d.holes).rows;

let render, mounted;
test.before(async () => {
  const cache = path.join(here, "..", "node_modules", ".cache");
  mkdirSync(cache, { recursive: true });
  const out = path.join(mkTemp(path.join(cache, "gs-co6063-")), "sr.bundle.mjs"), resolveDir = path.join(here, "..", "src", "components");
  writeFileSync(out, buildSync({ stdin: { contents: 'export { default } from "./SectionReport.jsx";', resolveDir }, bundle: true, write: false, format: "esm", platform: "node", jsx: "transform", external: ["react", "react-dom"], loader: { ".js": "jsx" }, logLevel: "error" }).outputFiles[0].text);
  const { default: SectionReport } = await import(pathToFileURL(out).href), React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
  mounted = async (props) => { const T = (await import("react-test-renderer")).default; let v; T.act(() => { v = T.create(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props })); }); return { act: T.act, box: () => v.root.findAll((n) => n.type === "g" && n.props["data-result-box"] != null)[0], end: () => T.act(() => v.unmount()) }; };
  render = (props) => renderToStaticMarkup(React.createElement(SectionReport, { svgRef: null, contacts: [], labels: {}, ...props }));
});
const live = { onMoveLabel: () => {}, onCallouts: () => {} };
const words = (s) => [...s.matchAll(/<text[^>]*>([^<]*)</g)].map((m) => m[1]);
// each call-out as drawn, by the point it stands at (a typed one has no depth to be known by)
const boxes = (svg) => new Map(svg.split('data-result-box=""').slice(1).map((s) => {
  const c = s.match(/<circle cx="([\d.-]+)" cy="([\d.-]+)"/), r = s.match(/<rect x="([\d.-]+)" y="([\d.-]+)" width="([\d.]+)" height="([\d.]+)"/);
  return [`${c[1]},${c[2]}`, { x: +r[1], y: +r[2], w: +r[3], h: +r[4], text: words(s.split("</g>")[0]) }];
}));
const block = (svg) => words(svg.split('data-title-block=""')[1] || "");
const over = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const place = ({ x, y, w, h }) => ({ x, y, w, h });
const sheetProps = (labels) => { const sd = sectionSheetData(data, { callouts: labels }); return { data: sd, sheet: { w: 760, h: 620, fit: sheetSectionFit(sd, 760, 620, [500, 1000, 2000, 2500, 5000]), colour: "none", marks: sd.marks, rocks: sd.rocks, results: sd.results } }; };
const WAYS = [["on screen", (labels) => ({ data, labels, ...live })], ["at print size", (labels) => ({ data, labels, printing: true, textScale: 1.6, ...live })], ["on a sheet", (labels) => sheetProps(labels)]];

for (const [name, props] of WAYS) {
  test(`#6063 ${name}: a removed call-out goes, the others stay where they are, and it is counted`, () => {
    const rows = rowsOf(data), was = boxes(render(props({})));
    assert.ok(was.size >= 4, `${was.size} call-outs`);
    for (const r of rows) {
      const svg = render(props(removeCallout({}, r, rows))), now = boxes(svg);
      const gone = [...was.keys()].filter((k) => !now.has(k));
      assert.ok(gone.length <= 1, `${gone.length} went`);
      if (gone.length) assert.ok(was.get(gone[0]).text[0] === r.hole_id);
      for (const [k, b] of now) assert.deepEqual(place(b), place(was.get(k)), "no other moved, none new");
      if (gone.length) assert.match(svg, name === "on a sheet" ? /1 more intercept/ : />\+1 more/, "counted");
      assert.ok(!/lower grade/.test(svg), "a removed result is not said to be of lower grade");
      assert.ok(name === "on a sheet" || !block(svg).some((t) => t.startsWith(`${r.hole_id}:`)), "nor written out in the title block");
    }
    const none = render(props(rows.reduce((e, r) => removeCallout(e, r, rows), {})));
    assert.equal(boxes(none).size, 0);
  });

  test(`#6063 ${name}: a typed call-out is drawn as typed, whole and on no other`, () => {
    const rows = rowsOf(data), r = rows[0], was = boxes(render(props({})));
    const typed = "DH-2 main vein\nvisible gold in quartz, with pyrite along both of its walls\n4.00 m @ 8.0 g/t Au";
    const now = boxes(render(props(editCallout({}, r, rows, typed, "auto"))));
    const [k, b] = [...now].find(([, v]) => v.text.includes("DH-2 main vein"));
    assert.deepEqual(b.text.join(" "), typed.replace(/\n/g, " "));
    assert.ok(b.w >= Math.max(...b.text.map((t) => t.length)) * 5, "as wide as its words");
    for (const [o, v] of now) if (o !== k) { assert.ok(!over(b, v), "on another call-out"); if (was.has(o) && name !== "on a sheet" && !over(b, was.get(o))) assert.deepEqual(place(v), place(was.get(o)), "moved though not covered"); }
    assert.equal(now.size, was.size);
  });
}

test("#6063 a typed call-out keeps the side its leader comes from: it does not grow over its hole", () => {
  const rows = rowsOf(data), was = boxes(render({ data, ...live }));
  for (const r of rows) {
    const now = boxes(render({ data, labels: editCallout({}, r, rows, `${r.hole_id}\na good deal longer than what stood here before it was typed over`, "auto"), ...live }));
    const [k, b] = [...now].find(([, v]) => v.text.join(" ").includes("typed over")), px = +k.split(",")[0], a = was.get(k);
    if (a.x + a.w < px) assert.ok(Math.abs(b.x + b.w - a.x - a.w) < 0.6, "left of its point: its right side stays"); else if (a.x > px) assert.ok(Math.abs(b.x - a.x) < 0.6, "right of it: its left side stays");
  }
});

test("#6063 a changed result is marked on the screen with its values now, and never in print", () => {
  const rows = rowsOf(data), labels = editCallout({}, rows[0], rows, "Main vein", "auto");
  assert.ok(!/data-changed/.test(render({ data, labels, ...live })), "not while it is the same");
  const later = make({ points: data.points.map((p) => (p.hole_id === rows[0].hole_id && p.assay.from >= rows[0].from && p.assay.to <= rows[0].to ? { ...p, assay: { ...p.assay, value: 5 } } : p)) });
  const svg = render({ data: later, labels, ...live });
  assert.match(svg, /data-changed=""/);
  assert.match(svg, />Now: 4\.00 m @ 5\.00 g\/t Au from 150\.00 m</);
  assert.ok(boxes(svg).size && [...boxes(svg).values()].some((b) => b.text.includes("Main vein")), "the wording stays");
  const print = render({ data: later, labels, printing: true, ...live });
  assert.ok(!/data-changed|Now:/.test(print));
  assert.match(print, />Main vein</);
});

test("#6063 the title block's text: typed over, left out, marked when what it said changed", () => {
  const auto = block(render({ data, ...live })), dilution = auto.find((t) => /dilution/.test(t));
  let labels = editBlock({}, "heading", "North zone, section 4", "Made up", "en");
  labels = { ...labels, ...editBlock(labels, "looking", "", "x", "en") };
  labels = { ...labels, ...editBlock(labels, "dilution", "Up to 2 m of waste inside", dilution, "en") };
  labels = { ...labels, ...editBlock(labels, "key:hole", "Diamond hole", "Drill hole", "en") };
  for (const place_ of ["section", "below", "above", "left", "right"]) {
    const svg = render({ data, labels: { ...labels, block: place_ }, ...live }), text = block(svg).join(" ");
    for (const t of ["North zone, section 4", "Up to 2 m of waste inside", "Diamond hole"]) assert.ok(text.includes(t), `${t} (${place_}): ${text}`);
    assert.ok(!/Section looking|Made up|Drill hole/.test(text), text);
    assert.ok(!/Now:/.test(svg));
  }
  const other = make({ bestRule: { ...data.bestRule, dilution: 3 } });
  assert.match(render({ data: other, labels, ...live }), /Now: ≤ 3 m dilution/);
  assert.ok(!/Now:/.test(render({ data: other, labels, printing: true, ...live })));
});

test("#6063 a call-out let go at once stands where it was let go: the last step of the pointer counts, drawn or not; a press or a shake of 2 px moves nothing", async () => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const moved = [], v = await mounted({ data, ...live, onMoveLabel: (key, off) => moved.push(off) });
  const target = { ownerSVGElement: { getScreenCTM: () => ({ a: 1 }) }, setPointerCapture() {}, focus() {} }, at = (x, y) => ({ clientX: x, clientY: y, pointerId: 1, currentTarget: target, preventDefault() {} });
  const p = v.box().props;
  v.act(() => { p.onPointerDown(at(100, 100)); }); v.act(() => { v.box().props.onPointerMove(at(130, 110)); });
  v.act(() => { const q = v.box().props; q.onPointerMove(at(160, 120)); q.onPointerUp(at(160, 120)); });
  v.act(() => { const q = v.box().props; q.onPointerDown(at(100, 100)); q.onPointerMove(at(150, 90)); q.onPointerUp(at(150, 90)); });
  v.act(() => { const q = v.box().props; q.onPointerDown(at(100, 100)); q.onPointerMove(at(102, 100)); q.onPointerUp(at(102, 100)); });
  v.act(() => { const q = v.box().props; q.onPointerDown(at(100, 100)); q.onPointerUp(at(100, 100)); });
  v.end();
  assert.equal(moved.length, 2);
  const [[x, y], [x2, y2]] = moved;
  assert.deepEqual([x2 - x, y2 - y], [-10, -30], "from the same place, let go at (60, 20) and at (50, -10)");
  const slow = await mounted({ data, ...live, onMoveLabel: (key, off) => moved.push(off) });
  slow.act(() => { slow.box().props.onPointerDown(at(100, 100)); }); slow.act(() => { slow.box().props.onPointerMove(at(160, 120)); }); slow.act(() => { slow.box().props.onPointerUp(at(160, 120)); }); slow.end();
  assert.deepEqual(moved[2], [x, y], "the same as a slow drag");
});

test("#6063 the handles are on the screen's own figure only", () => {
  const on = render({ data, ...live });
  assert.equal(on.split('class="sr-x"').length - 1, boxes(on).size, "a cross for each");
  assert.match(on, /tabindex="0"/i);
  for (const [name, props] of [["print", { data, printing: true, ...live }], ["sheet", { ...sheetProps({}), onMoveLabel: () => {} }], ["a figure to look at", { data }]]) assert.ok(!/sr-x|tabindex|role="button"/i.test(render(props)), name);
});

test("#6063 a section with nothing removed or typed is drawn and saved as before", () => {
  const old = { offsets: { "box:DH-1|30": [12, -8] }, names: "along", look: "report" };
  assert.equal(render({ data, labels: old }), render({ data, labels: { ...old, removed: [], texts: [], blockText: {} } }));
  assert.ok(!("callouts" in sectionSheetData(data, { callouts: old })));
});
