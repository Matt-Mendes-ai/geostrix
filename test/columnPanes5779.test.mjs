// TASKS.csv #5779 group 4 — the 3D Modelling panes in one column (Matt, 2026-12-26: "Build as drawn"): StepPane's column mode and the parts the panes share. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { implicitResult, structuralResult, unitCount } from "../src/lib/paneSteps.js";
import { polePath, typePicks } from "../src/lib/structurePicks.js";

const here = path.dirname(fileURLToPath(import.meta.url)), cache = path.join(here, "..", "node_modules", ".cache");
mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-col5779-")), out = path.join(dir, "parts.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, buildSync({ stdin: { contents: 'export { default as StepPane } from "./src/components/StepPane.jsx"; export * from "./src/components/toolParts.jsx"; export * from "./src/modules/viewer/panes/paneParts.jsx"; export { default as PicksNet } from "./src/modules/viewer/panes/PicksNet.jsx";', resolveDir: path.join(here, ".."), loader: "jsx" },
  bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic", external: ["react", "react-dom", "react/jsx-runtime"] }).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server");
const P = await import(pathToFileURL(out).href), h = React.createElement, html = (...a) => renderToStaticMarkup(h(...a));

const pane = (extra) => html(P.StepPane, { id: "p", label: "Pane", column: true, steps: [{ key: "unit", label: "Unit", body: "CHOICES" }], action: { label: "Build it", onClick() {} }, fineTune: h("details", null, "FINE"), ...extra });

test("a column pane: the choices, Fine-tune, one gold Build, no step bar, no Back / Next; the result under it only when there is one", () => {
  const before = pane({ result: { key: null, body: null } });
  assert.doesNotMatch(before, /tablist|Back|Next|data-step-body="result"/);
  assert.equal(before.match(/gs-btn--primary/g).length, 1);
  assert.match(before, /data-step="unit"/);
  const after = pane({ result: { key: "r1", title: "Top of A", body: "FIGURES" } });
  assert.match(after, /data-step="result"/);
  const at = ["CHOICES", "FINE", "Build it", "Top of A", "FIGURES"].map((x) => after.indexOf(x));
  assert.deepEqual(at, [...at].sort((a, b) => a - b), "in the order drawn"); assert.ok(at[0] > 0);
});

test("a result whose surface was removed goes away with it (#5690)", () => assert.doesNotMatch(pane({ result: { key: null, title: "Top of A", body: false } }), /Top of A/));

test("Segmented: fill shares out the width and takes a tooltip; Figures: tight, a level's colour, a missing tile left out", () => {
  const s = html(P.Segmented, { label: "Shape", options: [["a", "Auto", "why"], ["b", "Tight"]], value: "a", onChange() {}, fill: true });
  assert.match(s, /flex:1 1 auto/); assert.match(s, /title="why"/);
  assert.doesNotMatch(html(P.Segmented, { label: "Shape", options: [["a", "Auto"]], value: "a", onChange() {} }), /flex:1 1 auto/, "elsewhere as before");
  const f = html(P.Figures, { tight: true, tiles: [["Worst", "9 m", null, "high"], false, ["n", "3"]] });
  assert.match(f, /padding:5px 8px/); assert.match(f, /--color-danger-fg/);
  assert.match(html(P.Figures, { tiles: [["n", "3"]] }), /padding:7px 10px/);
});

test("the figures of a surface run: typical and worst miss, surfaces, contacts left out only when some were", () => {
  const r = { n: 1, names: ["Top of A"], typicalMissM: 2.1, worstMissM: 9, left: 0, of: 40 };
  assert.doesNotMatch(html(P.RunFigures, { r }), /Contacts left out/);
  assert.match(html(P.RunFigures, { r: { ...r, left: 4 } }), /Contacts left out.*4 \/ 40/);
  assert.equal(P.runTitle(r), "Top of A"); assert.equal(P.runTitle({ names: ["Top of A", "Top of B", "Top of C"] }), "Top of A +2");
});

test("a unit's holes and intervals: its logged values only, in the holes the model takes", () => {
  const rows = [{ hole_id: "H1", value: "A" }, { hole_id: "H1", value: "A" }, { hole_id: "H2", value: "B" }, { hole_id: "H3", value: "A" }];
  assert.deepEqual(unitCount(rows, ["A"]), { holes: 2, intervals: 3 });
  assert.deepEqual(unitCount(rows, ["A", "B"], { H1: false }), { holes: 2, intervals: 2 });
  assert.deepEqual(unitCount(rows), { holes: 3, intervals: 4 });
  assert.deepEqual(unitCount(undefined, ["A"]), { holes: 0, intervals: 0 });
});

// Structures
const tight = [[60, 110], [62, 112], [58, 108], [61, 111], [59, 109]].map(([dip, azimuth], i) => ({ hole_id: `H${i}`, value: "FZ", dip, azimuth }));
const fan = Array.from({ length: 60 }, (_, i) => ({ hole_id: "R", value: "SHR", dip: 90 - (Math.asin(((i + 0.5) / 60)) * 180) / Math.PI, azimuth: (i * 137.508) % 360 })); // poles spread evenly over the hemisphere
test("one type's picks: the oriented ones only, in the holes the model takes, with the Stereonet's own mean and k", () => {
  const rows = [...tight, { hole_id: "H9", value: "FZ", dip: null, azimuth: 10 }, { hole_id: "H9", value: "FZ", dip: "", azimuth: "" }, { hole_id: "H9", value: "BED", dip: 10, azimuth: 10 }];
  const r = typePicks(rows, "FZ");
  assert.deepEqual([r.n, r.picks.length], [7, 5]);
  assert.ok(Math.abs(r.stats.meanDip - 60) < 0.5 && Math.abs(r.stats.meanDipDir - 110) < 0.5 && r.stats.k > 500 && !r.stats.noPreferred);
  assert.deepEqual([typePicks(rows, "FZ", { H0: false, H9: false }).n, typePicks(rows, "FZ", { H0: false, H9: false }).picks.length], [4, 4]);
  assert.equal(typePicks(rows, "none").stats, null);
});
test("the poles are one path, the ones that fall together drawn once, and none leaves the net", () => {
  const p = polePath([...fan, ...fan], 66, 62), pts = [...p.matchAll(/M([\d.]+) ([\d.]+)h0/g)];
  assert.ok(pts.length > 50 && pts.length <= 60);
  for (const [, x, y] of pts) assert.ok(Math.hypot(x - 66, y - 66) <= 62.8);
  const [, x, y] = polePath([{ dip: 60, azimuth: 90 }], 66, 62).match(/M([\d.]+) ([\d.]+)h0/); // a plane dipping east has its pole to the west
  assert.ok(Number(x) < 66 && Number(y) === 66);
});
test("beside the net: k of n, the mean plane, k; no mean plane when the picks have no preferred orientation", () => {
  const a = html(P.PicksNet, { rows: tight, type: "FZ", shown: null });
  assert.match(a, /5 \/ 5/); assert.match(a, /60° → 110°/); assert.doesNotMatch(a, /no preferred orientation/);
  const b = html(P.PicksNet, { rows: fan, type: "SHR", shown: null, note: { note: "in the model area" } });
  assert.match(b, /none/); assert.match(b, /no preferred orientation/); assert.match(b, /in the model area/); assert.doesNotMatch(b, / → /);
});
test("Implicit surface and Structures each show their own newest run, whichever was built last", () => {
  const mk = (runId, name, tool = "implicit surface (GemPy)") => ({ name, params: { runId, tool, contactFit: { points: 9, typicalMissM: 1, worstMissM: 2 } } });
  const list = [mk("i", "Top of A"), mk("s", "Structure: FZ"), mk("f", "Fault: F1"), mk("k", "Top of B", "stratigraphic stack (GemPy)"), mk("k", "Top of C", "stratigraphic stack (GemPy)")];
  assert.deepEqual([implicitResult(list).runId, structuralResult(list).runId], ["i", "s"]);
  assert.deepEqual([implicitResult([list[1]]), structuralResult([list[0]])], [null, null]);
});
