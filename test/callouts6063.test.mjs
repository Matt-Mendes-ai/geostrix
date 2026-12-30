// TASKS.csv #6063 — which result a removed or edited call-out belongs to. Made-up results.
import test from "node:test";
import assert from "node:assert/strict";
import { matchResults, calloutEdits, removeCallout, editCallout, editBlock, blockText, resultSign, savedEdits, directed, plainText, labelEdits, LABEL_EDITS } from "../src/lib/callouts.js";
import { reportIntercepts } from "../src/lib/sectionReport.js";
import { sectionAssayRows } from "../src/lib/sectionIntercepts.js";

const res = (hole_id, from, to, grade, sym = "Au", including = []) => ({ hole_id, from, to, grade, sym, including, key: `box:${hole_id}|${from}` });

test("#6063 a hole never has two results of one element from one depth, so a box's key is its own", () => {
  let seed = 7;
  const rnd = () => ((seed = (seed * 48271) % 2147483647) / 2147483647);
  for (let k = 0; k < 400; k++) { // logs with samples written twice, over each other, from the same depth
    const points = Array.from({ length: 12 }, () => { const from = Math.floor(rnd() * 20), to = from + 1 + Math.floor(rnd() * 4); return { hole_id: rnd() < 0.5 ? "MU-1" : "MU-2", md: from, assay: { sym: "Au", from, to, value: +(rnd() * 6).toFixed(2), u: "g/t" } }; });
    const rows = reportIntercepts(sectionAssayRows({ points }), { sym: "Au", cutoff: 2, includeCutoff: 4, dilution: Math.floor(rnd() * 3) }, null)?.rows || [];
    const keys = rows.map((r) => `${r.hole_id}|${r.from}`);
    assert.equal(new Set(keys).size, keys.length, `run ${k}: ${keys.join(" ")}`);
  }
});

test("#6063 two results from the same depth: another element's keeps its own call-out and wording", () => {
  const au = res("MU-1", 30, 35, 4.2), cu = res("MU-1", 30, 41, 0.8, "Cu");
  const edits = { ...removeCallout({}, au, [au]), ...editCallout({}, au, [au], "Main vein", "auto") };
  assert.equal(calloutEdits(edits, [cu]).removed.size, 0);
  assert.equal(calloutEdits(edits, [cu]).texts.size, 0);
  assert.equal(calloutEdits(edits, [au]).texts.get(au.key).text, "Main vein");
  const both = [res("MU-1", 30, 32, 5), res("MU-1", 30, 45, 2)]; // two of one element from one depth: told apart by their length
  both[1].key = "second";
  assert.deepEqual([...calloutEdits(removeCallout({}, both[1], both), both).removed], ["second"]);
});

test("#6063 new assays: the edit stays with its result and says it changed", () => {
  const was = res("MU-1", 30, 35, 4.2), rows = [was, res("MU-1", 60, 62, 3)];
  const edits = editCallout({}, was, rows, "Main vein", "auto");
  assert.equal(calloutEdits(edits, rows).texts.get(was.key).changed, false);
  const now = [res("MU-1", 29, 35, 3.9), rows[1]];
  assert.deepEqual([...calloutEdits(edits, now).texts], [["box:MU-1|29", { text: "Main vein", changed: true }]]);
  assert.equal(calloutEdits(edits, [res("MU-1", 30, 35, 4.1)]).texts.get("box:MU-1|30").changed, true, "grade alone");
  assert.equal(calloutEdits(edits, [res("MU-1", 30, 35, 4.2, "Au", [res("MU-1", 31, 32, 9)])]).texts.get("box:MU-1|30").changed, true, "an including run");
  assert.equal(calloutEdits(edits, [rows[1]]).texts.size, 0, "gone: not written on another result");
});

test("#6063 a removed call-out stays removed with a small change, and does not take a much larger result with it", () => {
  const was = res("MU-1", 30, 35, 4.2), edits = removeCallout({}, was, [was]);
  assert.equal(calloutEdits(edits, [res("MU-1", 29, 35, 4)]).removed.size, 1);
  assert.equal(calloutEdits(edits, [res("MU-1", 10, 60, 2)]).removed.size, 0);
});

test("#6063 typing a result's own text again takes the edit away; one result has one edit", () => {
  const r = res("MU-1", 30, 35, 4.2), moved = res("MU-1", 29, 35, 4);
  const one = editCallout({}, r, [r], "A", "auto"), two = editCallout(one, moved, [moved], "B", "auto");
  assert.deepEqual(two.texts.map((e) => [e.text, e.from, e.was]), [["B", 29, resultSign(moved)]]);
  assert.deepEqual(editCallout(two, moved, [moved], "auto", "auto").texts, []);
  assert.deepEqual(removeCallout(removeCallout({}, r, [r]), moved, [moved]).removed.length, 1);
});

test("#6063 title block wording: marked when what it was written over changes, never for a change of language", () => {
  const e = editBlock({}, "dilution", "2 m internal dilution", "≤ 2 m dilution", "en");
  assert.deepEqual(blockText(e, "dilution", "≤ 2 m dilution", "en"), { text: "2 m internal dilution", edited: true, changed: false });
  assert.equal(blockText(e, "dilution", "≤ 3 m dilution", "en").changed, true);
  assert.equal(blockText(e, "dilution", "≤ 3 m de dilution", "fr").changed, false);
  assert.deepEqual(blockText(e, "looking", "Section", "en"), { text: "Section" });
  assert.deepEqual(editBlock(e, "dilution", "≤ 2 m dilution", "≤ 2 m dilution", "en"), { blockText: {} });
});

test("#6063 a section from an earlier version has none of it, and is saved as before", () => {
  const rows = [res("MU-1", 30, 35, 4.2)];
  for (const old of [null, undefined, {}, { offsets: { "box:MU-1|30": [4, 5] }, look: "report" }]) {
    assert.equal(calloutEdits(old, rows).removed.size + calloutEdits(old, rows).texts.size, 0);
    assert.equal(savedEdits(old), null);
  }
  assert.equal(matchResults(undefined, rows).size, 0);
});

test("#6063 what Ctrl+Z takes back is all that is done to the labels by hand, and nothing else", () => {
  assert.deepEqual(labelEdits({ look: "report", block: "left", offsets: { a: [1, 2] }, removed: [{ hole: "MU-1" }] }), { offsets: { a: [1, 2] }, removed: [{ hole: "MU-1" }], texts: [], blockText: {} });
  assert.deepEqual(Object.keys(labelEdits(null)), LABEL_EDITS);
});

test("#6063 typed Arabic keeps each figure with its unit", () => {
  assert.equal(directed("5.00 m @ 3.20 g/t Au"), "5.00 m @ 3.20 g/t Au");
  assert.equal(directed("من 30.00 m"), "\u2067من \u206630.00 m\u2069\u2069");
  assert.equal(directed("5.00 m أسفل الحفرة @ 3.20 g/t Au"), "5.00 m \u2067أسفل الحفرة\u2069 @ 3.20 g/t Au");
  assert.equal(plainText(directed("العرق الرئيسي: 5.00 m، غني")), "العرق الرئيسي: 5.00 m، غني");
});
