// TASKS.csv #5217 B4b — Geochem's error messages: what happened and what it touched, then a step that works, the rest behind More.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { detailsText } from "../src/lib/noticeDetails.js";
import { mergeAssayRows } from "../src/lib/geochem.js";

const lib = () => import("../src/lib/geochemErrors.js");
const moreText = (n) => (n?.more?.props?.children?.props?.details ? detailsText(n.more.props.children.props.details) : "");
const said = (n, line) => { assert.equal(noticeLevel(n), "error"); assert.equal(noticeText(n), line); return moreText(n); };

test("certificates: not one, cut short, and columns in a unit that is not read", async () => {
  const { certificateSkipped, certificateShort, unitNotRead } = await lib();
  assert.match(said(certificateSkipped(["a.csv", "b.csv"]), "Not a lab certificate, skipped: a.csv, b.csv. Use the lab's CSV as issued; re-saving may have changed it."), /- Finalized.*SAMPLE.*DESCRIPTION/);
  said(certificateShort("c.csv: 3 of 9 samples read."), "c.csv: 3 of 9 samples read. The file may be incomplete; use the lab's original.");
  assert.match(said(unitNotRead(["Au oz/t"], ["c.csv"]), "Au oz/t not checked or filled: unit not read. Ask the lab for them in ppm or %."), /c\.csv/);
});

test("no certificate sample matches: only the steps that apply", async () => {
  const { noSampleMatch } = await lib();
  const base = { files: ["c.csv"], read: 4, unmatched: ["S1", "S2", "S1"] };
  const what = "No sample in c.csv matches a loaded assay.";
  const surface = "For surface samples, use Surface QAQC.";
  const noId = "For drill samples with no ID: if you have them one row per sample, remove their file under Imported files & elements, then import that with Sample ID set.";
  const more = said(noSampleMatch({ ...base, surface: false, noId: 0 }), `${what} Check this certificate is for these assays.`);
  assert.match(more, /Samples: S1, S2\n/); // #4195: each id once
  assert.match(more, /Certificate samples read: 4\./);
  said(noSampleMatch({ ...base, surface: true, noId: 0 }), `${what} ${surface}`);
  assert.match(said(noSampleMatch({ ...base, surface: false, noId: 12 }), `${what} ${noId}`), /Assay rows with no sample ID: 12\./);
  said(noSampleMatch({ ...base, surface: true, noId: 12 }), `${what} ${surface} ${noId}`);
});

test("over 100 %: the line does not offer the project's unit, which would skip the check", async () => {
  const { over100 } = await lib();
  const n = over100({ file: "d.csv", list: "Cu_pct (2 value(s), up to 40,000 %)", units: ["ppm"] });
  const more = said(n, "d.csv not imported: Cu_pct (2 value(s), up to 40,000 %) would be over 100 %. Set each to the file's own unit, or check those values.");
  assert.match(more, /The project has them in ppm\./);
  assert.ok(!noticeText(n).includes("ppm"));
});

test("cells not read: drill files are imported again, surface files after Undo, every cell behind More", async () => {
  const { cellsNotRead } = await lib();
  const rows = [1, 2, 3, 4].map((i) => ({ hole_id: "H1", from: i, to: i + 1, notRead: { Au: "NSS" } }));
  const first = '4 cell(s) not read (not a number): H1 1-2 Au "NSS", H1 2-3 Au "NSS", H1 3-4 Au "NSS", ….';
  assert.match(said(cellsNotRead(rows, "d.csv"), `${first} If they should be numbers, correct them in d.csv and import it again.`), /H1 4-5 Au "NSS"/);
  said(cellsNotRead(rows, "s.csv", { surface: true }), `${first} If they should be numbers, undo, correct them in s.csv, then import it again.`);
  assert.equal(cellsNotRead([{ values: { Au: 1 } }], "d.csv"), null);
});

test("a drill file imported again updates its rows, which is why that step is safe", () => {
  const row = (au) => ({ hole_id: "H1", from: 0, to: 1, values: au == null ? {} : { Au: au }, source: "assay", ...(au == null ? { notRead: { Au: "1,0x" } } : {}) });
  const r = mergeAssayRows([row(null)], [row(2)]);
  assert.equal(r.rows.length, 1);
  assert.equal(r.rows[0].values.Au, 2);
  assert.equal(r.rows[0].notRead, undefined);
});

test("a dropped file, a method without its elements, and a box with too few samples", async () => {
  const { dropRefused, missingElements, boxNotFitted } = await lib();
  said(dropRefused(["x.pdf"]), "Not imported: x.pdf. Drop .csv, .xlsx, shapefile, GeoPackage or KML.");
  said(dropRefused([]), "Drop .csv, .xlsx, shapefile, GeoPackage or KML.");
  said(missingElements("Jensen", ["Al", "Fe"]), "Jensen: the drill assays have no Al, Fe. Import an assay file with them ticked, for the same intervals.");
  assert.match(said(boxNotFitted("Box plot", 1, ["SER"]), "Least-altered box not fitted: it needs 5 usable samples, SER has 1. Open Box plot again and choose more codes, or a protolith."), /Na, K, Mg, Ca and Fe/);
  said(boxNotFitted("Box plot", 0, []), "Least-altered box not fitted: it needs 5 usable samples, — has 0. Open Box plot again and choose more codes, or a protolith.");
});

test("Geochem keeps only its three plain lines", () => {
  const src = fs.readFileSync(new URL("../src/modules/GeochemModule.jsx", import.meta.url), "utf8");
  const plain = [...src.matchAll(/errorNotice\(tr\("([^"]+)"\)\)/g)].map((m) => m[1]);
  assert.deepEqual(plain, ["Map hole ID, from, and to columns.", "Tick or add at least one element to import.", "Map the X and Y columns."]);
  assert.equal(src.match(/errorNotice\(/g).length, 3);
});
