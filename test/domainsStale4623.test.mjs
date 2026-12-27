// TASKS.csv #4623 (audit of 5dd0fc2) — Geochemical domains: a run still going when the medium changed had its indices mapped
// against the new medium's samples (soil labels written to rocks). The result now keeps what it was asked about, and is not
// used or written once the samples or elements have changed.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { geochemDomains, sameInputs, writeDomainsTo, DOMAIN_ATTR } from "../src/lib/geochemDomains.js";
import { geochemDomainsAsync } from "../src/lib/geochemDomainsClient.js";

const units = { Cu: "ppm", Zn: "ppm", Ni: "ppm" }, els = ["Cu", "Zn", "Ni"];
const mk = (sample_id, medium, Cu, Zn, Ni) => ({ sample_id, medium, values: { Cu, Zn, Ni } });
const project = () => [...Array.from({ length: 12 }, (_, i) => mk(`R${i}`, "rock", 5 + i, i % 2 ? 90 : 9, 7)), ...Array.from({ length: 12 }, (_, i) => mk(`S${i}`, "soil", 10 + i, i % 2 ? 100 : 10, 20))];

// a worker whose answers wait until the test releases them
async function deferred(body) {
  const held = [], was = globalThis.Worker;
  globalThis.Worker = class { postMessage(m) { held.push(() => this.onmessage({ data: { result: geochemDomains(m.samples, m.symbols, m.units, { k: m.k }) } })); } terminate() {} };
  try { await body(held); } finally { if (was) globalThis.Worker = was; else delete globalThis.Worker; }
}

test("#4623 the medium changed while the worker was running: the labels go to the samples the run was about", () => deferred(async (held) => {
  const full = project(), elements = [];
  let shown = full.filter((s) => s.medium === "soil"); // the panel's current subset
  const asked = { samples: full, elements, analysed: shown };
  const running = geochemDomainsAsync(shown, els, units, { k: 2 });
  shown = full.filter((s) => s.medium === "rock");
  held[0]();
  const out = writeDomainsTo(full, asked.analysed, await running);
  assert.ok(out.slice(0, 12).every((s, i) => s === full[i]), "no rock sample touched");
  assert.ok(out.slice(12).every((s) => /^D[12]$/.test(s.attrs[DOMAIN_ATTR])));
}));

test("#4623 the samples or elements changed while the worker was running: the answer is stale", () => deferred(async (held) => {
  const elements = [{ symbol: "Cu" }];
  let samples = project();
  const asked = { samples, elements, analysed: samples.filter((s) => s.medium === "soil") };
  const running = geochemDomainsAsync(asked.analysed, els, units, { k: 2 });
  assert.ok(sameInputs(asked, samples, elements));
  samples = [...samples, mk("S99", "soil", 4, 5, 6)]; // an import lands: the soils are no longer the ones analysed
  held[0]();
  await running;
  assert.equal(sameInputs(asked, samples, elements), false);
  assert.equal(sameInputs(asked, asked.samples, [...elements]), false, "a changed unit or element");
}));

test("#4623 / #4625 a changed, a removed and a reordered sample list each make the result stale; the write follows identity", () => {
  const samples = project(), elements = [], asked = { samples, elements, analysed: samples.filter((s) => s.medium === "soil") };
  const result = { index: asked.analysed.map((_, i) => i), labels: asked.analysed.map((_, i) => i % 2) };
  const changed = samples.map((s, i) => (i === 12 ? { ...s, values: { ...s.values, Cu: 999 } } : s));
  const removed = samples.filter((_, i) => i !== 12), reordered = [...samples].reverse();
  for (const now of [changed, removed, reordered]) assert.equal(sameInputs(asked, now, elements), false);
  // were such a list written to anyway, no label would land on a sample that was not analysed
  assert.equal(writeDomainsTo(changed, asked.analysed, result)[12], changed[12], "an edited sample is another sample");
  assert.equal(writeDomainsTo(removed, asked.analysed, result)[12].attrs[DOMAIN_ATTR], "D2", "its neighbour keeps its own label");
  const back = writeDomainsTo(reordered, asked.analysed, result);
  assert.deepEqual([back[0].sample_id, back[0].attrs[DOMAIN_ATTR], back[11].sample_id, back[11].attrs[DOMAIN_ATTR]], ["S11", "D2", "S0", "D1"]);
});

test("#4623 the panel: a run token, the inputs off while it runs, checked on arrival and against the latest state on write", () => {
  const p = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.match(p, /const token = \+\+runNo\.current, asked = \{ samples: surfaceSamples, elements: surfaceElements, analysed: subset \};/);
  assert.match(p, /if \(token !== runNo\.current\) return;/);
  assert.match(p, /if \(!sameInputs\(asked, latest\.current\.samples, latest\.current\.elements\)\)/);
  assert.match(p, /if \(!sameInputs\(result\.asked, latest\.current\.samples, latest\.current\.elements\)\)/);
  assert.match(p, /prev === samples \? writeDomainsTo\(prev, analysed, result\) : prev/);
  assert.equal((p.match(/disabled=\{busy\}/g) || []).length, 3, "Samples, k and the element boxes");
});
