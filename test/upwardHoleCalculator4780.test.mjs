// TASKS.csv #4780 (Codex audit 18) — the core orientation calculator filled an upward hole's dip from the survey as -30 (the app's own sign:
// positive down) and then read every negative dip as the negative-down convention of a typed value, so it solved for a hole going DOWN:
// 15.25° toward 315.23 instead of 44.77, and hole_dip_used was saved as +30. The dip now keeps its direction from the survey to the saved
// pick, and a typed upward hole is said with the "Upward hole" box.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
import { pathToFileURL, fileURLToPath } from "node:url";
import { build } from "esbuild";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { staleCalculatorPicks } from "../src/lib/dataQC.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const here = path.dirname(fileURLToPath(import.meta.url));
mkdirSync(path.join(here, "..", "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(here, "..", "node_modules", ".cache", "gs-calc4780-"));
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
// the real component; the store and the window's own hooks (they need a DOM) stubbed
const STUBS = {
  "store.jsx": "export const useStore = () => ({ project: { crsSet: true } });",
  "useEscapeKey.js": "export const useEscapeKey = () => {};",
  "useFocusTrap.js": "export const useFocusTrap = () => {};",
  "leaveGuard.js": "export const useTouchedDraft = () => [() => {}, () => {}]; export const useProjectDraft = () => {}; export const useLeaveGuard = (close) => close;", // #5779: the window is a StepDialog
};
const bundle = await build({
  entryPoints: [path.join(here, "..", "src", "components", "CoreOrientationCalculator.jsx")], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react"], loader: { ".js": "jsx" }, logLevel: "silent",
  plugins: [{ name: "stubs", setup(b) {
    b.onResolve({ filter: /(store\.jsx|useEscapeKey\.js|useFocusTrap\.js|leaveGuard\.js)$/ }, (a) => ({ path: path.basename(a.path), namespace: "stub" }));
    b.onLoad({ filter: /.*/, namespace: "stub" }, (a) => ({ contents: STUBS[a.path], loader: "js" }));
  } }],
});
const out = path.join(dir, "calc.mjs");
writeFileSync(out, bundle.outputFiles[0].text);
const { default: Calculator } = await import(pathToFileURL(out).href);

const collar = (id, dip) => ({ hole_id: id, x: 0, y: 0, z: 0, azimuth: 90, dip, length: 100 });
const stations = (id, dip) => [{ hole_id: id, depth: 0, azimuth: 90, dip }, { hole_id: id, depth: 100, azimuth: 90, dip }];
const bare = (id) => ({ hole_id: id, x: 0, y: 0, z: 0, length: 100 });
// Codex's readings: reference 45° toward 000; reference alpha 20.705 / beta 35; unknown alpha 40 / beta 70
const READINGS = [["Dip direction (°)", 0], ["Dip (°)", 45], ["Alpha (°)", 20.705], ["Beta (°)", 35], ["Alpha (°)", 40], ["Beta (°)", 70]];

// drives the dialog: hole, depth, the readings; then whatever `type` changes by hand; returns what the screen says and the saved pick
async function solve({ collars, survey = [], hole, type }) {
  let saved = null, r;
  await act(async () => { r = TestRenderer.create(React.createElement(Calculator, { collars, survey, fieldStructuralRefs: [], addFieldRef() {}, removeFieldRef() {}, onSaveStructurePick: (p) => { saved = p; }, onClose() {} })); });
  const boxes = (ph) => r.root.findAll((n) => typeof n.type === "function" && n.props["aria-label"] === ph && "allowEmpty" in n.props);
  const put = (node, v) => act(async () => { node.props.onChange(v); });
  await put(r.root.findByProps({ "aria-label": "Hole for the core orientation" }), { target: { value: hole } });
  await put(boxes("Depth (m)")[0], 40);
  const seen = {};
  for (const [ph, v] of READINGS) { const k = (seen[ph] = (seen[ph] || 0) + 1) - 1; await put(boxes(ph)[k], v); }
  if (type) await type({ r, put, boxes });
  const screen = () => JSON.stringify(r.toJSON());
  const button = r.root.findAll((n) => n.type === "button" && /gs-btn--primary/.test(n.props.className || ""))[0];
  await act(async () => { button.props.onClick(); });
  const text = screen();
  await act(async () => { r.unmount(); });
  return { saved, text };
}
const upBox = (r) => r.root.findByProps({ type: "checkbox" });
const dipBox = (boxes) => boxes("Hole dip (0-90°)")[0];
const answer = (s) => [s.saved.dip, s.saved.azimuth, s.saved.hole_dip_used];

test("an upward hole from its collar or its survey: solved and saved as upward, and Data QC agrees with the pick", async () => {
  for (const [what, collars, survey] of [["collar", [collar("SYN-UP", -30)], []], ["survey", [bare("SYN-UP")], stations("SYN-UP", -30)]]) {
    const s = await solve({ collars, survey, hole: "SYN-UP" });
    assert.deepEqual(answer(s), [15.25, 44.77, -30], what);
    assert.doesNotMatch(s.text, /negative-down/, `${what}: nothing was typed`);
    assert.deepEqual(staleCalculatorPicks(collars, survey, [s.saved]), [], `${what}: the saved hole direction is the survey's`);
  }
});

test("a downward hole is unchanged", async () => {
  const down = await solve({ collars: [collar("SYN-DN", 30)], hole: "SYN-DN" });
  const fromSurvey = await solve({ collars: [bare("SYN-DN")], survey: stations("SYN-DN", 30), hole: "SYN-DN" });
  assert.deepEqual(answer(down), answer(fromSurvey));
  assert.equal(down.saved.hole_dip_used, 30);
  assert.equal(down.saved.azimuth, 315.23);
});

test("typed by hand: -30 is still the negative-down convention, and the Upward hole box says up", async () => {
  const collars = [collar("SYN-DN", 30)];
  const negative = await solve({ collars, hole: "SYN-DN", type: ({ put, boxes }) => put(dipBox(boxes), -30) });
  assert.equal(negative.saved.hole_dip_used, 30);
  assert.equal(negative.saved.azimuth, 315.23);
  assert.match(negative.text, /negative-down/);
  const up = await solve({ collars, hole: "SYN-DN", type: async ({ r, put }) => put(upBox(r), { target: { checked: true } }) });
  assert.deepEqual(answer(up), [15.25, 44.77, -30]);
});

test("the next hole sets the box again", async () => {
  const s = await solve({ collars: [collar("SYN-UP", -30), collar("SYN-DN", 30)], hole: "SYN-UP",
    type: ({ r, put }) => put(r.root.findByProps({ "aria-label": "Hole for the core orientation" }), { target: { value: "SYN-DN" } }) });
  assert.equal(s.saved.hole_dip_used, 30);
});
