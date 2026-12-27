// TASKS.csv #5862 — an inversion refused for its memory: the message names what stopped it, and advises closing programs only where that helps
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { memoryRefusal, planReasons, startError } from "../src/lib/memoryRefusal.js";

const GB = 2 ** 30;
const free = { what: "run", need: 4.6e9, allowed: 3.2e9, by: "free", total: 16 * GB, free: 5.4e9, fits: { core: 7.5 } };
const fixed = { what: "matrix", need: 2.4e9, allowed: 1.5e9, by: "computer", total: 8 * GB, free: 5.4e9, fits: { step: 2, core: 9 } };

test("#5862 the free memory decides: right now, close other programs, and the size that fits", () => {
  const s = memoryRefusal(free);
  assert.match(s, /4\.6 GB .*3\.2 GB with 5\.4 GB free now\. Close other programs\./);
  assert.match(s, /Cells of 7\.5 m would fit\./);
  assert.doesNotMatch(s, /2nd current|finer than half/); // not said when it would not be enough
  assert.match(memoryRefusal({ ...free, halfSpacing: 25 }), /finer than half the electrode spacing \(25 m\)\.$/);
});

test("#5862 the computer decides: no word of closing programs", () => {
  const s = memoryRefusal(fixed);
  assert.match(s, /2\.4 GB of memory; the limit is 1\.5 GB on a computer with 8 GB\. Every 2nd current position would fit\. Cells of 9 m would fit\./);
  assert.doesNotMatch(s, /free now|Close other/);
  assert.match(memoryRefusal({ ...fixed, fits: {} }), /fewer lines or a shallower depth/);
  assert.match(memoryRefusal(fixed, { stationsRun: true }), /larger core cell or thin the stations/);
});

test("#5862 a need just over the limit never reads as the same number", () => {
  assert.match(memoryRefusal({ ...free, need: 3.24e9 }), /3\.24 GB .*3\.20 GB/);
});

test("#5862 refused at the start after a good estimate: said to have fallen only when the free memory did", () => {
  const plan = { ok: true, memory: { free: 9e9 } };
  assert.match(startError({ error: "x", data: { limit: free } }, plan), /^Free memory fell from 9\.0 to 5\.4 GB since the estimate\./);
  assert.doesNotMatch(startError({ error: "x", data: { limit: free } }, { ok: true, memory: { free: 5.5e9 } }), /fell/);
  assert.doesNotMatch(startError({ error: "x", data: { limit: fixed } }, plan), /fell/);
  assert.equal(startError({ error: "An inversion is already running." }, plan), "An inversion is already running."); // any other refusal as it is
});

test("#5862 a plan's other reasons stay, and an engine without the limit (an older one) is read as before", () => {
  assert.match(planReasons({ reasons: ["Too few stations.", "engine English"], limit: free }), /^Too few stations\. This needs/);
  assert.equal(planReasons({ reasons: ["a", "b"] }), "a b");
});

test("#5862 the estimate and the start ask the same limits", () => {
  const py = readFileSync(new URL("../python-sidecar/app/main.py", import.meta.url), "utf8");
  assert.equal((py.match(/plan\(\w+, lim\["matrix"\], lim\["run"\], lim\)/g) || []).length, 2); // 3D DC/IP
  assert.equal((py.match(/plan\(\w+, lim\["matrix"\], lim\)/g) || []).length, 2); // magnetic and gravity
  assert.doesNotMatch(py, /sensitivity_cap_bytes|available_ram_bytes/);
});
