// TASKS.csv #5160 (audit GS-495) — the inversion panel's default planned extent over a very large collar set: min / max were spread into
// Math.min / Math.max, which throws RangeError past the runtime's argument limit. One pass now (arrMin / arrMax, #4624); this pins it.
import test from "node:test";
import assert from "node:assert/strict";
import { defaultPlannedExtent } from "../src/lib/plannedGrid.js";

test("#5160 180,000 collars give the padded box, not a RangeError", () => {
  const collars = [];
  for (let i = 0; i < 180000; i++) collars.push({ hole_id: `H${i}`, x: 1000 + (i % 600) * 10, y: 5000 + Math.floor(i / 600) * 10 });
  const e = defaultPlannedExtent(collars);
  // x 1000..6990 (5990 m), y 5000..7990 (2990 m): pad = max(200, 25 % of 5990 = 1497.5)
  assert.deepEqual(e, { xmin: Math.round(1000 - 1497.5), ymin: Math.round(5000 - 1497.5), xmax: Math.round(6990 + 1497.5), ymax: Math.round(7990 + 1497.5) });
});

test("#5160 missing coordinates are skipped, and fewer than two usable collars give null", () => {
  const some = Array.from({ length: 150000 }, (_, i) => ({ x: i % 7 === 0 ? null : i, y: i % 5 === 0 ? "" : 2 * i }));
  assert.ok(defaultPlannedExtent(some));
  assert.equal(defaultPlannedExtent([{ x: 1, y: 1 }]), null);
  assert.equal(defaultPlannedExtent([{ x: 1, y: 1 }, { x: NaN, y: 2 }]), null);
  assert.equal(defaultPlannedExtent(null), null);
});
