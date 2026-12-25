// TASKS.csv #3932 (Matt's decision, 2026-11-21) — the change tools end to end, started EXACTLY as Claude Desktop starts the server (powershell.exe on electron/mcp-bridge.ps1
// with the entry's environment, stdio pipes) against the real host on a real pipe. Every change tool is called with 'Allow AI apps to make changes' off (each refused before
// the window, with what to do) and then on (each done through lib/mcpActions.js on a made-up project, with stand-in panes for the module tools and a 'yes' to the download
// box; no network). Windows only (PowerShell), as test/mcpBridgePs3925.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn, CHILD_TEST_MS } from "./helpers/childGuard.mjs"; // #4228 — the child is killed after the test, passed or not
import { createRequire } from "node:module";
import { runChange, ACTIONS } from "../src/lib/mcpActions.js";
// TASKS.csv #3962 (P5) — the drill planner's changes need a drilled field to model, which this made-up project is not: here (the relay and the
// switch are what is tested) they stand in with the short answer each gives; drillPlannerP5_3962 runs them for real on a synthetic field
const PLANNER_STANDINS = {
  run_drill_planner: async () => ({ ok: true, tracked: true, say: "suggested a drill program", data: { changed: "a suggested program (no hole added)", program_id: "prog_x", holes: 5 } }),
  add_program_holes: async () => ({ ok: true, tracked: true, say: "added planned holes", data: { changed: "planned holes added (proposed)", program_id: "prog_x" } }),
  set_planned_hole_status: async () => ({ ok: true, tracked: true, say: "marked PLAN-1 approved", data: { changed: "a planned hole's status", hole: "PLAN-1", status: "approved" } }),
};
import { runTool } from "../src/lib/mcpTools.js";
import { viewAction } from "../src/modules/viewer/mcpViewAction.js";

const require = createRequire(import.meta.url);
const { createHost } = require("../electron/mcpHost.js");
const proto = require("../electron/mcpProtocol.js");
const SCRIPT = decodeURIComponent(new URL("../electron/mcp-bridge.ps1", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const win32 = process.platform === "win32";
const rpc = (id, method, params = {}) => JSON.stringify({ jsonrpc: "2.0", id, method, params });

// a made-up project with the store functions the actions call
function project() {
  const s = {
    project: { name: "Test project", epsg: 26909, crsSet: true }, desurveyMethod: "minimum_curvature",
    collars: [{ hole_id: "DH-23-001", x: 1000, y: 2000, z: 300, azimuth: 0, dip: -90, length: 100, attrs: { Type: "DD" } }, { hole_id: "DH-23-002", x: 1100, y: 2000, z: 305, azimuth: 90, dip: -60, length: 80, attrs: { Type: "RC" } }],
    survey: [], assayElements: [{ symbol: "Au", unit: "ppm" }],
    surfaceElements: [{ symbol: "Cu", unit: "ppm" }], surfaceSamples: Array.from({ length: 24 }, (_, i) => ({ id: `S${i}`, medium: "soil", x: 1000 + i * 10, y: 2000, values: { Cu: 20 + i * 3 + (i % 5) } })), geochemThresholds: [],
    assays: [[0, 1, 0.5], [1, 2, 2], [2, 3, 3]].map(([from, to, Au]) => ({ hole_id: "DH-23-001", from, to, values: { Au } })),
    layers: { litho: [{ hole_id: "DH-23-001", from: 0, to: 2, value: "AND" }] }, sections: [], codeDictionary: {},
    layoutPages: [{ id: "p1", name: "Page 1", elements: [] }], activeLayoutPageId: "p1", rasters: [], terrain: null,
  };
  Object.assign(s, {
    undoCheckpoint: () => {}, goToModule: () => {}, setLayoutPageFormat: () => {},
    upsertSection: (x) => { s.sections = [...s.sections, x]; }, deleteSection: (id) => { s.sections = s.sections.filter((x) => x.id !== id); },
    addLayoutPages: (pages) => { const ids = pages.map((_, i) => `new_${i}`); s.layoutPages = [...s.layoutPages, ...pages.map((p, i) => ({ ...p, id: ids[i] }))]; return ids; },
    deleteLayoutPage: () => {}, removeRaster: () => {}, removeTerrain: () => {},
    setGeochemThresholds: (fn) => { s.geochemThresholds = typeof fn === "function" ? fn(s.geochemThresholds) : fn; },
  });
  return s;
}
// the panes that answer the module tools (Layout's makeSheet, StrixViewer, Maps' fetches), as their useModuleAction handlers do
function standInPanes(s) {
  if (!globalThis.window) globalThis.window = new EventTarget();
  const v = { collars: s.collars, layers: s.layers, assayElements: s.assayElements, terrain: null, sections: s.sections, holeColourBy: "", layerVisible: {}, assayVisible: false, assayDisplayElements: [],
    camState: { current: { theta: 0, phi: 1, radius: 100, target: null } }, cameraRef: { current: { __update() {} } }, fitButton() {}, zoomToHole() {}, reopenSection() {}, updateTerrain() {} };
  const set = (k) => (fn) => { v[k] = typeof fn === "function" ? fn(v[k]) : fn; };
  Object.assign(v, { setHoleColourBy: set("holeColourBy"), setLayerVisible: set("layerVisible"), setAssayVisible: set("assayVisible"), setAssayDisplayElements: set("assayDisplayElements"), toggleAssayElement: (x) => { v.assayDisplayElements = [...v.assayDisplayElements, x]; } });
  const on = (e) => {
    const { action, payload: p } = e.detail;
    if (action === "mcp-make-sheet") p.reply({ ok: true, name: "Plan map", ids: ["pm"] });
    else if (action === "mcp-filter-raster") p.reply({ ok: true, changed: "raster", name: "Mag TMI - First vertical derivative (1VD)", ids: ["rf"], filter: "vd1", units: "nT/m" });
    else if (action === "mcp-grid-holes") p.reply({ ok: true, changed: "raster", name: "Au highest per hole IDW 50 m", ids: ["rh"], source: "holes", value: "Au", statistic: "max", method: "idw", cells: "30 x 20" });
    else if (action === "mcp-level-surveys") p.reply({ ok: true, changed: "calculated element", name: "Cu_lev", element: "Cu", medium: "soil", method: "ties", tie_sites: 14, factor: 1.35, levelled_samples: 120, reference_samples: 80 });
    else if (action === "mcp-anomaly-score") p.reply({ ok: true, changed: "calculated element", name: "MCD_score", source: "surface", samples_scored: 24, elements: ["Cu", "Zn", "Pb"], above_line: 1 });
    else if (action === "mcp-grid-run") p.reply({ ok: true, changed: "raster", name: "mag.csv min. curvature 25 m", ids: ["rg"], survey: "mag.csv", method: "mincurv", cells: "120 x 80" });
    else if (action === "mcp-view") p.reply(viewAction({ ...v, sections: s.sections }, p));
    else if (action === "mcp-fetch-satellite") p.reply({ ok: true, name: "Sentinel-2 test scene", ids: ["r1"], pictures: 1, over: "holes", area_cloud_percent: 0 });
    else if (action === "mcp-fetch-terrain") p.reply({ ok: true, name: "Copernicus DEM GLO-30", id: "t1", grid: "10 x 10" });
    else if (action === "mcp-estimate-open") p.reply({ ok: true, changed: "block model", name: "Au estimate (idw2, 10m)", id: "v1", element: "Au", blocks: 120, lines: ["120 block(s) estimated"], not_a_resource_estimate: "Not a resource estimate.", revert() {} }); // #3932 batch 3
    else if (action === "mcp-model") p.reply({ ok: true, changed: p.op === "surface" ? "body surface" : p.op === "block_model" || p.op === "shell_blocks" ? "block model" : p.op === "vein" ? "vein surface" : p.op === "alteration" ? "alteration halo" : p.op === "fault" ? "fault surface" : p.op === "map_model" ? "model from map" : "grade shell", built: [p.op === "fault" ? "Fault: Fault 1" : "Top of DYK"], map: "Geology", ids: ["m1"], why: ["Cells 20 m"], notes: [], revert() {} }); // #3932 batch 2: the guided build, stood in for
  };
  window.addEventListener("geostrix-module-action", on);
  return () => window.removeEventListener("geostrix-module-action", on);
}

const CALLS = [ // each change tool with arguments its schema accepts
  ["make_section", { from: { x: 1000, y: 1900 }, to: { x: 1000, y: 2100 }, name: "B-B" }],
  ["make_sheet", { kind: "plan" }],
  ["add_best_intercepts", { element: "Au", cutoff: 1 }],
  ["colour_holes", { by: "field", name: "Type" }],
  ["show_layers", { layers: ["litho"], visible: true }],
  ["set_view", { view: "top" }],
  ["fetch_satellite_image", { max_cloud_percent: 20 }],
  ["fetch_terrain", {}],
  ["build_surface", { rock: "DYK" }], // #3932 batch 2
  ["build_grade_shell", { element: "Au" }],
  ["run_drill_planner", { element: "Au", max_holes: 5 }], // TASKS.csv #3962 (P5)
  ["add_program_holes", { program_id: "prog_x", holes: "above_line" }],
  ["set_planned_hole_status", { hole: "PLAN-1", status: "approved" }],
  ["add_block_model", {}],
  ["build_grade_estimate", { element: "Au" }], // #3932 batch 3
  ["add_grade_shell_blocks", {}],
  ["build_vein", { code: "QV" }],
  ["build_alteration", { code: "SER" }],
  ["build_fault", { name: "Shear", evidence: ["pick", "logged"], extent: "finite", margin_m: 150 }], // #4053 batch 4
  ["model_from_map", { relation: "Conformable", faults: "auto" }],
  ["set_threshold", { element: "Cu", rule: "p95" }], // #4093 batch 5
  ["filter_raster", { raster: "raster_1", filter: "vd1" }],
  ["grid_survey", { survey: "mag.csv", method: "mincurv", cell_m: 25 }],
  ["grid_hole_values", { source: "holes", value: "Au", statistic: "max" }], // #4093 piece C
  ["anomaly_score", { source: "surface", elements: ["Cu", "Zn", "Pb"] }],
  ["level_surveys", { element: "Cu", reference: "project samples", survey: "Public 2012", method: "ties" }], // #4093 piece D
];

test("#3932 through the PowerShell relay, as Claude Desktop starts it: every change tool refused with the switch off (the window never sees one), then each done with it on", { skip: !win32 && "PowerShell bridge: Windows only", timeout: CHILD_TEST_MS }, async () => {
  assert.deepEqual(CALLS.map((c) => c[0]).sort(), proto.TOOLS.filter(proto.isChangeTool).map((t) => t.name).sort(), "every change tool is called here");
  const dir = mkTemp(path.join(os.tmpdir(), "gx mcp 3932 ")), s = project(), off = standInPanes(s), seen = [], asked = [];
  let host;
  const win = { isDestroyed: () => false, webContents: { send: (ch, msg) => {
    if (ch !== "mcp-request") return;
    seen.push([msg.name, !!msg.change]);
    (msg.change ? runChange(msg.name, msg.args, { getStore: () => s, client: msg.client, settle: async () => {}, actions: { ...ACTIONS, ...PLANNER_STANDINS } }) : Promise.resolve(runTool(msg.name, msg.args, s))).then((r) => host.respond(msg.id, r));
  } } };
  const prefs = {};
  host = createHost({ userDataDir: dir, getWindow: () => win, askAllow: async (c, o) => { asked.push(["allow", o?.changes ? "changes" : "read"]); return "once"; }, askNetwork: async (c, t) => { asked.push(["download", t]); return true; }, limits: { ...proto.LIMITS, changesPerMinute: 30 } /* #3932 batch 2: eleven change tools in one minute */, isOnline: () => true, readPrefs: () => prefs, writePrefs: (p) => Object.assign(prefs, p) });
  try {
    assert.ok((await host.setEnabled(true, false)).ok);
    const child = spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", SCRIPT], { env: { ...process.env, GEOSTRIX_USER_DATA: dir }, stdio: ["pipe", "pipe", "pipe"], windowsHide: true });
    const chunks = []; child.stdout.on("data", (c) => chunks.push(c));
    const exited = new Promise((res) => child.on("exit", (code) => res(code)));
    const lines = () => Buffer.concat(chunks).toString("utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
    const waitFor = async (n, ms = 20000) => { const end = Date.now() + ms; while (lines().length < n && Date.now() < end) await new Promise((r) => setTimeout(r, 25)); assert.ok(lines().length >= n, `${lines().length} of ${n} answers`); return lines(); };
    let id = 1, n = 0;
    const send = (method, params) => { child.stdin.write(`${rpc(id++, method, params)}\n`); n++; };
    send("initialize", { protocolVersion: "2025-06-18", clientInfo: { name: "Claude Desktop" }, capabilities: {} });
    await waitFor(n);
    send("tools/list");
    const listed = (await waitFor(n)).at(-1).result.tools.map((t) => t.name);
    for (const [name] of CALLS) assert.ok(listed.includes(name), `${name} listed while off`);
    // the switch off: each refused with what to do; a read still works
    for (const [name, args] of CALLS) send("tools/call", { name, arguments: args });
    send("tools/call", { name: "project_summary", arguments: {} });
    send("tools/call", { name: "guide_status", arguments: {} }); // #4053: a read, so it works with the switch off
    const offAnswers = (await waitFor(n)).slice(-CALLS.length - 2);
    offAnswers.slice(0, -2).forEach((a, i) => { assert.equal(a.result.isError, true, CALLS[i][0]); assert.equal(a.result.content[0].text, proto.CHANGES_OFF, CALLS[i][0]); });
    assert.equal(offAnswers.at(-2).result.isError, false); assert.equal(offAnswers.at(-1).result.isError, false);
    assert.match(JSON.parse(offAnswers.at(-1).result.content[0].text).steps[0].id, /^data$/, "guide_status answers its seven steps");
    assert.deepEqual(seen, [["project_summary", false], ["guide_status", false]], "no change reached the window while off");
    assert.deepEqual(asked, [["allow", "read"]]);
    // on: the app is asked once about changes, each download is asked for, each tool done with a short answer
    assert.ok(host.setChanges(true).ok);
    for (const [name, args] of CALLS) send("tools/call", { name, arguments: args });
    child.stdin.end();
    const onAnswers = (await waitFor(n, 30000)).slice(-CALLS.length);
    onAnswers.forEach((a, i) => {
      assert.equal(a.result.isError, false, `${CALLS[i][0]}: ${a.result.content[0].text}`);
      const d = JSON.parse(a.result.content[0].text);
      assert.equal(d.ok, true, CALLS[i][0]); assert.ok(d.changed, CALLS[i][0]);
      assert.ok(a.result.content[0].text.length < 400, `${CALLS[i][0]}: a short answer`);
    });
    assert.deepEqual(asked, [["allow", "read"], ["allow", "changes"], ["download", "fetch_satellite_image"], ["download", "fetch_terrain"]]);
    assert.deepEqual(seen.slice(2), CALLS.map(([name]) => [name, true]));
    assert.equal(s.sections.at(-1).name, "B-B"); assert.equal(s.layoutPages.at(-1).name, "Best intercepts");
    assert.equal(await exited, 0);
    assert.equal(host.status().activity.filter((a) => a.change && a.ok).length, CALLS.length);
  } finally { off(); host.stop(); fs.rmSync(dir, { recursive: true, force: true }); }
});
