// TASKS.csv #5327 — a field this build does not know, in a file of the current format (written by another tool, or a build that added one without raising the version), was dropped on the next save
// with no word. It is now kept with the project and written back where it was.
import test from "node:test";
import assert from "node:assert/strict";
import { emptyFields, payloadFromFields, fieldsFromPayload, projectJson, projectPartsSliced, joinParts } from "../src/lib/projectFields.js";

const file = (more) => ({ ...JSON.parse(JSON.stringify(payloadFromFields(emptyFields()))), ...more });
const EXTRA = { fieldNotes: [{ hole: "H1", text: "x" }], zeta: 0 };

test("an unknown field of a current file is written back, at the top level", async () => {
  const fields = fieldsFromPayload(file(EXTRA), "p");
  for (const out of [payloadFromFields(fields), JSON.parse(projectJson(fields)), JSON.parse(joinParts(await projectPartsSliced(fields)))]) {
    assert.deepEqual([out.fieldNotes, out.zeta], [EXTRA.fieldNotes, 0]);
    assert.ok(!("keptFields" in out.project), "not inside project as well");
  }
  assert.equal(projectJson(fields), JSON.stringify(payloadFromFields(fields)), "the autosave's text is the save's");
  // and survives a rename, another open and a second save
  const again = fieldsFromPayload(JSON.parse(projectJson({ ...fields, project: { ...fields.project, name: "q" } })), "q");
  assert.deepEqual(payloadFromFields(again).fieldNotes, EXTRA.fieldNotes);
});

test("nothing is kept from the autosave's own entries, an older file, or a file without unknown fields", () => {
  const own = { backgroundTabs: [], autosavedAt: 1, activeFilePath: null, newerFormat: 0 };
  assert.equal(fieldsFromPayload(file(own), "p").project.keptFields, undefined);
  assert.equal(fieldsFromPayload({ ...file(EXTRA), version: 12, dbConnections: [] }, "p").project.keptFields, undefined);
  assert.equal(fieldsFromPayload(file({}), "p").project.keptFields, undefined);
});
