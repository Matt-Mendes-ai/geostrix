// TASKS.csv #4722 (Codex audit 12, GS-94) — coverage counted an assay as covered when its id matched a certificate only ambiguously or not at all.
import test from "node:test";
import assert from "node:assert/strict";
import { joinCertificatesToAssays, assaysWithoutCertificate } from "../src/lib/labCertificate.js";

const check = (certIds, assayIds) => {
  const certs = certIds.map((sample_id) => ({ sample_id })), assays = assayIds.map((sample_id) => ({ sample_id }));
  return [joinCertificatesToAssays(certs, assays).matched.length, assaysWithoutCertificate(certs, assays)];
};

test("#4722 an ambiguous id covers nothing; an exact one covers only itself", () => {
  assert.deepEqual(check(["AB 123"], ["AB-123", "AB123"]), [0, { count: 2, examples: ["AB-123", "AB123"] }]);
  assert.deepEqual(check(["AB-123"], ["AB-123", "AB123"]), [1, { count: 1, examples: ["AB123"] }]);
});

test("#4722 one loose match, and the same id on two rows, are covered", () => {
  assert.deepEqual(check(["600 10551"], ["60010551"]), [1, { count: 0, examples: [] }]);
  assert.deepEqual(check(["AB 123"], ["AB-123", "ab-123"]), [1, { count: 0, examples: [] }]);
});
