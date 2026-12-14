// TASKS.csv #4721 (Codex audit 12, GS-93) — a sample id such as 'H - 002' was read as the next certificate's title, and every later row was dropped.
import test from "node:test";
import assert from "node:assert/strict";
import * as lc from "../src/lib/labCertificate.js";
const { parseLabCertificate } = lc;

const block = (title, rows, n = 3) => [title, `CLIENT : "X"   # of SAMPLES : ${n}   DATE RECEIVED : 2020-01-01`, ",Au-AA", "SAMPLE,Au", "DESCRIPTION,ppm", ...rows].join("\n");
const ids = (p) => p.rows.map((r) => r.sample_id);

test("#4721 ids with a spaced hyphen are samples", () => {
  for (const odd of ["H - 002", "H - A"]) assert.deepEqual(ids(parseLabCertificate(block("AA1 - Finalized", ["H001,1", `${odd},2`, "H003,3"]))), ["H001", odd, "H003"]);
  assert.deepEqual(ids(parseLabCertificate(block("AA1 - Finalized", ["H001,1", "H - A,", "H003,3"]))), ["H001", "H - A", "H003"]); // no result on the odd row
});

test("#4721 a real title still ends a block, with or without a blank line or padded commas", () => {
  for (const gap of ["\n", "\n\n"]) for (const title of ["BB2 - Finalized", "BB2 - Finalized,,,"]) {
    const p = parseLabCertificate(`${block("AA1 - Finalized", ["H001,1", "H002,2"], 2)}${gap}${block(title, ["K001,3"], 1)}`);
    assert.deepEqual(ids(p), ["H001", "H002", "K001"]);
  }
});

test("#4721 fewer rows than the certificate declares is reported", () => {
  const ok = parseLabCertificate(block("AA1 - Finalized", ["H001,1", "H002,2", "H003,3"]), "a.csv");
  const cut = parseLabCertificate(block("AA2 - Finalized", ["H001,1", "H002,2", "H003,3"], 5), "b.csv");
  const qc = parseLabCertificate(block("AA1 - QC", ["BLANK,0.001"], 40), "c.csv"); // a QC file declares the client's samples, not its own rows
  assert.deepEqual(lc.shortCertificates([ok, cut, qc]), [{ file: "b.csv", read: 3, of: 5 }]);
});
