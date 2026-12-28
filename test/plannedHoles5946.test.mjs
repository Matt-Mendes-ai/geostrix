// TASKS.csv #5946 — Targeting's Planned holes in the new style: a page with the holes, each with its own checks inside, and a page for a new one. What is solved, counted, stored and
// exported is what it was in the step pane. SYNTHETIC holes.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { asked, buildStore, mount, until, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { PlannedHoleAddForm, PlannedHoleChecks } from "./src/components/PlannedHoleParts.jsx"; export { nameAndUnit } from "./src/components/plannedHoleFields.jsx"; export { requestStep } from "./src/lib/stepRequest.js"; export { holeGeometryKey } from "./src/lib/drillPlanner/predictionInputs.js"; export { packBlock } from "./src/lib/interpretations.js"; export { default as Watch } from "./src/components/PlannedHoleSurveyWatch.jsx";`);
// 24 drilled holes on a 50 m grid at 500 m, all to the east at 60° down: the median start, and a minimum of a quarter of 50 m
const collars = Array.from({ length: 24 }, (_, i) => ({ hole_id: `DH-${String(i + 1).padStart(3, "0")}`, x: 1000 + (i % 6) * 50, y: 2000 + Math.floor(i / 6) * 50, z: 500, azimuth: 90, dip: 60, length: 200 }));
const text = (n) => (typeof n === "string" ? n : n.children.map(text).join(""));

async function pane({ holes = [], props = {}, checks = {} } = {}) {
  const v = await mount(B), out = [];
  for (const h of holes) { const id = v.s.addPlannedHole({ ...h, parentId: h.parent ? v.s.plannedHoles.find((x) => x.name === h.parent).id : undefined }); await until(() => v.s.plannedHoles.some((x) => x.id === id), "the hole"); }
  v.put((s) => React.createElement(B.PlannedHoleAddForm, { onAdd: s.addPlannedHole, onStartPick: () => out.push("pick"), collars, survey: [], epsg: 26909, ...props,
    resultBody: s.plannedHoles.length > 0 && React.createElement(B.PlannedHoleChecks, { plannedHoles: s.plannedHoles, collars, survey: [], voxelModels: [], surfaces: [], desurveyMethod: "minimum", onUpdate: s.updatePlannedHole, onRemove: s.removePlannedHole, ...checks }) }));
  await wait();
  const all = (type, f = () => true) => v.root.findAll((n) => n.type === type && f(n.props, n)), at = () => all("div", (p) => p["data-step-pane"] === "plan")[0].props["data-step"];
  const button = (name) => all("button", (p, n) => text(n) === name && !p["aria-label"] || p["aria-label"] === name)[0], square = (id) => all("button", (p) => p["data-square"] === id)[0];
  const shown = (n) => { for (let p = n; p; p = p.parent) if (typeof p.type === "string" && p.props.hidden) return false; return true; };
  const box = (name) => all("input", (p, n) => p["aria-label"] === name && shown(n))[0];
  const press = async (b) => { await b.props.onClick(); await wait(150); };
  const type = async (name, value) => { box(name).props.onChange({ target: { value: String(value) } }); await wait(20); box(name).props.onBlur?.({ target: { value: String(value) } }); await wait(20); };
  const row = (name) => all("div", (p) => p["data-planned-hole"]).find((n) => text(n).startsWith(name)), open = (name) => press(row(name).findAll((n) => n.props?.className === "sp-row-name" && n.type === "button")[0]);
  const list = () => v.s.plannedHoles;
  return { v, all, at, button, square, box, press, type, row, open, list, out, value: (name) => box(name).props.value };
}
const near = { name: "PH-1", x: 1025, y: 2025, z: 500, azimuth: 90, dip: -60, length: 180 }, twin = { name: "PH-2", x: 1003, y: 2003, z: 500, azimuth: 90, dip: -60, length: 100.5 };

test("no hole yet: the New hole page, the list greyed; Add hole takes the medians and the next id, and goes to the list", async () => {
  const r = await pane(); await until(() => r.box("Az°"), "the form");
  assert.equal(r.at(), "new"); assert.equal(r.button("Holes").props.disabled, true); assert.equal(r.button("Add hole").props.disabled, true);
  assert.deepEqual([r.value("Az°"), r.value("Dip°"), r.value("Length m")].map(Number), [90, -60, 200]);
  await r.type("E", 1100); await r.type("N", 2300); await r.type("Collar Elev", 512);
  await r.press(r.button("Add hole")); await until(() => r.list().length && r.at() === "holes", "the list");
  const [h] = r.list();
  assert.deepEqual([h.name, h.x, h.y, h.z, h.azimuth, h.dip, h.length], ["DH-025", 1100, 2300, 512, 90, -60, 200]);
  assert.equal(r.at(), "holes"); assert.ok(r.row("DH-025"));
  await r.press(r.button("New hole")); assert.equal(r.at(), "new");
});

test("each hole carries its own checks: the one inside the minimum says Too close and, opened, which hole and how far; the other says only its distances", async () => {
  const r = await pane({ holes: [near, twin] });
  assert.equal(r.at(), "holes", "opens on the list when there is one");
  assert.match(text(r.all("div", (p) => p["data-plan-figures"] === "")[0]), /Total length280\.5 m.*Too close1/);
  assert.doesNotMatch(text(r.row("PH-1")), /Too close/); assert.match(text(r.row("PH-2")), /Too close/);
  await r.open("PH-2");
  const bad = r.all("div", (p) => p["data-too-close"] === ""); assert.equal(bad.length, 1);
  assert.match(text(bad[0]), /DH-001: within the 12\.5 m minimum all the way to the toe/);
  await r.open("PH-2"); await r.open("PH-1");
  assert.equal(r.all("div", (p) => p["data-too-close"] === "").length, 0); assert.match(text(r.row("PH-1")), /Nearest drilled[\d.]+ m DH-/);
});

test("the minimum and the rates are under Checks and costs, and stay while the New hole page is open", async () => {
  const r = await pane({ holes: [near, twin] });
  await r.type("Min. spacing (m)", 2);
  assert.doesNotMatch(text(r.row("PH-2")), /Too close/);
  await r.press(r.button("New hole")); await r.press(r.button("Holes 2"));
  assert.equal(Number(r.value("Min. spacing (m)")), 2);
  await r.press(r.button("Use the suggested 12.5 m")); assert.match(text(r.row("PH-2")), /Too close/);
  await r.type("Cost ($/m)", 100); await r.type("Per hole ($)", 1000);
  const totals = text(r.all("div", (p) => p["data-plan-totals"] === "")[0]);
  assert.match(totals, /2 holes, 280\.5 m total — est\. \$28,050 at \$100\/m/); assert.match(totals, /program est\. \$30,050/);
  assert.match(text(r.all("div", (p) => p["data-plan-figures"] === "")[0]), /Estimated cost\$30,050/, "the figure is the program's: the metres and what is fixed");
});

test("a hole's card opens Edit, Target, As-drilled and Branch off one at a time, with a way back; Remove asks", async () => {
  const r = await pane({ holes: [near] }); await r.open("PH-1");
  assert.deepEqual(["edit", "target", "actual", "branch", "remove"].map((k) => !!r.square(k)), [true, true, true, true, true]);
  await r.press(r.square("edit")); assert.equal(r.square("edit"), undefined);
  await r.type("Az° grid", 370); await r.type("Dip°", -95);
  assert.deepEqual([r.list()[0].azimuth, r.list()[0].dip], [10, -90], "wrapped and held");
  await r.press(r.button("Back: Edit")); await r.press(r.square("target"));
  await r.type("Target E", 1025); await r.type("Target N", 2125); await r.type("Target Elev", 400);
  assert.deepEqual(r.list()[0].target, { x: 1025, y: 2125, z: 400 });
  await r.press(r.button("Apply solved orientation, 30 m past the target"));
  assert.deepEqual([r.list()[0].azimuth, r.list()[0].dip, r.list()[0].length].map(Math.round), [0, -45, 171]);
  await r.press(r.button("Back: Target")); await r.press(r.square("branch"));
  await until(() => !r.button("Branch off").props.disabled, "the branch tools");
  await r.type("Kick-off (m)", 60); await r.press(r.button("Branch off"));
  const d = r.list()[1]; assert.equal(d.parentId, r.list()[0].id); assert.equal(d.kickoffMd, 60);
  assert.match(text(r.row(d.name)), /Kick-off 60 m on PH-1/);
  await r.press(r.button("Back: Branch off")); await r.press(r.square("remove"));
  assert.ok(asked.some((m) => /Remove planned hole "PH-1"\?/.test(m))); assert.ok(!r.list().some((h) => h.name === "PH-1"));
});

test("the ways to a target: Aim turns the hole, Move moves the collar, Vertical stands over it", async () => {
  const r = await pane(), num = (n) => Number(r.value(n));
  await r.press(r.button("To a target")); assert.deepEqual(["aim", "move", "vertical"].map((k) => r.square(k).props.disabled), [true, true, true]);
  assert.match(r.square("aim").props.title, /Needs the target's E, N and Elev\./);
  await r.type("Target E", 1100); await r.type("Target N", 2050); await r.type("Target Elev", 400);
  await r.press(r.square("vertical"));
  assert.deepEqual([num("E"), num("N"), num("Collar Elev"), num("Az°"), num("Dip°"), num("Length m")], [1100, 2050, 500, 0, -90, 130]);
  await r.type("E", 1000); assert.equal(r.value("Collar Elev"), "", "an Elev read off the ground goes with its place (#4311)");
  await r.type("Collar Elev", 500); await r.press(r.square("aim"));
  assert.deepEqual([num("Az°"), num("Dip°"), num("Length m")], [90, -45, 171.4]);
  await r.type("Dip°", -60); await r.press(r.square("move"));
  assert.equal(num("E"), 1042.3); assert.equal(num("Dip°"), -60);
  await r.press(r.button("Add hole"));
  assert.deepEqual([r.list()[0].target, r.list()[0].pastTargetM], [{ x: 1100, y: 2050, z: 400 }, 30]);
});

test("a target handed over, or a pick, opens the New hole page; the holes' CSV, KML and GPX are on the ribbon alone (#5954), Crossings here", async () => {
  const r = await pane({ holes: [near], checks: { surfaces: [{ id: "s", name: "S", vertices: [], faces: [] }], onExportPierces: () => r.out.push("crossings") } });
  assert.deepEqual(["csv", "kml", "gpx"].filter((k) => r.square(k)), []);
  await r.press(r.square("crossings")); assert.deepEqual(r.out, ["crossings"]);
  await r.press(r.button("New hole")); await r.press(r.button("Pick on view")); assert.equal(r.out.at(-1), "pick");
  await r.press(r.button("Holes 1"));
  assert.equal(r.at(), "holes");
  const p = await pane({ holes: [near], props: { presetTarget: { x: 1100, y: 2050, z: 400, at: 1 } } });
  assert.equal(p.at(), "new"); assert.equal(Number(p.value("Target E")), 1100); assert.match(text(p.all("div", (x) => x["data-hand-note"] === "")[0]), /Target: E 1,100, N 2,050, Elev 400\./);
});

test("a pick far from every collar, with no terrain: E and N are filled, Elev waits, and the reason is said once", async () => {
  const r = await pane({ props: { pickedPoint: { x: 1600, y: 2900, z: 512, on: null } } }); await until(() => r.value("E") !== "", "the pick");
  assert.deepEqual([r.at(), r.value("E"), r.value("N"), r.value("Collar Elev")].map(String), ["new", "1600", "2900", ""]);
  assert.equal(text(r.v.root).split("No Elev offered").length - 1, 1);
});

test("a box shows its name above and its unit inside", () => {
  const cases = { "Length m": ["Length", "m"], "Az°": ["Az", "°"], "Az° grid": ["Az grid", "°"], "Max bend °/30 m": ["Max bend", "°/30 m"], "Cost (C$/m)": ["Cost", "C$/m"], "Bearing° (grid)": ["Bearing (grid)", "°"], "الطول م": ["الطول", "م"], "الاتجاه° (الشبكة)": ["الاتجاه (الشبكة)", "°"], "(no type)": ["(no type)", ""], E: ["E", ""] };
  for (const [k, want] of Object.entries(cases)) assert.deepEqual(B.nameAndUnit(k), want, k);
});

// ---- the parts inside: the probable grade under a hole, the deciding hole, the folder watch ----
const predicted = (h, o = {}) => ({ ...h, prediction: { v: 1, date: "2026-12-20T10:00:00.000Z", element: "Au", unit: "ppm", rules: { cutoff: 0.5, minLength: 2, maxInternalDilution: 2 }, step: 2, geometry: B.holeGeometryKey(h), stamp: "x", nData: 50, beyondM: 0, lengthM: h.length, beyond: false,
  pHit: 0.62, gt: [3.1, 14, 41], hitLength: [2, 8, 20], hitGrade: [0.6, 1.4, 3], band: { md: [1, 3, 5], p10: [0.1, 0.2, 0.1], p50: [0.4, 0.8, 0.4], p90: [1, 2, 1] }, ...o } });

test("a hole's probable grade: the chance, a typical hit, low / middle / high and the cut-off, on its closed row and in its card with the graph; moved since and drilled are said", async () => {
  const moved = predicted(twin, { pHit: 0.21, geometry: "another place" }), beyond = predicted({ ...near, name: "PH-3", x: 1500 }, { beyond: true });
  const drilled = { ...predicted({ ...near, name: "PH-4", x: 1125 }), asDrilledHoleId: "DH-003", actual: { pred: "2026-12-20T10:00:00.000Z|x|Au|2", element: "Au", hole: "DH-003", gt: 1.2, where: "below", values: [[3, 0.6]] } };
  const r = await pane({ holes: [predicted(near), moved, beyond, drilled] });
  assert.match(text(r.row("PH-1")), /Chance of an intercept62 %8 m at 1\.4 g\/t3\.1 \/ 14 \/ 41Au ≥ 0\.5 g\/t$/);
  assert.match(text(r.row("PH-2")), /21 %.*Moved since: predict again\.$/);
  assert.match(text(r.row("PH-3")), /Beyond the drilling: no prediction\.$/);
  assert.match(text(r.row("PH-4")), /Drilled: kept as made \(2026-12-20\)\.Drilled: 1\.2 grade × metres, below the range: the model was optimistic here\.$/);
  const plots = () => r.all("svg", (p) => p["data-probable-plot"] === "").length;
  assert.equal(plots(), 0); await r.open("PH-1"); await until(() => plots() === 1, "the graph");
  assert.match(text(r.row("PH-1")), /Au \(g\/t\); depth down the hole \(m\)/, "in the unit of the lines above it");
});

test("the deciding hole: five holes in order, what each interpretation says of them, and Send puts one in the list with its reason", async () => {
  const block = (at) => B.packBlock({ block: { extent: [980, 1270, 1980, 2170, 200, 510], resolution: [10, 10, 10], labels: ["SED", "VOL"], ids: Uint8Array.from({ length: 1000 }, (_, q) => (q % 10 >= at(Math.floor(q / 100)) ? 1 : 2)) }, origin: { x: 0, y: 0, z: 0 } });
  const r = await pane();
  assert.equal(r.button("Find"), undefined, "nothing to compare, no fold");
  r.v.s.setInterpretations({ list: [{ id: "a", name: "One", block: block(() => 6) }, { id: "b", name: "Two", block: block((i) => (i > 4 ? 8 : 3)) }] });
  await until(() => r.button("Find"), "the fold");
  assert.equal(r.all("select", (p) => p["aria-label"] === "Deciding hole").length, 1);
  await r.press(r.button("Find")); const rows = () => r.all("li", (p) => p["data-deciding-row"] === ""); await until(() => rows().length === 5, "the holes");
  assert.match(text(rows()[0]), /^1\. DH-\d+\d+ % decides\d+° \/ -\d+° \/ 200 mDecides by \d+ mOne: SED 0-\d+, VOL .*Two: SED 0-\d+/);
  await r.press(rows()[0].findAll((n) => n.type === "button")[0]);
  await until(() => r.list().length === 1, "the hole");
  assert.match(r.list()[0].notes, /^Deciding hole \(One vs Two\): decides by \d+ m\./);
});

test("the folder watch: choose, what is watched and Stop, and a problem in red", async () => {
  const had = globalThis.window.desktop, page = globalThis.document, disk = Object.getOwnPropertyDescriptor(globalThis, "localStorage"), kept = {}; let state;
  Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, x) => { kept[k] = String(x); }, removeItem: (k) => { delete kept[k]; } } });
  globalThis.document = { ...page, documentElement: { dir: "ltr" } };
  globalThis.window.desktop = { ...had, watchChoose: async () => ({ ok: true, name: "gyro", dir: "D:/gyro" }), watchStop: async () => ({}), onWatchFile: () => () => {}, onWatchState: (f) => { state = f; return () => {}; } };
  try {
    const v = await mount(B); v.put(() => React.createElement(B.Watch)); await wait();
    const b = (name) => v.root.findAll((n) => n.type === "button" && text(n) === name)[0], fold = () => v.root.findAll((n) => n.type === "details")[0].props.open;
    assert.equal(fold(), undefined); b("Watch folder…").props.onClick(); await until(() => b("Stop"), "Stop");
    assert.equal(fold(), true); assert.match(text(v.root), /Watching gyro/);
    state({ running: true, name: "gyro", problem: "locked", file: "a.csv" }); await wait();
    assert.equal(text(v.root.findAll((n) => n.props.className === "tl-fails")[0]), "Locked: a.csv");
    b("Stop").props.onClick(); await until(() => b("Resume gyro"), "Resume");
  } finally { globalThis.window.desktop = had; if (page) globalThis.document = page; else delete globalThis.document; if (disk) Object.defineProperty(globalThis, "localStorage", disk); else delete globalThis.localStorage; }
});

test("As-drilled lists a surveyed hole whose collar has no azimuth and dip, and not one whose stations have no dip (#5957)", async () => {
  const bare = ["S-1", "S-2", "S-3"].map((hole_id, i) => ({ hole_id, x: 1000 + 60 * i, y: 2000, z: 500, length: 200 }));
  const survey = [{ hole_id: "S-1", depth: 0, azimuth: 90, dip: 60 }, { hole_id: "S-1", depth: 200, azimuth: 92, dip: 58 }, { hole_id: "S-2", depth: 100, azimuth: 90, dip: "" }];
  const v = await mount(B); const id = v.s.addPlannedHole(near); await until(() => v.s.plannedHoles.some((x) => x.id === id), "the hole");
  v.put((s) => React.createElement(B.PlannedHoleChecks, { plannedHoles: s.plannedHoles, collars: bare, survey, voxelModels: [], surfaces: [], desurveyMethod: "minimumCurvature", onUpdate: s.updatePlannedHole, onRemove() {} })); await wait();
  const press = async (f) => { await v.root.findAll((n) => n.type === "button" && f(n.props))[0].props.onClick(); await wait(150); };
  await press((p) => p.className === "sp-row-name"); await press((p) => p["data-square"] === "actual");
  assert.deepEqual(v.root.findAll((n) => n.type === "option").map((n) => n.props.value).filter(Boolean), ["S-1"]);
  assert.match(text(v.root), /2 collar\(s\) with no survey or direction are not listed\./);
});

test("a daughter that leaves its parent is not marked, and its card says down to where they are close; one that stays beside it is marked, both are (#5957)", async () => {
  const away = { name: "PH-1A", parent: "PH-1", kickoffMd: 60, x: 1055, y: 2025, z: 448.04, azimuth: 90, dip: -60, length: 180, sections: [{ len: 180, dls: 3, tf: 90 }] }, far = { ...near, y: 2425 };
  const r = await pane({ holes: [far, { ...away, y: 2425 }] });
  assert.doesNotMatch(text(r.row("PH-1")) + text(r.row("PH-1A")), /Too close/);
  await r.open("PH-1A"); assert.match(text(r.row("PH-1A")), /PH-1: within the 12\.5 m minimum down to 1\d\d m down this hole; \d+\.\d m apart at the toe\./);
  const s = await pane({ holes: [far, { ...away, y: 2425, sections: undefined }] });
  assert.match(text(s.row("PH-1")), /Too close/); assert.match(text(s.row("PH-1A")), /Too close/);
  await s.open("PH-1A"); const said = text(s.row("PH-1A")); assert.match(said, /Nearest planned hole: PH-1 — 0\.0 m \(within the 12\.5 m minimum\)/); assert.doesNotMatch(said, /apart at the toe|apart there/, "said once");
});

// TASKS.csv #5965 (Codex's second review, finding 8) — a place handed over from the Evidence overlay: what to do next is said while it is still to be done, and no longer
test("a target with no elevation: 0 counts as entered, the instruction goes once it is followed and comes back when it is undone; the collar is asked for by a link that leads to its box, and goes when a collar is chosen", async () => {
  const at = { x: 1100, y: 2050, z: null }, r = await pane({ holes: [near], props: { presetTarget: at } }); await until(() => r.box("Target E"), "the target");
  const arrived = () => r.all("div", (p) => p["data-hand-note"] === "").map(text).join(), asks = () => r.all("button", (p) => p["data-need-collar"] === "")[0];
  assert.match(arrived(), /Target: E 1,100, N 2,050\. Type its Elev\./); assert.equal(asks(), undefined, "one thing at a time: the target first");
  for (const z of [0, 15]) { await r.type("Target Elev", z); assert.equal(arrived(), "", `${z} is an elevation`); assert.equal(r.square("aim").props.disabled, true); assert.match(text(asks()), /Needs the collar's E, N and Elev\./); }
  await r.type("Target Elev", ""); assert.match(arrived(), /Type its Elev/); assert.equal(asks(), undefined); await r.type("Target Elev", 0);
  await r.press(asks()); 
  const pick = r.all("select", (p) => p["aria-label"] === "Planned hole collar")[0]; pick.props.onChange({ target: { value: "DH-001" } }); await wait(150);
  assert.equal(asks(), undefined); assert.equal(r.square("aim").props.disabled, false); assert.deepEqual([r.box("Elev"), Number(r.value("Collar Elev"))], [undefined, 500], "the two elevations have their own names");
  await r.press(r.square("aim")); assert.equal(Number(r.value("Dip°")), Math.round(-Math.atan2(500, Math.hypot(100, 50)) * 1800 / Math.PI) / 10, "aimed at 0 m");
  assert.equal(arrived(), "");
});

test("the target that arrived is no longer named once it is changed, or its hole is added", async () => {
  const r = await pane({ props: { presetTarget: { x: 1100, y: 2050, z: 400 } } }); await until(() => r.box("Target E"), "the target");
  const arrived = () => r.all("div", (p) => p["data-hand-note"] === "").length;
  assert.equal(arrived(), 1); await r.type("Target E", 1120); assert.equal(arrived(), 0); await r.type("Target E", 1100); assert.equal(arrived(), 1);
  await r.press(r.square("vertical")); await r.press(r.button("Add hole")); await r.press(r.button("New hole")); assert.equal(arrived(), 0);
});

test("a warning about the last try goes when what it is about is changed; the shallow-angle warning stays while the dip is shallow", async () => {
  const r = await pane({ props: { presetTarget: { x: 1100, y: 2050, z: 650 } } }); await until(() => r.box("Target E"), "the target");
  await r.press(r.square("move")); assert.match(text(r.v.root), /No collar: /);
  await r.type("Target Elev", 400); assert.doesNotMatch(text(r.v.root), /No collar: /);
  await r.type("Dip°", -10); assert.match(text(r.v.root), /Dip -10° is shallow/); await r.type("Target Elev", 390); assert.match(text(r.v.root), /Dip -10° is shallow/);
});

test("the notes that send you to 3D Modelling lead there", async () => {
  const heard = [], sent = window.dispatchEvent; window.dispatchEvent = (e) => { if (e.type === "geostrix-module-action") heard.push([e.detail.action, e.detail.payload.pane]); return sent?.call(window, e); };
  const model = { id: "m", name: "M", cells: [{ x: 0, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 1 }, { x: 1, y: 0, z: 0, dx: 1, dy: 1, dz: 1, value: 2 }], min: 1, max: 2, threshold: 1, rangeMax: 2 };
  const r = await pane({ holes: [near], checks: { voxelModels: [model] } }), link = (re) => r.all("button", (p, n) => re.test(text(n)))[0];
  await r.press(link(/^Show a modelled surface/)); assert.equal(r.v.s.requestedModule, "modelling"); assert.deepEqual(heard, []);
  await r.press(link(/^Narrow a block model's/)); assert.deepEqual(heard, [["open-pane", "blocks"]]);
  window.dispatchEvent = sent;
});
