// TASKS.csv #4223 (Kendal review) — Strat. stack › Add all…: 'Logged codes with at least … % of the logged metres' was a browser number box, so typing 0,5 left
// '05' (5 %) with no word, where every other box of the module reads 0,5 as 0.5 and refuses 1.234,5. It is the comma-aware NumberInput now.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseDecimal } from "../src/lib/parseDecimal.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#4223 the share box is a NumberInput; 0,5 reads 0.5", () => {
  const a = read("../src/modules/viewer/AddAllUnits.jsx");
  assert.ok(a.includes('<NumberInput suggested={m !== "share"} min={0} max={100} step={0.5} value={minPct} aria-label={tr("Share of the logged metres (%)")} onChange={(v) => { setMode("share"); setMinPct(v ?? 0); }}'));
  assert.doesNotMatch(a, /type="number"/);
  assert.equal(parseDecimal("0,5").value, 0.5);
});
