// TASKS.csv #6080 — a made-up drill log with rock codes and magnetic susceptibility on the same rows, and many lines with no hole ID. Picked at the New project window's
// Lithology tile it opened as Mag. susceptibility; the same file again ticked the layers it had already filled; one file closed with four messages, the lines with no
// hole ID counted among the intervals, twice for the codes.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runImport, said } from "./helpers/importPipeline.mjs";
import { companionLayers, companionPreset, companionsThere } from "../src/lib/viewer/autoExtras.js";
import { blankShare, skippedRowsText } from "../src/lib/viewer/importHelpers.js";
import { guessMapping } from "../src/lib/layersImport.js";
import { parseTableText } from "../src/lib/tabular.js";
import { dbImportRecord } from "../src/lib/dbImports.js";
globalThis.window ||= { dispatchEvent() {}, addEventListener() {}, removeEventListener() {} };
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const HEAD = ["HOLE ID", "FROM", "TO", "LITH CODE", "ALTN MIN1", "PY%", "CPY%", "MagSus"], ROCK = ["ANDS", "RHYL", "GRAN"];
const log = ({ sep = ",", empty = 200, change = null } = {}) => {
  const lines = [HEAD];
  for (const h of ["Q1", "Q2"]) for (let i = 0; i < 12; i++) lines.push([h, i * 5, i * 5 + 5, ROCK[i % 3], i % 2 ? "Chl" : "Ser", i % 4, i % 2, i < 9 ? 1 + i / 10 : ""]);
  if (change) change(lines);
  for (let i = 0; i < empty; i++) lines.push(HEAD.map(() => ""));
  return lines.map((l) => l.join(sep)).join("\n");
};
const collars = ["Q1", "Q2"].map((hole_id, i) => ({ hole_id, x: 500000 + i * 50, y: 6200000, z: 100, length: 60, azimuth: 0, dip: 60 }));
const until = async (f) => { for (let i = 0; i < 160 && !f(); i++) await new Promise((r) => setTimeout(r, 25)); };
const file = (name, text) => new File([text], name);
const filled = (S) => Object.fromEntries(Object.entries(S.layers).filter(([, v]) => v?.length).map(([k, v]) => [k, v.length]));

test("a tile's own layer opens, for .csv and .txt, the first and the second time and after an import that took susceptibility", async () => {
  for (const [name, sep] of [["log.csv", ","], ["log.txt", "\t"]]) {
    await runImport({ collars }, async (P, S, withDialog) => {
      P.importPicked([file(name, log({ sep }))]); await until(() => S.asked.length === 1);
      assert.equal(S.asked[0].target, "magsusc", "no tile: the guess, as from the drop area");
      await withDialog(S.asked[0]).commitImport();
      P.importPicked([file(name, log({ sep }))], "litho", true); await until(() => S.asked.length === 2);
      assert.equal(S.asked[1].target, "litho", name);
    });
  }
});

test("several files picked at a tile are each what they look like; the Assays tile hands its table to the assay import", async () => {
  const S = await runImport({ collars: [], queue: [] }, async (P, S) => {
    P.importPicked([file("collars.csv", "hole_id,x,y,z,length\nQ1,500000,6200000,100,60"), file("survey.csv", "hole_id,depth,azimuth,dip\nQ1,0,10,-60")], "litho", true);
    await until(() => S.asked.length || S.collars.length);
  });
  assert.ok(S.collars.length || S.asked[0].target === "collars");
  const asks = [];
  await runImport({ collars, base: { goToModule: (m) => asks.push(m) } }, async (P) => { P.importPicked([file("log.csv", log())], "assays", true); await until(() => asks.length); });
  assert.deepEqual(asks, ["geochem"]);
});

test("the same file again: the layers it filled are marked and start unticked; a corrected copy, another file and an emptied layer do not", async () => {
  await runImport({ collars }, async (P, S, withDialog) => {
    P.openImportModal(file("log.csv", log())); await until(() => S.asked.length === 1);
    await withDialog(S.asked[0]).commitImport();
    assert.deepEqual(filled(S), { magsusc: 18, litho: 24, alt: 24, mnlgy: S.layers.mnlgy.length });
    const t = parseTableText(log()), list = companionLayers("magsusc", t.headers, t.rows, guessMapping("magsusc", t.headers, t.rows)), at = { layers: S.layers, rows: t.rows, fileName: "log.csv" };
    assert.deepEqual(companionsThere(list, at), ["litho", "alt", "mnlgy"]);
    assert.deepEqual(companionsThere(list, { ...at, fileName: "log.csv (2 more queued)" }), ["litho", "alt", "mnlgy"]);
    assert.deepEqual(companionPreset(list, at), { companionsOff: ["litho", "alt", "mnlgy"] });
    assert.deepEqual(companionsThere(list, { ...at, fileName: "other.csv" }), []);
    assert.deepEqual(companionsThere(list, { ...at, layers: { ...S.layers, litho: [] } }), ["alt", "mnlgy"]);
    const fixed = parseTableText(log({ change: (l) => { l[3][3] = "BSLT"; l[4][5] = 2; } }));
    assert.deepEqual(companionsThere(list, { ...at, rows: fixed.rows }), ["alt"], "a corrected code and a corrected amount: both layers stay ticked");
    assert.deepEqual(companionsThere(list, { ...at, rows: parseTableText(log({ change: (l) => { l[2][2] = 9; } })).rows }), [], "a corrected depth");
    P.openImportModal(file("log.csv", log())); await until(() => S.asked.length === 2);
    assert.deepEqual(S.asked[1].companionsOff, ["litho", "alt", "mnlgy"]);
  });
});

test("a log in feet is known again: its depths were stored in metres", () => {
  const rows = [{ h: "Q1", f: "0", t: "10", l: "ANDS" }, { h: "Q1", f: "10", t: "20", l: "RHYL" }], list = [{ target: "litho", column: "l", mapping: { hole_id: "h", from: "f", to: "t", value: "l" } }];
  const layers = { litho: rows.map((r) => ({ hole_id: r.h, from: r.f * 0.3048, to: r.t * 0.3048, value: r.l, _src: "ft.csv" })) };
  assert.deepEqual(companionsThere(list, { layers, rows, fileName: "ft.csv" }), ["litho"]);
});

test("one closing message for the file: each layer with its column and rows, the lines with no hole ID once and apart", async () => {
  const S = await runImport({ collars }, async (P, S, withDialog) => { P.openImportModal(file("log.csv", log())); await until(() => S.asked.length); await withDialog(S.asked[0]).commitImport(); });
  const loaded = S.notices.filter((n) => /Loaded|also filled|mineralization from/.test(n.text ?? n));
  assert.equal(loaded.length, 1);
  assert.match(loaded[0].brief, /^Loaded from log\.csv: Mag\. susc\. from MagSus \(18 rows\); Lithology from LITH CODE \(24 rows\); Alteration from ALTN MIN1 \(24 rows\); Mineralization from [^()]*PY%[^()]* \(\d+ rows\)\. 200 row\(s\) have no hole ID\.$/);
  assert.match(loaded[0].text, /Skipped 6 of 24 row\(s\): 6 value not a number/);
  assert.equal(said(S).match(/no hole ID/g).length, 1);
  assert.doesNotMatch(said(S), /have a blank LITH CODE|of 224|206 interval/);
  assert.match(loaded[0].text, / 6 interval\(s\) with none of them logged are not in the layer/);
});

test("minerals alone: the empty lines are not intervals with nothing logged", async () => {
  const S = await runImport({ collars }, async (P, S, withDialog) => { P.openImportModal(file("log.csv", log()), "mnlgy"); await until(() => S.asked.length); await withDialog(S.asked[0]).commitImport(); });
  assert.match(said(S), / 6 interval\(s\) with none of them logged are not in the layer\. 200 row\(s\) have no hole ID\./);
});

test("one layer: the lines with no hole ID are a sentence of their own, and no blank codes", async () => {
  const S = await runImport({ collars }, async (P, S, withDialog) => { P.openImportModal(file("log.csv", log()), "litho"); await until(() => S.asked.length); await withDialog(S.asked[0]).commitImport(); });
  assert.deepEqual(filled(S), { litho: 24 });
  assert.match(said(S), /Loaded 24 rows into Lithology from log\.csv\. 200 row\(s\) have no hole ID\./);
  assert.doesNotMatch(said(S), /Skipped|have a blank/);
  assert.equal(skippedRowsText([{ reason: "no hole id" }, { reason: "no from", example: "x" }], 10), " Skipped 1 of 9 row(s): 1 blank or non-numeric From (x). 1 row(s) have no hole ID.");
  const rows = [{ h: "A", f: 0, l: "X" }, { h: "", f: 5, l: "" }, { h: "", f: "", l: "" }], at = { hole_id: "h", from: "f" };
  assert.deepEqual(blankShare(rows, "l", at), { blank: 1, total: 2 }, "a continuation row is its hole's; an empty line is no row");
  assert.deepEqual(blankShare(rows, "l"), { blank: 2, total: 3 });
});

test("a database table's record keeps the choices, not the message list: a reload would write its messages there and show none", () => {
  const rec = dbImportRecord({ target: "litho", mapping: { value: "code" }, companionsOff: ["alt"], results: [{ text: "x" }], resultLead: "x", resultFrom: "PY", resultNoHole: 2 }, { profile: "p", table: "log" });
  const text = JSON.stringify(rec); assert.match(text, /companionsOff/); assert.doesNotMatch(text, /result/);
});

test("the New project window passes the tile's layer on; the drop area and its Browse pass none", () => {
  const w = read("src/components/StartDialogs.jsx");
  assert.match(w, /data-row=\{r\.key\}[^\n]*onClick=\{\(\) => \{ tileAs\.current = TILE_AS\[r\.key\]; tilePicker\.current\?\.click\(\); \}\}/);
  assert.match(w, /const TILE_AS = \{ collars: "collars", survey: "survey", litho: "litho", assays: "assays", structure: "structure" \};/);
  assert.match(w, /onFiles=\{importFiles\}/);
  assert.match(read("src/modules/viewer/useImportPipeline.js"), /p\.as \? x\.importPicked\(p\.files, p\.as, true\) : x\.handleDrop/);
  assert.match(read("src/components/ImportMappingModal.jsx"), /there\.includes\(c\.target\) \? tr\("Also \{layer\}: \{col\} \(already loaded\)"/);
});
