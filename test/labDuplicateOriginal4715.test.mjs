// TASKS.csv #4715 (Codex audit 12, GS-87) — a lab duplicate took the original from whichever certificate was loaded last.
import test from "node:test";
import assert from "node:assert/strict";
import { parseLabCertificate } from "../src/lib/labCertificate.js";
import * as sq from "../src/lib/surfaceQaqc.js";
const { qcFromCertificates, duplicatePairsSurface } = sq;

const cert = (title, rows) => parseLabCertificate([title, 'CLIENT : "X"', ",Au-AA", "SAMPLE,Au", "DESCRIPTION,ppm", ...rows].join("\n"), `${title}.csv`);
const A = cert("AA1 - Finalized", ["P,1"]), B = cert("BB2 - Finalized", ["P,9"]), AQC = cert("AA1 - QC", ["P DUP,1"]), CQC = cert("CC3 - QC", ["P DUP,1"]);
const U = { Au: "ppm" };
const read = (files, samples = []) => qcFromCertificates(files, samples, U);
const pairs = (files, samples = []) => duplicatePairsSurface(read(files, samples).records, samples, "Au", U).map((p) => [p.v1, p.v2]);

test("#4715 the original comes from the duplicate's own certificate, in any order", () => {
  for (const files of [[A, B, AQC], [B, A, AQC], [AQC, B, A]]) assert.deepEqual(pairs(files), [[1, 1]]);
  assert.deepEqual(pairs([B, A, AQC], [{ sample_id: "P", cert: "BB2", values: { Au: 9 } }]), [[1, 1]]); // before the project sample
});

test("#4715 no parent in its own certificate: never file order", () => {
  for (const files of [[A, B, CQC], [B, A, CQC]]) assert.deepEqual(pairs(files), []);
  assert.deepEqual(pairs([A, cert("BB2 - Finalized", ["P,1"]), CQC]), [[1, 1]]); // every certificate agrees
  for (const files of [[A, B, CQC], [B, A, CQC]]) assert.deepEqual(pairs(files, [{ sample_id: "P", cert: "BB2", values: {} }]), [[9, 1]]); // the sample's own certificate
});

test("#4715 re-adding the certificates corrects a stored original, and adds nothing", () => {
  const stored = read([B, A, AQC]).records.map(({ origCert, ...r }) => ({ ...r, orig: { Au: 9 } })); // as saved before
  const out = sq.addCertificateRecords(stored, read([A, B, AQC]).records);
  assert.equal(out.fresh, 0);
  assert.equal(out.records.length, 1);
  assert.deepEqual(out.records[0].orig, { Au: 1 });
  assert.equal(out.records[0].origCert, "AA1");
});
