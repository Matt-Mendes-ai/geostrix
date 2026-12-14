// TASKS.csv #4625 (audit of 5dd0fc2) — Geochemical domains: Write found each analysed sample with indexOf over every sample
// (80,000 samples took 2.6 s). writeDomainsTo finds them by identity in one pass, whatever their order.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeDomainsTo, DOMAIN_ATTR } from "../src/lib/geochemDomains.js";

const domain = (s) => s.attrs?.[DOMAIN_ATTR];

test("#4625 100,000 samples of two media, the analysed ones in another order: each gets its own label", () => {
  const samples = Array.from({ length: 100000 }, (_, i) => ({ sample_id: `S${i}`, medium: i % 2 ? "rock" : "soil", values: {} }));
  const analysed = samples.filter((s) => s.medium === "soil").reverse(); // not the list's order
  const result = { index: analysed.map((_, i) => i), labels: analysed.map((_, i) => i % 3) };
  const t = performance.now();
  const out = writeDomainsTo(samples, analysed, result);
  assert.ok(performance.now() - t < 5000, "one pass, not one search per row");
  assert.deepEqual([99998, 99996, 99994, 99992].map((i) => domain(out[i])), ["D1", "D2", "D3", "D1"]);
  assert.equal(domain(out[0]), `D${(49999 % 3) + 1}`);
  assert.equal(out.filter(domain).length, 50000);
});

test("#4625 one sample id on two records is two samples; one record listed twice gets its label both times", () => {
  const a = { sample_id: "DUP", values: {} }, b = { sample_id: "DUP", values: {} }, c = { sample_id: "C", values: {} };
  const out = writeDomainsTo([a, c, b, c], [a, b, c], { index: [0, 1, 2], labels: [0, 1, 2] });
  assert.deepEqual(out.map(domain), ["D1", "D3", "D2", "D3"]);
});

test("#4625 the panel writes through it", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.ok(p.includes("writeDomainsTo(") && !p.includes(".indexOf(subset"));
});
