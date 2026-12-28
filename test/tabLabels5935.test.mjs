// TASKS.csv #5935 (Codex's usability review of v0.2.47) — several projects not yet named all read "Untitled project": in the tab, in the close and quit questions and
// in the recovery banner. They take a label from their first file and hole count, or a tab number; the project's own name stays what it was.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mount, fake, reset, activeTab } from "./helpers/saveHarness.mjs";
import { tabLabel, tabLabels, openTabLabels, unnamed, freeTabNo } from "../src/lib/tabLabel.js";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const holes = (n, tag = "H") => Array.from({ length: n }, (_, i) => ({ hole_id: `${tag}${i}`, x: 500000 + i, y: 6200000, z: 100 }));

test("the label: the first file and the hole count, else the tab's number; a named project keeps its name", () => {
  const un = (o) => tabLabel({ name: "Untitled project", ...o });
  assert.equal(un({}), "Untitled project"); assert.equal(un({ no: 1 }), "Untitled project"); assert.equal(un({ no: 3 }), "Untitled project 3");
  assert.equal(un({ no: 3, collars: holes(66) }), "Untitled project 3 · 66 holes");
  assert.equal(un({ no: 3, collars: holes(1), project: { firstFile: "north_collars.csv" } }), "north_collars.csv · 1 hole");
  assert.equal(tabLabel({ name: "Recovered: Recovered: Untitled project", project: { firstFile: "a.csv" } }), "Recovered: a.csv");
  assert.equal(tabLabel({ name: "Kombi", no: 4, collars: holes(9), project: { firstFile: "a.csv" } }), "Kombi");
  assert.equal(tabLabel({ name: "Untitled project two", no: 2 }), "Untitled project two"); assert.equal(un({ collars: "damaged" }), "Untitled project");
  assert.equal(unnamed("Untitled project"), true); assert.equal(unnamed("Recovered: Untitled project"), true); assert.equal(unnamed("Recovered: Kombi"), false);
});
test("two projects from the same file are still told apart, two of the same name are not touched", () => {
  const same = (no) => ({ name: "Untitled project", no, collars: holes(5), project: { firstFile: "c.csv" } });
  assert.deepEqual(tabLabels([same(1), same(2), { name: "K", no: 3 }, { name: "K", no: 4 }]), ["c.csv · 5 holes", "c.csv · 5 holes (2)", "K", "K"]);
  assert.equal(freeTabNo([{ no: 1 }, { no: 3 }]), 2); assert.equal(freeTabNo([]), 1);
});

const labels = (m) => openTabLabels(m.s.workspaceTabs, m.s.activeTabId, m.s.project, m.s.collars);
async function threeProjects(m) {
  await m.run(() => { m.s.setCollars(holes(66, "N")); m.s.noteFirstFile("north_collars.csv", true); });
  await m.run(() => m.s.newWorkspaceTab()); await m.run(() => { m.s.setCollars(holes(12, "S")); m.s.noteFirstFile("south_collars.csv", true); m.s.noteFirstFile("south_survey.csv", false); });
  await m.run(() => m.s.newWorkspaceTab()); await m.run(() => m.s.setCollars(holes(4, "D")));
}
const WANT = ["north_collars.csv · 66 holes", "south_collars.csv · 12 holes", "Untitled project 3 · 4 holes"];

test("three unnamed tabs, then the recovery copy they leave: the banner and the tabs that come back say the same; no name is written", { timeout: 60000 }, async () => {
  reset(); let copy, m = await mount();
  try {
    await threeProjects(m); assert.deepEqual(labels(m), WANT);
    assert.deepEqual(m.s.workspaceTabs.map((t) => t.name), Array(3).fill("Untitled project")); assert.equal(m.s.project.name, "Untitled project");
    await m.tick(300); await m.tick(300); copy = fake.autosave;
    m.s.closeWorkspaceTab(m.s.workspaceTabs[1].id); await m.run(() => {}, 200); assert.deepEqual(fake.log, [`"${WANT[1]}" has unsaved changes.`]); assert.deepEqual(labels(m), [WANT[0], WANT[2]], "the numbers stay");
    await m.run(() => m.s.newWorkspaceTab()); assert.equal(labels(m)[2], "Untitled project 2");
  } finally { await m.unmount(); }
  assert.ok(copy, "a copy was written");
  const back = async (work, want) => { reset(); fake.autosave = copy; m = await mount(); try {
    let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300);
    assert.deepEqual([r.projectName, ...r.otherTabs].sort(), [...WANT].sort());
    if (work) await m.run(() => m.s.setCollars(holes(2, "W")));
    await m.run(() => m.s.restoreAutosave(r.data), 300); assert.deepEqual(labels(m).sort(), [...want].sort());
  } finally { await m.unmount(); } };
  await back(false, WANT);
  await back(true, ["Untitled project · 2 holes", WANT[0], WANT[1], `Recovered: ${WANT[2]}`]);
});
test("a copy written before the numbers: the banner counts them", { timeout: 30000 }, async () => {
  const p = (n) => ({ project: { name: "Untitled project" }, collars: holes(n) });
  reset(); fake.autosave = JSON.stringify({ ...p(7), activeDirty: true, backgroundTabs: [3, 9].map((n) => ({ name: "Untitled project", payload: p(n) })), autosavedAt: 1 });
  const m = await mount(); try { let r; await m.run(async () => { r = await m.s.checkAutosave(); }, 300);
    assert.deepEqual([r.projectName, ...r.otherTabs], ["Untitled project · 7 holes", "Untitled project 2 · 3 holes", "Untitled project 3 · 9 holes"]);
  } finally { await m.unmount(); } });

test("the tab, the close question and the quit question read the one label; the import says its file", () => {
  const app = read("src/App.jsx"), s = read("src/lib/store.jsx"), im = read("src/modules/viewer/importPipelineImpl.js");
  assert.match(app, /const tabNames = openTabLabels\(workspaceTabs, activeTabId, project, store\.collars\);/);
  assert.match(app, /const dirtyNames = workspaceTabs\.some\(\(t\) => t\.id !== activeTabId && t\.dirty\) \? tabNames\.filter\(/);
  assert.match(app, /const label = names\[i\];/); assert.match(app, /names=\{tabNames\}/);
  assert.match(s, /askChoice\(tr\("\\"\{name\}\\" has unsaved changes\.", \{ name: openTabLabels\(workspaceTabs, activeTabId, project, liveRef\.current\.collars\)\[workspaceTabs\.indexOf\(tab\)\]/);
  assert.equal(im.match(/noteFirstFile\?\.\(/g)?.length, 3, "a table, a map layer, a raster");
  for (const f of ["src/lib/projectTitle.js", "src/lib/freeProjectName.js", "src/modules/LayoutModule.jsx"]) assert.doesNotMatch(read(f), /tabLabel|firstFile/, f);
});
