// TASKS.csv #5759 — a layer's own Add button let several files be picked and took the first, saying nothing of the rest. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runImport } from "./helpers/importPipeline.mjs";
import { buildZip } from "../src/lib/shapefile.js";
import { viewerSource } from "./helpers/viewerSource.mjs"; // #5945: with the layer list

const COLLARS = [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, azimuth: 0, dip: 90, length: 100 }];
const log = (v) => `hole_id,from,to,value\nSYN-1,0,10,${v}\nSYN-1,10,20,${v}\n`;
const waitFor = async (ok) => { for (let i = 0; i < 160 && !ok(); i++) await new Promise((r) => setTimeout(r, 50)); await new Promise((r) => setTimeout(r, 150)); };

async function pick(files, as) {
  return runImport({ collars: COLLARS }, async (P, S) => {
    const picked = Object.entries(files).map(([n, t]) => new File([t], n));
    await P.importPicked(picked, as);
    await waitFor(() => S.asked.length >= 1);
    if (picked.length < 2) return;
    P.processImportQueue(); // the person answers the first window
    await waitFor(() => S.asked.length >= 2);
  });
}

// names and columns that would be guessed as lithology, and taken unseen: the button's layer holds, and each file is shown
for (const as of ["alt", "custom"]) {
  test(`#5759 two files picked for "${as}": both are asked about, as that layer, none taken unseen`, async () => {
    const S = await pick({ "lithology_a.csv": log("GRD"), "lithology_b.csv": log("AND") }, as);
    assert.deepEqual(S.asked.map((m) => m.target), [as, as]);
    assert.deepEqual(S.asked.map((m) => m.fileName.split(" ")[0]).sort(), ["lithology_a.csv", "lithology_b.csv"]);
    assert.equal((S.layers.litho || []).length, 0, "not guessed into another layer");
  });
}

test("#5759 one file picked: its window, as that layer", async () => {
  const S = await pick({ "lithology_a.csv": log("GRD") }, "alt");
  assert.deepEqual(S.asked.map((m) => [m.target, m.fileName]), [["alt", "lithology_a.csv"]]);
});

// a .zip of tables picked on a layer button is its tables, as when dropped
const zip = (tables) => new File([buildZip(Object.entries(tables).map(([name, text]) => ({ name, data: new TextEncoder().encode(text) })))], "syn_tables.zip");
const press = (file, as, ok) => runImport({ collars: COLLARS }, async (P, S) => { await P.importPicked([file], as); await waitFor(() => ok(S)); });

test("#5759 a .zip holding one table, picked for a layer: its window, as that layer", async () => {
  const S = await press(zip({ "lithology_a.csv": log("GRD") }), "alt", (s) => s.asked.length === 1);
  assert.deepEqual(S.asked.map((m) => [m.target, m.fileName]), [["alt", "lithology_a.csv"]]);
});

test("#5759 a .zip holding several tables, picked for a layer: each goes where a drop takes it, not all into that layer", async () => {
  const S = await press(zip({ "lithology.csv": "hole_id,from,to,lithology\nSYN-1,0,10,GRD\n", "alteration.csv": "hole_id,from,to,alteration\nSYN-1,0,10,SIL\n" }), "weath",
    (s) => (s.layers.litho || []).length === 1 && (s.layers.alt || []).length === 1);
  assert.deepEqual([(S.layers.litho || []).length, (S.layers.alt || []).length, (S.layers.weath || []).length], [1, 1, 0], JSON.stringify(S.asked.map((m) => m.target)));
});

test("#5759 every layer button hands all the files on", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/modules/${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(viewerSource(), /\.files\[0\]; if \(f\) openImportModal/);
  assert.match(viewerSource(), /\[\["collar", "collars"\], \["survey", "survey"\], \.\.\.ALL_LAYER_KEYS[^\n]*\["customCsv", "custom"\]\]\.map\(\(\[key, as\]\) => <input [^\n]*type="file" multiple [^\n]*importPicked\(e, as\)/); // #5945: one input a layer, written once
  assert.match(src("viewer/useImportPipeline.js"), /e\.target\.value = ""; return run\(\(p\) => p\.importPicked\(files, as\)\);/);
});
