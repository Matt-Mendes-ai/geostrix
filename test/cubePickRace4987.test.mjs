// TASKS.csv #4987 (audit 32, GS-334) — the hyperspectral tab read a chosen cube's band count and wavelengths asynchronously and wrote them when
// the read finished: choosing cube A, then B before A's read ended, left B selected with A's wavelengths (both had ten bands, so the length
// check could not see it). Each read now belongs to the pick that started it: an older read, or its error, is dropped; the file and its
// wavelengths are kept together; a header file loaded for the file picked earlier is dropped too. Made-up files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { cubePicker } from "../src/lib/hyperspectral.js";

const gate = () => { let open; const p = new Promise((r) => { open = r; }); return { p, open }; };

test("a slow read of the first cube does not overwrite the second cube's wavelengths", async () => {
  const A = gate(), done = [];
  const read = async (f) => { if (f === "A") await A.p; return { bands: 10, wl: f === "A" ? [1000] : [2000] }; };
  const picker = cubePicker({ read, onDone: (f, info) => done.push([f, info.wl[0]]), onError: () => done.push(["error"]) });
  const a = picker.pick("A");
  await picker.pick("B");
  A.open(); await a;
  assert.deepEqual(done, [["B", 2000]]);
});

test("an older read's error does not clear the file picked after it", async () => {
  const A = gate(), seen = [];
  const read = async (f) => { if (f === "A") { await A.p; throw new Error("bad A"); } return { bands: 12, wl: [400] }; };
  const picker = cubePicker({ read, onDone: (f) => seen.push(`done ${f}`), onError: (e) => seen.push(e.message) });
  const a = picker.pick("A");
  await picker.pick("B");
  A.open(); await a;
  assert.deepEqual(seen, ["done B"]);
});

test("a header loaded for a file stands only while that file is the one picked", async () => {
  const picker = cubePicker({ read: async () => ({ bands: 10, wl: null }), onDone: () => {}, onError: () => {} });
  await picker.pick("A");
  const forA = picker.guard();
  assert.equal(forA(), true);
  await picker.pick("B");
  assert.equal(forA(), false);
});

test("the tab reads through the picker and guards the header file", () => {
  const s = fs.readFileSync(new URL("../src/components/HyperspectralTab.jsx", import.meta.url), "utf8");
  assert.match(s, /cubePicker\(\{/);
  assert.match(s, /const ok = picker\.guard\(\);/);
  assert.doesNotMatch(s, /const pickFile = async/); // the read is the picker's
});
