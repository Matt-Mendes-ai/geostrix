// TASKS.csv #5348 — the "previous build" warning goes once the inputs are again the ones the surface on screen was built from
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { statusForCurrentBuild } from "../src/lib/explicitBuild.js";

test("a warning about a stale surface gives way to the last build's message; other messages stay", () => {
  const built = { ok: true, built: true, text: "Built through 4 points." }, stale = { ok: false, stale: true, text: "Pick at least 3 contacts." };
  assert.equal(statusForCurrentBuild(stale, built), built);
  assert.equal(statusForCurrentBuild(stale, undefined), null, "a surface opened from a file has no message to go back to");
  const other = { ok: true, text: "Contacts added." };
  assert.equal(statusForCurrentBuild(other, built), other);
  assert.equal(statusForCurrentBuild(null, built), null);
});

test("the panel: every warning that says the surface is the previous build is marked, and the current build clears it", () => {
  const p = fs.readFileSync(new URL("../src/components/ExplicitSurfacePanel.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const warned = p.split("\n").filter((l) => /\+ stale\b/.test(l));
  assert.ok(warned.length >= 4);
  for (const l of warned) assert.match(l, /stale: !!stale/);
  assert.match(p, /statusForCurrentBuild\(/);
});
