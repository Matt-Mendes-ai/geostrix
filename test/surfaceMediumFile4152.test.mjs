// TASKS.csv #4152 — rock samples stored as 'soil': the dialog's medium fallback ignored a dBase type field cut at ten letters (Sample_Typ) and the file's own name.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { mediumFromFileName, commonestMedium, mediumRead } from "../src/lib/surfaceMedium.js";
import { guessColumn } from "../src/lib/layersImport.js";

const MEDIA = ["soil", "rock chip", "stream sediment", "moss mat", "heavy mineral concentrate", "BLEG", "stream water", "talus fines", "other"];
const aliases = ["medium", "sample_medium", "samp_type", "sample_type", "smpl_medium", "sample_typ", "samp_typ", "type"];

test("#4152 the file name's medium: rocks, soils, silts", () => {
  assert.equal(mediumFromFileName("Project_geochem_rocks_2024MAR07_4acid.shp"), "rock chip");
  assert.equal(mediumFromFileName("Area_Soils_2023.csv"), "soil");
  assert.equal(mediumFromFileName("Creek-silts.xlsx"), "stream sediment");
  assert.equal(mediumFromFileName("Talus_fines_A.csv"), "talus fines");
  assert.equal(mediumFromFileName("samples_2024.csv"), null, "a name that says nothing decides nothing");
  assert.equal(mediumFromFileName(""), null);
  assert.equal(mediumFromFileName(undefined), null);
});

test("#4152 a type column cut at ten letters (Sample_Typ) is the medium column; its words decide the fallback", () => {
  const headers = ["Sample_ID", "x_UTM9", "Sample_Typ", "Cu_ppm"];
  assert.equal(guessColumn(headers, aliases), "Sample_Typ");
  const col = ["outcrop", "", "", "outcrop", "", ""];
  assert.equal(commonestMedium(col, MEDIA), "rock chip", "30 'outcrop' of 199 with the rest blank: still rock");
  assert.equal(mediumRead("float", MEDIA), "rock chip");
  assert.equal(mediumRead("subcrop", MEDIA), null, "an unread word is still said by the notice, not guessed");
});

test("#4152 the dialog opens on the column's medium, else the file name's, else soil", () => {
  const src = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  assert.match(src, /defaultMedium: \(mapping\.medium && commonestMedium\(data\.map\(\(r\) => r\[mapping\.medium\]\), SURFACE_MEDIA\)\) \|\| mediumFromFileName\(file\?\.name\) \|\| "soil"/);
  assert.match(src, /"sample_typ", "samp_typ", "type"\]/);
});
