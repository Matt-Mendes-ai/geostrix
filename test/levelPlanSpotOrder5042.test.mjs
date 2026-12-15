// TASKS.csv #5042 (Codex audit 35, GS-388) — which readings share a marker does not depend on their order or grade: the group's reference
// moved to each new highest, so three samples made one marker forwards and two backwards
import test from "node:test";
import assert from "node:assert/strict";
import { highestOnSpot } from "../src/modules/viewer/levelPlanBuild.js";

const pt = (x, value, md) => ({ hole_id: "V1", md, x, y: 0, label: `Au: ${value}`, assay: { sym: "Au", value } });
const perms = (a) => (a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p])));

test("every order gives the same markers", () => {
  for (const values of [[1, 2, 3], [3, 2, 1], [2, 3, 1]]) {
    const pts = values.map((v, i) => pt(i * 0.4, v, 100 + i));
    const shown = perms(pts).map((p) => highestOnSpot(p).map((q) => `${q.x}:${q.label}`).sort().join(" | "));
    assert.equal(new Set(shown).size, 1, shown.join("\n"));
    assert.equal(highestOnSpot(pts).length, 2, "0 and 0.4 m share a marker; 0.8 m is over 0.5 m from the first");
  }
});
