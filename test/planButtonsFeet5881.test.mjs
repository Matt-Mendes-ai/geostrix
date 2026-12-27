// TASKS.csv #5881 — in a project in feet every button that hands a target to Planned holes is grey and says why: "Plan a hole past this end" looked live, though the
// form it opens cannot aim there; and the round Plan buttons were out of the keyboard's reach, so their reason was too. SYNTHETIC data only.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import React from "react";
import TR, { act } from "react-test-renderer";
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), cache = path.join(root, "node_modules", ".cache");
fs.mkdirSync(cache, { recursive: true });
const dir = mkTemp(path.join(cache, "gs-plan5881-"));
test.after(() => fs.rmSync(dir, { recursive: true, force: true }));
const out = path.join(dir, "b.mjs");
fs.writeFileSync(out, (await build({ stdin: { contents: `export { default as EndInOreList } from "./src/components/EndInOreList.jsx";
export { default as PlaceRows, PlanButton } from "./src/components/TargetRows.jsx"; export * from "./src/lib/metreUnits.js"; export { metresBlock } from "./src/lib/metresBlock.js"; export { installEpsgRegistry } from "./src/lib/crsDefs.js";`, resolveDir: root, loader: "js" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "three", "lucide-react", "@phosphor-icons/react", "papaparse", "proj4", "xlsx"], loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" }, logLevel: "error" })).outputFiles[0].text);
const L = await import(pathToFileURL(out).href), F = await import("../src/lib/startChecklistFind.js"), D = await import("../src/lib/crsDefs.js");
for (const m of [L, D]) m.installEpsgRegistry(JSON.parse(fs.readFileSync(path.join(root, "src/lib/epsgRegistry.json"), "utf8")));
const REASON = "Needs a CRS in metres.";
const NO = { feet: { epsg: 2285, crsSet: true }, "latitude / longitude": { epsg: 4326, crsSet: true } }, YES = { metres: { epsg: 26910, crsSet: true }, "no CRS yet": { epsg: 26910, crsSet: false } };
const h = React.createElement;

const assays = [{ hole_id: "S-1", from: 0, to: 10, values: { Au: 1 }, Au: 1 }, { hole_id: "S-1", from: 10, to: 20, values: { Au: 4 }, Au: 4 }];
const TOOLS = {
  "Evidence overlay and Undrilled zones, the round button": (plan) => h(L.PlaceRows, { rows: [{ n: 1, figure: "0.9", bar: 0.9, place: "E 1 N 2", to: { x: 1, y: 2, z: 3 } }], action: (r) => h(L.PlanButton, { n: r.n, onClick: () => plan(r.to), title: "How it aims" }) }),
  "Holes that stopped in ore, Plan a hole past this end": (plan) => h(L.EndInOreList, { assays, elements: [{ symbol: "Au", unit: "ppm" }], units: { Au: "ppm" }, traces: new Map([["S-1", [{ md: 0, x: 0, y: 0, z: 100 }, { md: 20, x: 0, y: 0, z: 80 }]]]),
    collars: [{ hole_id: "S-1", x: 0, y: 0, z: 100, length: 20 }], survey: [], onPlanTo: plan }),
};
async function buttonOf(make, project) {
  L.setUnitsProject(project); const planned = []; let r;
  await act(async () => { r = TR.create(make((t) => planned.push(t))); });
  const cut = r.root.findAll((n) => n.props?.["aria-label"] === "Cut-off of the last sample" && n.type === "input")[0];
  if (cut) { await act(async () => { cut.props.onFocus?.({ target: { select() {} } }); cut.props.onChange({ target: { value: "2" } }); }); await act(async () => { cut.props.onBlur?.({ target: { value: "2" } }); }); }
  const b = r.root.findAll((n) => n.type === "button" && /Plan a hole/.test((n.props["aria-label"] || "") + [].concat(n.children).join("")));
  assert.equal(b.length, 1); const p = { ...b[0].props };
  await act(async () => { p.onClick?.({}); }); await act(async () => r.unmount()); return { p, planned };
}
for (const [name, make] of Object.entries(TOOLS)) test(name, async () => {
  for (const [crs, project] of Object.entries(NO)) {
    const { p, planned } = await buttonOf(make, project); assert.equal(L.metresBlock(project), REASON);
    assert.deepEqual([p["aria-disabled"], p.title, planned.length], [true, REASON, 0], crs);
    assert.ok(!p.disabled && p.tabIndex !== -1, `${crs}: the keyboard reaches it, so the reason is read there too`);
  }
  for (const [crs, project] of Object.entries(YES)) {
    const { p, planned } = await buttonOf(make, project);
    assert.equal(p["aria-disabled"], undefined, crs); assert.ok(!p.disabled); assert.notEqual(p.title, REASON); assert.equal(planned.length, 1, `${crs}: one press, one target`);
  }
});
test("Find: Probable grade and Drill program, which Planned holes does not show in feet, are grey there with the reason and move nothing", async () => {
  const cmds = F.allCommands().filter((c) => c.tool === "Planned holes"), pane = F.allCommands().find((c) => c.kind === "tool" && c.name === "Planned holes");
  assert.deepEqual(cmds.map((c) => c.label), ["Probable grade", "Drill program"]);
  const store = (project) => ({ project, collars: [{ hole_id: "S-1" }], assayElements: [{ symbol: "Au" }] });
  for (const c of cmds) {
    for (const p of Object.values(NO)) { assert.deepEqual(F.statusOf(c, store(p)), { reason: REASON }); assert.deepEqual(await F.runCommand(c, store(p)), { ok: false, reason: REASON }); }
    for (const p of Object.values(YES)) assert.equal(F.statusOf(c, store(p)), null);
  }
  for (const p of [...Object.values(NO), ...Object.values(YES)]) assert.equal(F.statusOf(pane, store(p)), null, "the panel itself still opens: holes are typed, imported, listed and exported there in feet (#5362)");
});
test("no other button hands a target over, and each goes through the one check", () => {
  const files = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
  const calls = files(path.join(root, "src")).flatMap((f) => fs.readFileSync(f, "utf8").split("\n").filter((l) => /onPlanTo\(|setPlanTarget\(/.test(l)).map((l) => [path.basename(f), l]));
  assert.deepEqual(calls.map(([f]) => f).sort(), ["EndInOreList.jsx", "EvidenceOverlayPane.jsx", "UndrilledZonesPane.jsx", "ViewerModule.jsx", "ViewerModule.jsx"]);
  for (const [f, l] of calls) assert.match(l, f === "ViewerModule.jsx" ? /onPlanTo=\{/ : /planProps\(\(\) => onPlanTo\(|<PlanButton [^\n]*onPlanTo\(/, f);
  assert.match(fs.readFileSync(path.join(root, "src/components/StartDialogsFind.jsx"), "utf8"), /statusOf\(c, store\)\?\.fix\) setOpen\(false\);/, "Find stays open and says the reason");
});
