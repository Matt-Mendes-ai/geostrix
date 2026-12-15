// TASKS.csv #5081 (Codex audit 37, GS-427) — past 20,000 contacts the list was thinned to every k-th one BEFORE the model box was read, so a contact
// skipped by the thinning (here the deepest, at 100 m elevation, second in a 40,000-row list) fell outside the box and the surface there was cut off.
// The box and the hole count now read every contact; the thinned set is only for the cell sizing. Synthetic contacts.
import test from "node:test";
import assert from "node:assert/strict";
import { autoSurface } from "../src/lib/auto/autoSurface.js";

const HOLES = ["DH-23-001", "DH-23-002", "DH-23-003"];
const collars = HOLES.map((hole_id, i) => ({ hole_id, x: i * 100, y: (i % 2) * 100, z: 500 }));
const contacts = Array.from({ length: 40000 }, (_, i) => ({ hole_id: HOLES[i % 3], x: (i % 3) * 100, y: ((i % 3) % 2) * 100, z: 400 + (i % 100) }));
contacts[1] = { ...contacts[1], z: 100 }; // skipped by every-second-row thinning

test("an extreme contact the thinning skips is inside the model box", () => {
  const r = autoSurface({ collars, contacts, hasLogs: true });
  assert.equal(r.ok, true, JSON.stringify(r.verdict));
  assert.ok(r.values.extent[4] <= 100, `zmin ${r.values.extent[4]}`);
  assert.ok(r.values.extent[5] >= 499);
});
