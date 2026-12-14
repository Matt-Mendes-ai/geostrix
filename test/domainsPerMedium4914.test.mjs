// TASKS.csv #4914 (audit 28, GS-266) — writing the domains of one medium must leave every other medium's labels and columns as they
// were. Fixed by #4621 (writeDomainsTo writes only the samples the run was given); these pin it: sequential soil and rock runs, a
// sample of the run left out for a missing element, and "All media together". Synthetic samples.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { writeDomainsTo, DOMAIN_ATTR } from "../src/lib/geochemDomains.js";

const mk = (id, medium, attrs) => ({ sample_id: id, medium, values: { Cu: 10 }, ...(attrs ? { attrs } : {}) });

test("a soil run leaves the rock samples' domains and other columns as they were", () => {
  const soil = mk("S-1", "soil"), rock = mk("R-1", "rock", { [DOMAIN_ATTR]: "D2", note: "kept" });
  const out = writeDomainsTo([soil, rock], [soil], { index: [0], labels: [0] });
  assert.equal(out[0].attrs[DOMAIN_ATTR], "D1");
  assert.equal(out[1], rock, "the rock sample is returned as it was");
  assert.deepEqual(out[1].attrs, { [DOMAIN_ATTR]: "D2", note: "kept" });
});

test("sequential soil then rock runs keep both media's labels", () => {
  const s1 = mk("S-1", "soil"), s2 = mk("S-2", "soil"), r1 = mk("R-1", "rock"), r2 = mk("R-2", "rock");
  let all = [s1, r1, s2, r2];
  const soils = all.filter((s) => s.medium === "soil");
  all = writeDomainsTo(all, soils, { index: [0, 1], labels: [0, 1] });
  const rocks = all.filter((s) => s.medium === "rock");
  all = writeDomainsTo(all, rocks, { index: [0, 1], labels: [2, 0] });
  assert.deepEqual(all.map((s) => s.attrs?.[DOMAIN_ATTR] ?? null), ["D1", "D3", "D2", "D1"]);
});

test("inside the run's scope a sample left out for a missing element is cleared; outside it nothing changes", () => {
  const s1 = mk("S-1", "soil", { [DOMAIN_ATTR]: "D4" }), s2 = mk("S-2", "soil", { [DOMAIN_ATTR]: "D4" }), r1 = mk("R-1", "rock", { [DOMAIN_ATTR]: "D4" });
  const out = writeDomainsTo([s1, s2, r1], [s1, s2], { index: [0], labels: [1] }); // S-2 had no Zn: not in the run's index
  assert.deepEqual(out.map((s) => s.attrs?.[DOMAIN_ATTR] ?? null), ["D2", null, "D4"]);
});

test("'All media together' writes every medium", () => {
  const s1 = mk("S-1", "soil", { [DOMAIN_ATTR]: "D9" }), r1 = mk("R-1", "rock", { [DOMAIN_ATTR]: "D9" });
  const all = [s1, r1];
  const out = writeDomainsTo(all, all, { index: [0, 1], labels: [0, 1] });
  assert.deepEqual(out.map((s) => s.attrs[DOMAIN_ATTR]), ["D1", "D2"]);
});

test("the panel hands the writer the samples the run analysed", () => {
  const src = fs.readFileSync(new URL("../src/components/DomainsPanel.jsx", import.meta.url), "utf8");
  assert.match(src, /analysed: subset/);
  assert.match(src, /writeDomainsTo\(prev, analysed, result\)/);
  assert.doesNotMatch(src, /writeDomains\(/);
});
