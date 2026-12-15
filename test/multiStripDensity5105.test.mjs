// TASKS.csv #5105 (audit GS-451) — a hole listed for its density is drawn side by side.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { composeStripLogs } from "../src/lib/multiStripLog.js";

test("#5105 the dialog asks for the logged tracks its list offers", () => {
  const opts = { collars: [{ hole_id: "A", length: 100 }], layers: { sg: [{ hole_id: "A", from: 0, to: 10, value: 2.7 }] } };
  assert.ok(composeStripLogs(["A"], { ...opts, logTracks: true }));
  assert.match(readFileSync(new URL("../src/components/MultiStripLogModal.jsx", import.meta.url), "utf8"), /elementUnits, logTracks: true/);
});
