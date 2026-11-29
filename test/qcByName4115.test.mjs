// TASKS.csv #4115 — QC recognized by a sample's NAME is a guess: the QAQC dialog says how many rows it took for QC, and the project can turn the rule off.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { classifyQAQCRow, excludeQAQC, nameMatchedQc, setQcByName, qcByNameOn, setKnownHoleIds } from "../src/lib/qaqc.js";

const row = (hole_id, extra = {}) => ({ hole_id, from: 0, to: 1, values: { Cu: 10 }, ...extra });
const assays = [row("DD-01"), row("STD-12"), row("BLK-3"), row("DD-01-DUP"), row("OREAS-24b", { sample_type: "Standard" }), row("MARKED", { sample_type: "regular" })];

test("by default a name like STD / BLK / DUP is QC, and the dialog's count says which rows and ids", () => {
  setKnownHoleIds(null); setQcByName(true);
  assert.equal(qcByNameOn(), true);
  assert.deepEqual(assays.map((a) => classifyQAQCRow(a)), ["regular", "standard", "blank", "duplicate", "standard", "regular"]);
  const hit = nameMatchedQc(assays);
  assert.equal(hit.n, 3, "STD-12, BLK-3 and DD-01-DUP: the marked standard is not a name match");
  assert.deepEqual(hit.ids.map((e) => e.id).sort(), ["BLK-3", "DD-01-DUP", "STD-12"]);
});

test("with the rule off only a sample-type column marks QC; the count of name matches stays, so it can be turned back on", () => {
  setKnownHoleIds(null); setQcByName(false);
  try {
    assert.equal(qcByNameOn(), false);
    assert.deepEqual(assays.map((a) => classifyQAQCRow(a)), ["regular", "regular", "regular", "regular", "standard", "regular"]);
    assert.equal(nameMatchedQc(assays).n, 3);
  } finally { setQcByName(true); }
});

test("a list already filtered under one setting is filtered again under the other (the cache follows the switch)", () => {
  setKnownHoleIds(null); setQcByName(true);
  try {
    const kept = excludeQAQC(assays).map((a) => a.hole_id);
    assert.deepEqual(kept, ["DD-01", "MARKED"]);
    setQcByName(false);
    assert.deepEqual(excludeQAQC(assays).map((a) => a.hole_id), ["DD-01", "STD-12", "BLK-3", "DD-01-DUP", "MARKED"], "the marked standard still leaves");
    assert.equal(excludeQAQC(assays), excludeQAQC(assays), "and the same list is reused while the setting holds");
    setQcByName(true);
    assert.deepEqual(excludeQAQC(assays).map((a) => a.hole_id), kept);
  } finally { setQcByName(true); }
});

test("a hole in the collars is never QC by name, as before", () => {
  setKnownHoleIds(new Set(["STD-12"])); setQcByName(true);
  try {
    assert.equal(classifyQAQCRow(row("STD-12")), "regular");
    assert.equal(nameMatchedQc(assays).n, 2);
  } finally { setKnownHoleIds(null); }
});

test("wired: the store keeps the switch in the project (qcByName: false, absent when on) and re-registers it on every render; the dialog offers it", () => {
  const store = fs.readFileSync("src/lib/store.jsx", "utf8"), panel = fs.readFileSync("src/components/QAQCPanel.jsx", "utf8");
  assert.match(store, /setQcByName\(project\?\.qcByName !== false\)/);
  assert.match(store, /const setProjectQcByName = useCallback\(\(on\) => \{ setQcByName\(on\);/);
  assert.match(store, /on === false \? \{ \.\.\.rest, qcByName: false \} : rest/);
  assert.match(store, /setAssays\(\(a\) => a\.slice\(\)\)/);
  assert.match(panel, /nameMatchedQc\(assays\)/);
  assert.match(panel, /onChange=\{\(e\) => setProjectQcByName\(e\.target\.checked\)\}/);
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const j = JSON.parse(fs.readFileSync(`src/locales/${lang}.json`, "utf8"));
    assert.ok(j["Count QC by name: {n}"], lang);
  }
});
