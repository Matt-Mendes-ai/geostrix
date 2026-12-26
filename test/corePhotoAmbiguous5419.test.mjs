// TASKS.csv #5419 — a photo's hole name that fits two collars is not linked to the first one: the person picks. Synthetic names only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { holeMatch } from "../src/lib/corePhotos/names.js";
import { buildFromTemplates, rowsFromTable } from "../src/lib/corePhotos/records.js";

const HOLES = ["AB-1", "AB_1", "CD-2"];
const cls = (...rel) => ({ photos: rel.map((r) => ({ rel: r })) });

test("one collar fits: linked; two fit: not linked, both offered; an exact or case-only name still wins", () => {
  assert.deepEqual(holeMatch("cd2", HOLES), { id: "CD-2", how: "same name" });
  assert.deepEqual(holeMatch("AB1", HOLES), { id: null, suggest: null, choices: ["AB-1", "AB_1"] });
  assert.deepEqual(holeMatch("AB_1", HOLES), { id: "AB_1", how: "exact" });
  assert.deepEqual(holeMatch("ab-1", HOLES), { id: "AB-1", how: "same name" });
  assert.deepEqual(holeMatch("cd2", [...HOLES, "CD-2"]), { id: "CD-2", how: "same name" }, "a collar listed twice is one");
});

test("file-name templates and tables: the row waits for a choice, and the choice links it", () => {
  const rel = "AB1_0_5.jpg";
  const a = buildFromTemplates(cls(rel), ["{hole}_{from}_{to}"], { holeIds: HOLES }).rows[0];
  assert.equal(a.status, "unknownHole");
  assert.equal(a.hole_id, null);
  assert.deepEqual(a.choices, ["AB-1", "AB_1"]);
  const b = buildFromTemplates(cls(rel), ["{hole}_{from}_{to}"], { holeIds: HOLES, aliases: { AB1: "AB_1" } }).rows[0];
  assert.deepEqual([b.status, b.hole_id], ["ok", "AB_1"]);
  const t = rowsFromTable([{ hole: " AB1 ", from: "0", to: "5", file: rel }], cls(rel), { holeIds: HOLES }).rows[0];
  assert.deepEqual([t.status, t.choices], ["unknownHole", ["AB-1", "AB_1"]]);
});

test("the dialog offers the choices in the row and remembers the pick under the name as matched", () => {
  const s = fs.readFileSync(new URL("../src/components/CorePhotosDialog.jsx", import.meta.url), "utf8");
  assert.match(s, /r\.choices/);
  assert.match(s, /onPick\(r\.rawHole|\[raw\.trim\(\)\]: /);
});
