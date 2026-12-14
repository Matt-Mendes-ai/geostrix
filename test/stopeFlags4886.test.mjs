// TASKS.csv #4886 (Codex audit 26, GS-238) — the stope worker dropped the ore's support flags: the pane showed 0 % for all three
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { stopeOutlines } from "../src/lib/stopeOutlines.js";
import { block, opts, near, viaWorker } from "./helpers/stopeRef.mjs";

const flagged = { cells: [block({ nHoles: 1, support: "extrapolated", beyond: "above" })] };

test("#4886 the worker attributes the same tonnes to one hole / extrapolated / beyond as a direct run", async () => {
  const direct = stopeOutlines(flagged, opts).totals, worker = (await viaWorker(flagged)).totals;
  for (const k of ["thinT", "extrapT", "beyondT"]) { assert.ok(near(direct[k], 2), `direct ${k} ${direct[k]}`); assert.ok(near(worker[k], 2), `worker ${k} ${worker[k]}`); }
});

test("#4886 each flag alone crosses the boundary, a 95 % one-hole share and 'below' too", async () => {
  for (const [extra, key] of [[{ nHoles: 1 }, "thinT"], [{ nHoles: 3, holeShare: 0.97 }, "thinT"], [{ support: "unsupported" }, "extrapT"], [{ beyond: "below" }, "beyondT"]]) {
    const r = await viaWorker({ cells: [block(extra)] });
    assert.ok(near(r.totals[key], 2), `${JSON.stringify(extra)}: ${key} ${r.totals[key]}`);
  }
});

test("#4886 no evidence in the model is told apart from a measured zero", async () => {
  assert.equal((await viaWorker({ cells: [block()] })).evidence, false);
  const measured = await viaWorker({ cells: [block({ nHoles: 5, support: "interpolated" })] });
  assert.equal(measured.evidence, true);
  assert.equal(measured.totals.thinT, 0);
  assert.match(fs.readFileSync(new URL("../src/components/StopesPane.jsx", import.meta.url), "utf8"), /r\.evidence/);
});
