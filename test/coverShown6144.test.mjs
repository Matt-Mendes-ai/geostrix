// TASKS.csv #6144 — cover is the same everywhere: the role set under Modelling codes wins over the name (isCoverUnit, #6115) in the Lithology groups card, the unit
// pickers, the section report and its sheet. SYNTHETIC data.
import { mkTemp } from "./helpers/mkTemp.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build } from "esbuild";
import * as M from "../src/lib/modellingCodes.js";
import { groupMcodeRole, roleForLithology } from "../src/lib/layers.js";
import { fillAreas } from "../src/lib/sectionReport.js";
import { sectionSheetData } from "../src/lib/sectionSheetData.js";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), ".."), src = (f) => readFileSync(path.join(root, f), "utf8");
mkdirSync(path.join(root, "node_modules", ".cache"), { recursive: true });
const dir = mkTemp(path.join(root, "node_modules", ".cache", "gs-cover6144-")), out = path.join(dir, "lg.mjs");
process.on("exit", () => { try { rmSync(dir, { recursive: true, force: true }); } catch { /* gone */ } });
writeFileSync(out, (await build({ stdin: { contents: 'export { default as Groups } from "./src/modules/viewer/panes/LithoGroupsPane.jsx"; export { default as Report } from "./src/components/SectionReport.jsx";', resolveDir: root, loader: "jsx" }, bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
  external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse", "three"], logLevel: "silent", loader: { ".js": "jsx", ".svg": "text", ".png": "dataurl", ".css": "empty", ".wasm": "empty" },
  plugins: [{ name: "no-suggest", setup(b) { b.onResolve({ filter: /LithoSuggestBox/ }, () => ({ path: "x", namespace: "s" })); b.onLoad({ filter: /.*/, namespace: "s" }, () => ({ contents: "export default () => null;", loader: "js" })); } }] })).outputFiles[0].text);
const React = (await import("react")).default, { renderToStaticMarkup } = await import("react-dom/server"), P = await import(pathToFileURL(out).href);

const groups = [{ id: "g", name: "COVERS", codes: ["LIMEST"] }, { id: "t", name: "TILLS", codes: ["TILL"] }], groupOf = (v) => groups.find((g) => g.codes.includes(v))?.name || null, byDefault = (n) => groupMcodeRole(n, groups);
const mc = (roles) => ({ codes: Object.entries(roles).map(([name, role]) => ({ name, role })), assign: {}, ties: [] });
const SET = mc({ COVERS: "overburden", TILLS: "stratigraphic", GRAVEL: "stratigraphic", BASALT: "overburden" });
const NAMES = { LIMEST: true, TILL: false, GRAVEL: false, BASALT: true, SAND: true, SHALE: false, COVERS: true, TILLS: false };

test("the role a list shows agrees with the runs: a logged code, a code in a group, a group, a role against the name", () => {
  const shown = (u, set) => M.shownRole(roleForLithology(u), u, set, groupOf, byDefault);
  for (const [u, cover] of Object.entries(NAMES)) { assert.equal(M.isCoverUnit(u, SET, groupOf, byDefault), cover, u); assert.equal(shown(u, SET) === "overburden", cover, u); }
  for (const g of groups) assert.equal(M.shownRole(g.name === "TILLS" ? "overburden" : "stratigraphic", g, SET, groupOf, byDefault) === "overburden", NAMES[g.name], g.name);
  for (const u of ["LIMEST", "TILL", "SAND", "FAULT", "DYKE", "SHALE"]) assert.equal(shown(u, null), roleForLithology(u), "no role set: as before, " + u);
  assert.equal(M.shownRole(null, { name: "MIXED", codes: [] }, null, groupOf, byDefault), null, "a group of several roles still shows none");
});

test("the pickers and the group's card are given that role", () => {
  assert.match(src("src/modules/viewer/ModellingPanes.jsx"), /const rawRole = \(u\) => shownRole\(/);
  assert.match(src("src/modules/ViewerModule.jsx"), /const lithoGroupRole = \(g\) => \{[^\n]*return shownRole\(/);
});

test("the Lithology groups card: the role set under Modelling codes, its OB badge, and no hint to set what is set", () => {
  const off = () => {}, draw = (g, role, setRole, crossCuts = false) => renderToStaticMarkup(React.createElement(P.Groups, { toolPane: "groups", addLithoGroup: off, askPrompt: off, emptyPaneHint: (t) => t, expandedLithoGroupId: g.id, layers: { litho: [] }, lithoGroupCrossCuts: () => crossCuts, lithoGroupRole: () => role, setRoleOf: () => setRole,
    lithoGroups: [g], lithoUnitsAll: g.codes, litho_units: g.codes, paneHeader: () => null, removeLithoGroup: off, setExpandedLithoGroupId: off, updateLithoGroup: off }));
  const set = draw(groups[0], "overburden", "overburden"); assert.match(set, />OB</); assert.match(set, /Role: <b>overburden<\/b>/); assert.ok(!set.includes("from its codes") && !set.includes("Every member is"));
  const against = draw(groups[1], "stratigraphic", "stratigraphic"); assert.ok(!/>OB</.test(against)); assert.match(against, /Role: <b>stratigraphic<\/b>/);
  const named = { id: "i", name: "Intrusive", codes: ["BASALT"] }; assert.match(draw(named, "stratigraphic", null), /Its name suggests/); assert.ok(!draw(named, "stratigraphic", "stratigraphic").includes("Its name suggests"));
  assert.match(draw(groups[1], "overburden", null), /Every member is overburden/, "from its codes, as before");
  const both = draw(groups[0], "overburden", "overburden", true); assert.ok(/>OB</.test(both) && !/>X-cut</.test(both), "one badge");
});

const line = (unit, z) => ({ id: unit, unit, color: "#123456", kind: "contact", points: [{ x: 0, y: 0, z }, { x: 100, y: 0, z }] });
const shownData = (cover) => ({ section: { ax: 0, ay: 0, bx: 100, by: 0, azimuth: 90, corridor: 20 }, title: "S", project: { name: "P", epsg: null }, holes: [{ hole_id: "H1", trace: [{ x: 50, y: 0, z: 100, md: 0 }, { x: 50, y: 0, z: 0, md: 100 }] }], points: [], intervals: [], planes: [], plannedHoles: [], surfaceTraces: [], legendItems: [], assayLegend: [],
  elevationProfile: [{ d: 0, z: 100 }, { d: 100, z: 100 }], ...(cover ? { unitTags: { cover } } : {}) });

test("a drawn contact of a unit that is cover is the base of its band, filled up to the ground", () => {
  const at = (unit, isCover) => fillAreas([{ id: "o", unit, pts: [[0, 80], [10, 80]] }], { minL: 0, maxL: 10, minZ: 0, ground: () => 100, ...(isCover ? { isCover } : {}) }).areas[0].at.z;
  assert.equal(at("LIMEST", (u) => u === "LIMEST"), 90); assert.equal(at("LIMEST"), 40); assert.equal(at("Overburden"), 90); assert.equal(at("Overburden", () => false), 40);
});

test("the section report takes the project's roles; without them, as in a saved sheet, it goes by the name", () => {
  const fill = (unit, cover) => renderToStaticMarkup(React.createElement(P.Report, { data: shownData(cover), contacts: [line(unit, 60)] })).match(new RegExp(`data-fill="${unit}"[^>]*fill="(#\\w+)"`))?.[1];
  assert.equal(fill("LIMEST", { LIMEST: true }), "#e9e0c4"); assert.equal(fill("LIMEST", null), "#123456");
  assert.equal(fill("Overburden", { Overburden: false }), "#123456"); assert.equal(fill("Overburden", null), "#e9e0c4"); assert.equal(fill("OB base", { LIMEST: true }), "#e9e0c4", "a name the project does not know");
});

test("a sheet keeps the roles of what is drawn on it, and nothing when there is none", () => {
  const sd = sectionSheetData(shownData({ LIMEST: true, SHALE: false, SAND: true }), { contacts: [line("LIMEST", 60), line("SHALE", 30)] });
  assert.deepEqual(sd.unitTags, { cover: { LIMEST: true, SHALE: false } });
  assert.ok(!("unitTags" in sectionSheetData(shownData({ LIMEST: true }), { contacts: [] })) && !("unitTags" in sectionSheetData(shownData(null), { contacts: [line("LIMEST", 60)] })));
});
