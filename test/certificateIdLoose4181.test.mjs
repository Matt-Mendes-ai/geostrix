// TASKS.csv #4181 — the lab writes '600 10551', the sample table '60010551': 0 of 200 certificate samples matched. Synthetic ids only.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { looseId } from "../src/lib/sampleIdKey.js";
import { qcFromCertificates } from "../src/lib/surfaceQaqc.js";
import { joinCertificatesToAssays, assaysWithoutCertificate } from "../src/lib/labCertificate.js";

const cert = (ids) => ({ meta: { certificate: "ZZ0001", file: "ZZ0001.csv" }, columns: [{ header: "Cu-ICP", symbol: "Cu", unit: "ppm", method: "ICP" }], rows: ids.map((sample_id) => ({ sample_id, certificate: "ZZ0001", "Cu-ICP": "10" })) });

test("#4181 the loose form of a sample id", () => {
  assert.equal(looseId("600 10551"), "60010551");
  assert.equal(looseId("e068-499"), "E068499");
  assert.equal(looseId(" a_b.c "), "ABC");
  assert.equal(looseId(null), "");
});

test("#4181 Surface QAQC: certificate ids with a space join the samples written without it, and the count is said", () => {
  const samples = [{ sample_id: "60010551" }, { sample_id: "60010552" }, { sample_id: "A-1" }];
  const r = qcFromCertificates([cert(["600 10551", "600 10552", "A 1", "600 99999"])], samples, {});
  assert.deepEqual(Object.keys(r.joined).sort(), ["60010551", "60010552", "A-1"], "keyed by the table's own id");
  assert.equal(r.loose, 3);
  assert.equal(r.certificates[0].samples, 4);
  // an exact match is still exact, and not counted as loose
  const exact = qcFromCertificates([cert(["60010551"])], samples, {});
  assert.equal(exact.loose, 0);
  assert.deepEqual(Object.keys(exact.joined), ["60010551"]);
});

test("#4181 two table ids that look alike are no guess", () => {
  const samples = [{ sample_id: "A-1" }, { sample_id: "A 1" }];
  const r = qcFromCertificates([cert(["A1"])], samples, {});
  assert.equal(r.loose, 0);
  assert.deepEqual(Object.keys(r.joined), []);
});

test("#4181 the drill-side join (Lab certificates) matches loosely too, and the coverage check agrees", () => {
  const assays = [{ sample_id: "60010551", hole_id: "H1" }, { sample_id: "60010552", hole_id: "H1" }];
  const rows = [{ sample_id: "600 10551" }, { sample_id: "600 10552" }, { sample_id: "600 10553" }];
  const j = joinCertificatesToAssays(rows, assays);
  assert.equal(j.matched.length, 2);
  assert.equal(j.loose, 2);
  assert.equal(j.unmatched.length, 1);
  assert.equal(assaysWithoutCertificate(rows, assays).count, 0, "no drill sample is called uncovered because of a space");
});

test("#4181 the panel says how many matched that way, in every language", () => {
  assert.match(fs.readFileSync(new URL("../src/components/SurfaceQaqcPanel.jsx", import.meta.url), "utf8"), /r\.loose \? " " \+ tr\("\{n\} matched with spaces and hyphens in the id ignored\.", \{ n: r\.loose \}\)/);
  for (const l of ["es", "pt", "fr", "ar"]) { const j = JSON.parse(fs.readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")); assert.ok(j["{n} matched with spaces and hyphens in the id ignored."], l); }
});
