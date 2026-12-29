// TASKS.csv #5548 — a terrain with no elevations, or with a mask cut short, is named as damaged. #5547 — same size, same time, other bytes: seen.
import { mkTemp } from "./helpers/mkTemp.mjs"; // #5782
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { rmSync, writeFileSync, utimesSync } from "node:fs";
import os from "node:os";
import path from "node:path";

const { withoutBadCounts } = await import("../src/lib/storedCounts.js");
const { createSeenFiles } = createRequire(import.meta.url)("../electron/fileSafety.js");
const b64 = (n) => Buffer.alloc(n, 1).toString("base64");

test("terrain: elevations and mask are counted, old forms kept", () => {
  const t = (extra) => withoutBadCounts({ terrain: { gridW: 4, gridH: 4, ...extra } }).terrain !== null; // null and named since #6004
  const z = Array(16).fill(1);
  assert.equal(t({ elevations: z }), true);
  assert.equal(t({ elevations: Object.fromEntries(z.entries()) }), true);
  assert.equal(t({ elevationsF32: b64(64) }), true);
  assert.equal(t({ elevations: z, noDataMask: b64(2) }), true);
  assert.equal(t({ elevations: z, noDataMask: null }), true);
  assert.equal(t({}), false);
  assert.equal(t({ elevations: null }), false);
  assert.equal(t({ elevations: z.slice(1) }), false);
  assert.equal(t({ elevations: z, noDataMask: b64(1) }), false);
});

test("a file changed with its size and time kept is seen", async () => {
  const dir = mkTemp(path.join(os.tmpdir(), "gs-seen-")), file = path.join(dir, "p.geostrix");
  try {
    writeFileSync(file, "AAAA"); utimesSync(file, 100, 100);
    const seen = createSeenFiles();
    await seen.note("k", file, Buffer.from("AAAA"));
    assert.equal(await seen.changed("k", file), false);
    writeFileSync(file, "BBBB"); utimesSync(file, 100, 100);
    assert.equal(await seen.changed("k", file), true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
