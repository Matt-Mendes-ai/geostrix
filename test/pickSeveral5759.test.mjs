// TASKS.csv #5759 — a layer's own Add button let several files be picked and took the first, saying nothing of the rest. Made-up holes only.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { runImport } from "./helpers/importPipeline.mjs";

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

test("#5759 every layer button hands all the files on", () => {
  const src = (f) => fs.readFileSync(new URL(`../src/modules/${f}`, import.meta.url), "utf8");
  assert.doesNotMatch(src("ViewerModule.jsx"), /\.files\[0\]; if \(f\) openImportModal/);
  assert.equal(src("ViewerModule.jsx").match(/importPicked\(e, /g)?.length, 5);
  assert.match(src("viewer/useImportPipeline.js"), /e\.target\.value = ""; return run\(\(p\) => p\.importPicked\(files, as\)\);/);
});
