// TASKS.csv #5464 — a hole wholly inside a closed surface is not "no hole intersects this surface at all".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sweepNote } from "../src/lib/meshQuery.js";

test("which line the sweep shows", () => {
  assert.equal(sweepNote({ holes: 1, piercing: 0, inside: 10 }), "inside");
  assert.equal(sweepNote({ holes: 3, piercing: 0, inside: 0 }), "miss", "holes that miss, and an open surface (no inside)");
  assert.equal(sweepNote({ holes: 2, piercing: 1, inside: 5 }), null);
  assert.equal(sweepNote({ holes: 0, piercing: 0, inside: 0 }), null);
});

test("the dialog words each case", () => {
  const s = readFileSync(new URL("../src/components/SurfaceQueryModal.jsx", import.meta.url), "utf8");
  assert.match(s, /sweepNote\(totals\) === "miss" &&[^\n]*no hole intersects this surface at all/);
  assert.match(s, /sweepNote\(totals\) === "inside" &&[^\n]*lie inside\./);
});
