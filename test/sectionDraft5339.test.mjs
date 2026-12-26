// TASKS.csv #5339 — lines drawn in a Section window and not yet saved count as unsaved work, travel in the recovery copy and come back.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import { buildSync } from "esbuild";
import { reprojectProject } from "../src/lib/projectReproject.js";
import { emptyFields, payloadFromFields, fieldsFromPayload, extraDirtyValues, UNDO_KEYS, withSectionDraft } from "../src/lib/projectFields.js";

const read = (f) => fs.readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const draft = { contacts: [{ id: "c1", unit: "UnitA", points: [{ l: 0, z: 1 }, { l: 5, z: 2 }] }], drawPoints: [{ l: 1, z: 1 }], kind: "contact", unit: "UnitA" };
const project = { name: "p", epsg: 32610 };

test("a draft is a change to a saved project; the same draft again is not; removing it leaves no trace", () => {
  const withIt = withSectionDraft(project, "s1", draft);
  assert.notEqual(withIt, project);
  const clean = extraDirtyValues({ ...emptyFields(), project }), dirty = extraDirtyValues({ ...emptyFields(), project: withIt });
  assert.ok(clean.some((v, i) => v !== dirty[i]), "the unsaved-change watcher sees it");
  assert.equal(withSectionDraft(withIt, "s1", structuredClone(draft)), withIt);
  assert.equal(withSectionDraft(project, "s1", null), project);
  const gone = withSectionDraft(withIt, "s1", null);
  assert.equal("sectionDrafts" in gone, false);
  assert.ok(!UNDO_KEYS.includes("project"), "Undo does not take a draft away");
});

test("the draft comes back from the recovery copy", () => {
  const live = { ...emptyFields(), project: withSectionDraft(project, "s1", draft) };
  const back = fieldsFromPayload(JSON.parse(JSON.stringify(payloadFromFields(live))));
  assert.deepEqual(back.project.sectionDrafts, { s1: draft });
});

test("the section window reports its lines, the main window keeps them, and a reopened section gets them", () => {
  assert.match(read("src/components/SectionWindow.jsx"), /draft: unsaved \?/);
  assert.match(read("src/App.jsx"), /setSectionDraft\(id, draft\)/);
  assert.match(read("src/modules/ViewerModule.jsx"), /draft: relinkDraft\(store\.project\.sectionDrafts\?\.\[s\.id\], s\)/);
  assert.match(read("src/components/SectionTabs.jsx"), /draft: null/);
  assert.match(read("electron/main.js"), /"section-contacts", \{ id, draft: null \}/);
});

test("a draft goes to the project that owns its section: not into the one shown, and it is there when that project is shown again", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs5339-")), out = path.join(dir, "s.mjs");
  const require = createRequire(import.meta.url);
  fs.writeFileSync(out, buildSync({ entryPoints: [fileURLToPath(new URL("../src/lib/store.jsx", import.meta.url))], bundle: true, write: false, format: "esm", platform: "node", jsx: "automatic",
    external: ["react", "react-dom", "react/jsx-runtime", "lucide-react", "papaparse"], logLevel: "silent", loader: { ".json": "json" } }).outputFiles[0].text
    .replace(/from "(react|react\/jsx-runtime|react-dom|lucide-react|papaparse)"/g, (_m, n) => `from ${JSON.stringify(pathToFileURL(require.resolve(n)).href)}`));
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  const { StoreProvider, useStore } = await import(pathToFileURL(out).href);
  const React = (await import("react")).default, { create, act } = (await import("react-test-renderer")).default;
  const ref = { s: null };
  const Probe = () => { ref.s = useStore(); return null; };
  let tree;
  await act(async () => { tree = create(React.createElement(StoreProvider, null, React.createElement(Probe))); });
  const run = async (fn) => { await act(async () => { await fn(ref.s); await new Promise((r) => setTimeout(r, 40)); }); };
  try {
    await run((s) => s.upsertSection({ id: "secA", name: "A", ax: 0, ay: 0, bx: 10, by: 0, contacts: [] }));
    const tabA = ref.s.activeTabId;
    await run((s) => s.newWorkspaceTab());
    const tabB = ref.s.activeTabId;
    assert.notEqual(tabB, tabA);
    await run((s) => s.setSectionDraft("secA", draft));
    assert.equal(ref.s.project.sectionDrafts, undefined, "nothing written into the shown project");
    assert.equal(ref.s.activeTabDirty, false, "and it is not marked unsaved");
    assert.equal(ref.s.workspaceTabs.find((t) => t.id === tabA).dirty, true, "the owner is");
    await run((s) => s.switchToTab(tabA));
    assert.deepEqual(ref.s.project.sectionDrafts, { secA: draft });
    // given up while the other project shows: removed from the owner
    await run((s) => s.switchToTab(tabB));
    await run((s) => s.setSectionDraft("secA", null));
    await run((s) => s.switchToTab(tabA));
    assert.equal(ref.s.project.sectionDrafts, undefined);
    // a section no open project has yet is held until one shows it
    await run((s) => s.setSectionDraft("secLater", draft));
    assert.equal(ref.s.project.sectionDrafts, undefined);
    await run((s) => s.upsertSection({ id: "secLater", name: "L", ax: 0, ay: 0, bx: 10, by: 0, contacts: [] }));
    assert.deepEqual(ref.s.project.sectionDrafts, { secLater: draft });
  } finally { await act(async () => tree.unmount()); fs.rmSync(dir, { recursive: true, force: true }); }
});

test("reprojecting or moving the project moves the unsaved lines with their section", () => {
  const pts = [{ l: 0, z: 5, x: 100, y: 200 }, { l: 10, z: 6, x: 110, y: 200 }];
  const live = { project: { epsg: 32610, sectionDrafts: { s1: { contacts: [{ id: "c", points: pts }], drawPoints: [pts[1]], kind: "fault", unit: "F" } } }, collars: [], layers: {},
    sections: [{ id: "s1", name: "A", ax: 100, ay: 200, bx: 120, by: 200, contacts: [] }] };
  const { fields } = reprojectProject(live, 32610, 32610, { transform: (x, y) => [x + 1000, y + 500] });
  const d = fields.project.sectionDrafts.s1;
  for (const [p, was] of [[d.contacts[0].points[0], pts[0]], [d.contacts[0].points[1], pts[1]], [d.drawPoints[0], pts[1]]]) {
    assert.equal(p.x, was.x + 1000);
    assert.equal(p.y, was.y + 500);
    assert.equal(p.z, was.z);
    assert.ok(Math.abs(p.l - was.l) < 1e-6);
  }
  assert.equal(d.kind, "fault");
});

test("a section a step made, with only unsaved lines on it, is not moved by the next step", () => {
  assert.match(read("src/modules/ViewerModule.jsx"), /s\.stepped && !\(s\.contacts \|\| \[\]\)\.length && !store\.project\.sectionDrafts\?\.\[s\.id\]/);
});
