// TASKS.csv #4332 — a surface sample table's batch and mesh columns stay on the samples as attrs, so Level surveys can tell
// Edinburgh Park's two stream-sediment batches apart (the Level surveys walk-through in the manual depends on it). Synthetic rows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { waSurface } from "../src/lib/sampleWa.js";

test("waSurface keeps batch and mesh as attrs, and leaves them off when blank", () => {
  const csv = "sample_id,x,y,medium,mesh,batch,Au (ppm)\nA1,100,200,STREAM,- 80#,table 16,0.01\nA2,110,210,STREAM,,,0.02\n";
  const { samples } = waSurface(csv, "stream sediment");
  assert.equal(samples.length, 2);
  assert.deepEqual(samples[0].attrs, { mesh: "- 80#", batch: "table 16" });
  assert.equal(samples[1].attrs, undefined);
});
