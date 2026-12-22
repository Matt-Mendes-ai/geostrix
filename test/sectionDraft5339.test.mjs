// TASKS.csv #5339 — lines drawn in a Section window and not yet saved count as unsaved work, travel in the recovery copy and come back.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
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
  assert.match(read("src/modules/ViewerModule.jsx"), /draft: store\.project\.sectionDrafts\?\.\[s\.id\]|draft: project\.sectionDrafts\?\.\[s\.id\]/);
  assert.match(read("src/components/SectionTabs.jsx"), /draft: null/);
  assert.match(read("electron/main.js"), /"section-contacts", \{ id, draft: null \}/);
});
