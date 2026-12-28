// TASKS.csv #5946 — Targeting's Planned holes in the new style: a page with the holes, each with its own checks inside, and a page for a new one. What is solved, counted, stored and
// exported is what it was in the step pane. SYNTHETIC holes.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { asked, buildStore, mount, until, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore(`export { PlannedHoleAddForm, PlannedHoleChecks } from "./src/components/PlannedHoleParts.jsx"; export { nameAndUnit } from "./src/components/plannedHoleFields.jsx"; export { requestStep } from "./src/lib/stepRequest.js";`);
// 24 drilled holes on a 50 m grid at 500 m, all to the east at 60° down: the median start, and a minimum of a quarter of 50 m
const collars = Array.from({ length: 24 }, (_, i) => ({ hole_id: `DH-${String(i + 1).padStart(3, "0")}`, x: 1000 + (i % 6) * 50, y: 2000 + Math.floor(i / 6) * 50, z: 500, azimuth: 90, dip: 60, length: 200 }));
const text = (n) => (typeof n === "string" ? n : n.children.map(text).join(""));

async function pane({ holes = [], props = {}, checks = {} } = {}) {
  const v = await mount(B), out = [];
  for (const h of holes) { const id = v.s.addPlannedHole({ ...h, parentId: h.parent ? v.s.plannedHoles.find((x) => x.name === h.parent).id : undefined }); await until(() => v.s.plannedHoles.some((x) => x.id === id), "the hole"); }
  v.put((s) => React.createElement(B.PlannedHoleAddForm, { onAdd: s.addPlannedHole, onStartPick: () => out.push("pick"), collars, survey: [], epsg: 26909, ...props,
    resultBody: s.plannedHoles.length > 0 && React.createElement(B.PlannedHoleChecks, { plannedHoles: s.plannedHoles, collars, survey: [], voxelModels: [], surfaces: [], desurveyMethod: "minimum", onExport: (k) => out.push(k), onUpdate: s.updatePlannedHole, onRemove: s.removePlannedHole, ...checks }) }));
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
  const r = await pane();
  assert.equal(r.at(), "new"); assert.equal(r.button("Holes").props.disabled, true); assert.equal(r.button("Add hole").props.disabled, true);
  assert.deepEqual([r.value("Az°"), r.value("Dip°"), r.value("Length m")].map(Number), [90, -60, 200]);
  await r.type("E", 1100); await r.type("N", 2300); await r.type("Elev", 512);
  await r.press(r.button("Add hole"));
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
  assert.deepEqual([num("E"), num("N"), num("Elev"), num("Az°"), num("Dip°"), num("Length m")], [1100, 2050, 500, 0, -90, 130]);
  await r.type("E", 1000); assert.equal(r.value("Elev"), "", "an Elev read off the ground goes with its place (#4311)");
  await r.type("Elev", 500); await r.press(r.square("aim"));
  assert.deepEqual([num("Az°"), num("Dip°"), num("Length m")], [90, -45, 171.4]);
  await r.type("Dip°", -60); await r.press(r.square("move"));
  assert.equal(num("E"), 1042.3); assert.equal(num("Dip°"), -60);
  await r.press(r.button("Add hole"));
  assert.deepEqual([r.list()[0].target, r.list()[0].pastTargetM], [{ x: 1100, y: 2050, z: 400 }, 30]);
});

test("a target handed over, or a pick, opens the New hole page; what the ribbon exports is here too", async () => {
  const r = await pane({ holes: [near], checks: { surfaces: [{ id: "s", name: "S", vertices: [], faces: [] }], onExportPierces: () => r.out.push("crossings") } });
  for (const k of ["csv", "kml", "gpx", "crossings"]) await r.press(r.square(k));
  assert.deepEqual(r.out, ["csv", "kml", "gpx", "crossings"]);
  await r.press(r.button("New hole")); await r.press(r.button("Pick on view")); assert.equal(r.out.at(-1), "pick");
  await r.press(r.button("Holes 1"));
  assert.equal(r.at(), "holes");
  const p = await pane({ holes: [near], props: { presetTarget: { x: 1100, y: 2050, z: 400, at: 1 } } });
  assert.equal(p.at(), "new"); assert.equal(Number(p.value("Target E")), 1100); assert.match(text(p.all("div", (x) => x["data-hand-note"] === "")[0]), /Target: E 1,100, N 2,050, Elev 400\./);
});

test("a box shows its name above and its unit inside", () => {
  const cases = { "Length m": ["Length", "m"], "Az°": ["Az", "°"], "Az° grid": ["Az grid", "°"], "Max bend °/30 m": ["Max bend", "°/30 m"], "Cost (C$/m)": ["Cost", "C$/m"], "Bearing° (grid)": ["Bearing (grid)", "°"], "الطول م": ["الطول", "م"], "الاتجاه° (الشبكة)": ["الاتجاه (الشبكة)", "°"], "(no type)": ["(no type)", ""], E: ["E", ""] };
  for (const [k, want] of Object.entries(cases)) assert.deepEqual(B.nameAndUnit(k), want, k);
});
