// TASKS.csv #4323 — the evidence overlay on a sample project stopped with '"Samples: Au (robust z)" has no values over the grid' whatever the Area:
// the soils' Au sat at a detection limit (more than half one number, so no robust z) and a card starts on the medium with the most samples,
// though the rocks and streams had Au with a spread. A card now starts on the next medium (then all of them) that has values, and an element
// with no spread anywhere says so. Synthetic samples.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { sampleValues } from "../src/lib/evidence.js";
const src = readFileSync(new URL("../src/components/EvidenceOverlayPane.jsx", import.meta.url), "utf8").replace(/\r\n/g, "\n");

// 300 soils, 70 % of them at the 0.001 ppm floor (read as 0.0005), and 60 rocks with a spread
const soils = Array.from({ length: 300 }, (_, i) => ({ sample_id: `S${i}`, x: 500000 + (i % 20) * 50, y: 6000000 + Math.floor(i / 20) * 50, medium: "SOIL", values: { Au: i % 10 < 7 ? 0.0005 : 0.002 + (i % 7) * 0.003, Cu: 10 + (i % 13) } }));
const rocks = Array.from({ length: 60 }, (_, i) => ({ sample_id: `R${i}`, x: 500100 + (i % 6) * 120, y: 6000100 + Math.floor(i / 6) * 60, medium: "ROCK", values: { Au: 0.004 * (1 + (i % 11)), Cu: 20 + (i % 17) } }));
const units = { Au: "ppm", Cu: "ppm" };

test("#4323 an element at a detection floor in the largest medium has values in another", () => {
  const all = [...soils, ...rocks], z = sampleValues(all, { kind: "element", symbol: "Au" }, units);
  const on = (m) => z.filter((v, i) => all[i].medium === m && Number.isFinite(v.value)).length;
  assert.equal(on("SOIL"), 0, "the soils' Au has no spread: no robust z");
  assert.equal(on("ROCK"), 60, "the rocks' Au has one each");
  const flatEverywhere = sampleValues(soils, { kind: "element", symbol: "Au" }, units);
  assert.ok(!flatEverywhere.some((q) => Number.isFinite(q.value)), "with soils alone: none anywhere, the case the message names");
  assert.equal(sampleValues(all, { kind: "element", symbol: "Cu" }, units).filter((q) => Number.isFinite(q.value)).length, 360);
});

test("#4323 the card falls back to the next medium, then all; an element with no spread says why", () => {
  assert.ok(src.includes("let pick = medium != null ? { field: \"medium\", value: medium, reach: reachOf(src, medium) }"));
  assert.ok(src.includes("if (medium != null && !values.some(Number.isFinite)) {"));
  assert.ok(src.includes("for (const p of [...media.slice(1).map((m) => ({ field: \"medium\", value: m, reach: reachOf(src, m) })), { reach: reachOf(src) }]) {"));
  assert.ok(src.includes("const v = computeValues(src, p); if (v?.some(Number.isFinite)) { pick = p; values = v; break; }"));
  assert.ok(src.includes('tr("Most {sym} values are one number (a detection limit): pick another element.", { sym: src.ref })'));
});
