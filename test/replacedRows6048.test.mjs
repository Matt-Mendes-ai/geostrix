// TASKS.csv #6048 — a log imported again (and structures, assays) said how many earlier rows it replaced only under Details: the short message says it too
import test from "node:test";
import assert from "node:assert/strict";
import { drop, said } from "./helpers/importPipeline.mjs";
import { noticeBrief } from "../src/lib/notices.js";
import { replacedRows } from "../src/lib/layersImport.js";
import { dropHoleAssays } from "../src/lib/geochem.js";
import { assayImportReplaced } from "../src/lib/assayStamp.js";
import { useDictionary } from "../src/lib/i18n.js";
import { readFileSync } from "node:fs";

const collars = ["DH-1", "DH-2"].map((h, i) => ({ hole_id: h, x: 500000 + 50 * i, y: 6000000, z: 1000, length: 300, azimuth: 90, dip: -60 }));
const log = Array.from({ length: 40 }, (_, i) => ({ hole_id: "DH-1", from: i * 5, to: i * 5 + 5, value: "Basalt", _src: "old.csv" }));
const picks = Array.from({ length: 30 }, (_, i) => ({ hole_id: "DH-1", depth: 5 + i * 5, type: "Bedding", dip: 40, azimuth: 90, _src: "old.csv" }));
const lith = (h, col, a, b) => `HoleID,From,To,${col}\n${Array.from({ length: 9 }, (_, i) => `${h},${i * 10},${i * 10 + 10},${i % 2 ? a : b}`).join("\n")}\n`;
const find = (re) => (S) => S.notices.find((n) => re.test(typeof n === "string" ? n : n.text));
const shown = (n) => noticeBrief(n) ?? (typeof n === "string" ? n : n.text);
const GONE = "Replaced 40 earlier row(s) in 1 hole(s) (DH-1) — Ctrl+Z to undo.";

test("lithology and alteration logs: the rows that went and their holes are in the short message", async () => {
  for (const [key, name, col] of [["litho", "lithology_new.csv", "Lithology"], ["alt", "alteration_new.csv", "Alteration"]]) {
    const loaded = find(/Loaded 9 rows into/);
    const S = await drop({ [name]: lith("DH-1", col, "Sericite", "Chlorite") }, { collars, layers: { [key]: log } }, loaded, () => ({}));
    const n = loaded(S); assert.ok(n, said(S)); assert.equal(S.layers[key].length, 9);
    assert.ok(shown(n).startsWith("Loaded 9 rows into ") && shown(n).endsWith(`from ${name}. ${GONE}`), shown(n));
  }
});
test("structures: the same, in the message that says what was loaded", async () => {
  const loaded = find(/Loaded 9 structure points/), file = "HoleID,Depth,Type,Dip,DipDirection\n" + Array.from({ length: 9 }, (_, i) => `DH-1,${i * 10 + 3},Bedding,${40 + i},${100 + i}`).join("\n") + "\n";
  const S = await drop({ "structures_new.csv": file }, { collars, layers: { structure: picks } }, loaded, () => ({}));
  const n = loaded(S); assert.ok(n, said(S)); assert.equal(S.layers.structure.length, 9);
  assert.equal(shown(n), "Loaded 9 structure points from structures_new.csv. Replaced 30 earlier row(s) in 1 hole(s) (DH-1) — Ctrl+Z to undo.");
});
test("another hole: nothing replaced, nothing said", async () => {
  const loaded = find(/Loaded 9 rows into/);
  const S = await drop({ "lithology_new.csv": lith("DH-2", "Lithology", "Granite", "Basalt") }, { collars, layers: { litho: log } }, loaded, () => ({}));
  const n = loaded(S); assert.ok(n, said(S)); assert.doesNotMatch(typeof n === "string" ? n : n.text, /Replaced|earlier/);
});
test("assays: samples replaced or changed come first in the message, with their holes; unchanged ones say nothing", () => {
  const row = (h, f, v) => ({ hole_id: h, from: f, to: f + 1, values: { Au: v } });
  const old = [row("A", 0, 1), row("A", 1, 2), row("B", 0, 3)];
  assert.deepEqual(assayImportReplaced(old, old, old.map((r) => ({ ...r, values: { ...r.values } })), []), { rows: 0, holes: [] });
  assert.deepEqual(assayImportReplaced(old, old, [row("A", 0, 1), row("A", 1, 9), row("B", 0, 3)], []), { rows: 1, holes: ["A"] }, "one value corrected");
  assert.deepEqual(assayImportReplaced(old, old, [row("A", 0, 1), { ...row("A", 1, 2), values: { Au: 2, Cu: 5 } }, row("B", 0, 3)], []), { rows: 0, holes: [] }, "an element added replaces nothing");
  assert.deepEqual(assayImportReplaced(old, dropHoleAssays(old, [{ hole_id: "A", source: "" }]), [row("A", 0.5, 1), row("B", 0, 4)], [{ hole_id: "A" }]), { rows: 3, holes: ["A", "B"] }, "a hole whose intervals changed, and a value");
  const g = readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(g, /const extra = \[\s*replacedRows\(/);
});
test("in the reader's language, with no English word left in it", (t) => {
  t.after(() => useDictionary("en", null));
  for (const [l, holes] of [["es", "1 sondaje(s) (DH-1)"], ["pt", "1 furo(s) (DH-1)"], ["fr", "1 sondage(s) (DH-1)"], ["ar", "1 ثقب (DH-1)"]]) {
    useDictionary(l, JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8")));
    const s = replacedRows({ replacedHoles: ["DH-1"], removedRows: 40 }); assert.ok(s.includes(holes) && s.includes("40"), s); assert.doesNotMatch(s, /earlier|row|hole|undo/);
  }
});
