// TASKS.csv #4621 (audit of 5dd0fc2) — Geochemical domains: a run on one medium deleted the domain of every other sample
// (a soil run erased the rock domains). A run now writes only to the samples it was about; "All media together" is all of them.
import test from "node:test";
import assert from "node:assert/strict";
import { geochemDomains, writeDomainsTo, DOMAIN_ATTR } from "../src/lib/geochemDomains.js";
import { groupKeyFn } from "../src/lib/thresholds.js";

const units = { Cu: "ppm", Zn: "ppm", Ni: "ppm" }, els = ["Cu", "Zn", "Ni"];
const mk = (sample_id, medium, Cu, Zn, Ni, attrs) => ({ sample_id, medium, values: { Cu, Zn, Ni }, ...(attrs ? { attrs } : {}) });
const soils = () => Array.from({ length: 12 }, (_, i) => mk(`S${i}`, "soil", 10 + i, i % 2 ? 100 : 10, 20, { Lab: `L${i}` }));

test("#4621 a soil run keeps the rock samples as they were", () => {
  const rock = mk("R1", "rock", 5, 6, 7, { [DOMAIN_ATTR]: "D2", Lab: "A" }), bare = mk("R2", "rock", 8, 9, 10);
  const soil = soils();
  soil[11] = mk("S11", "soil", 21, 100, null, { [DOMAIN_ATTR]: "D3", Lab: "B" }); // left out of this run for the missing Ni
  const full = [rock, ...soil, bare];
  const out = writeDomainsTo(full, soil, geochemDomains(soil, els, units, { k: 2 }));
  assert.equal(out[0], rock, "the rock sample is the same object, D2 and all");
  assert.equal(out[13], bare);
  assert.ok(out.slice(1, 12).every((s) => /^D[12]$/.test(s.attrs[DOMAIN_ATTR])), "the analysed soils have their domain");
  assert.deepEqual(out.slice(1, 12).map((s) => s.attrs.Lab), soil.slice(0, 11).map((s) => s.attrs.Lab), "their other columns stay");
  assert.deepEqual(out[1].values, soil[0].values);
  assert.deepEqual(out[12].attrs, { Lab: "B" }, "a soil left out of the soil run loses its old domain, its other columns stay");
  const key = groupKeyFn(`attr:${DOMAIN_ATTR}`, [], out);
  assert.equal(key(out[0]), "rock · D2");
  assert.match(key(out[1]), /^soil · D[12]$/);
});

test("#4621 All media together writes the whole project, as asked", () => {
  const full = [...soils(), mk("R1", "rock", 5, 6, null, { [DOMAIN_ATTR]: "D2" })];
  const out = writeDomainsTo(full, full, geochemDomains(full, els, units, { k: 2 }));
  assert.equal(out[12].attrs, undefined, "analysed and left out: no stale domain");
});
