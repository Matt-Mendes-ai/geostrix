// TASKS.csv #5080 (Codex audit 37, GS-426) — three sampled holes fanned from one pad and two collars far off with no samples: five collars read as three
// drill sites, so the block model's spacing check passed and its blocks were sized from holes that give the estimate nothing. The sites and the spacing
// now come from the holes with eligible samples only. Synthetic collars.
import test from "node:test";
import assert from "node:assert/strict";
import { autoBlockModel } from "../src/lib/auto/autoBlockModel.js";

const pad = ["DH-23-001", "DH-23-002", "DH-23-003"];
const samplesOf = (ids, at) => ids.flatMap((hole_id) => Array.from({ length: 10 }, (_, i) => ({ hole_id, from: 2 * i, to: 2 * i + 2, value: 1 + i, x: at[hole_id].x, y: at[hole_id].y, z: 490 - 2 * i })));

test("empty collars are no drill sites; sampled holes at three places still are", () => {
  const at = Object.fromEntries(pad.map((h) => [h, { x: 0, y: 0 }]));
  const collars = [...pad.map((hole_id) => ({ hole_id, x: 0, y: 0, z: 500 })), { hole_id: "DH-23-004", x: 400, y: 0, z: 500 }, { hole_id: "DH-23-005", x: 0, y: 400, z: 500 }];
  const r = autoBlockModel({ collars, samples: samplesOf(pad, at) });
  assert.equal(r.ok, false);
  assert.match(r.verdict.join(" "), /Too few drill sites \(1\)/);
  const at3 = { "DH-23-001": { x: 0, y: 0 }, "DH-23-002": { x: 100, y: 0 }, "DH-23-003": { x: 0, y: 100 } };
  const spread = pad.map((hole_id) => ({ hole_id, ...at3[hole_id], z: 500 }));
  const ok = autoBlockModel({ collars: [...spread, { hole_id: "DH-23-009", x: 5000, y: 5000, z: 500 }], samples: samplesOf(pad, at3) });
  assert.equal(ok.ok, true, JSON.stringify(ok.verdict));
  assert.deepEqual(ok.values.blockSize, autoBlockModel({ collars: spread, samples: samplesOf(pad, at3) }).values.blockSize); // the far empty collar changes nothing
});
