// TASKS.csv #5285 (usability phase 3 sweep, side 3) — the Import and Surface Geology errors in the standard shape (#5214 step 3, docs/convert-dialogs-and-errors.md):
// what happened, what was affected, what to do, and the file / raw message behind More. Never a bare "file: e.message".
import test from "node:test";
import assert from "node:assert/strict";
import { noticeLevel, noticeText } from "../src/lib/notices.js";
import { readFailure } from "../src/lib/importErrors.js";
import { detailsText } from "../src/lib/noticeDetails.js";
import { importOmfFile } from "../src/modules/viewer/omfImport.js";
import { readSrc, localeMissing } from "./helpers/stepSplit.mjs";

const moreText = (n) => detailsText(n.more.props.children.props.details); // describeError carries its details as a lazy element (#5214)

test("#5285 readFailure: one file — what happened, what was affected, what to do; the file and the raw message behind More", () => {
  const n = readFailure([{ file: { name: "faults.dxf" }, error: new Error("bad group code at line 41") }]);
  assert.equal(noticeLevel(n), "error");
  assert.equal(noticeText(n), "Couldn't read faults.dxf. Nothing was imported. Check the file and try again.");
  assert.ok(moreText(n).includes("File: faults.dxf") && moreText(n).includes("Message: bad group code at line 41"));
  assert.ok(!noticeText(n).includes("bad group code"), "the raw message is not in the line");
});

test("#5285 readFailure: several files name each file with its own message; a long list is cut; a string error works", () => {
  const n = readFailure([{ file: "a.zip", error: new Error("no .shp") }, { file: { name: "b.tab" }, error: "truncated" }], { affected: null });
  assert.equal(noticeText(n), "Couldn't read a.zip, b.tab. Check the file and try again.");
  assert.ok(moreText(n).includes("a.zip: no .shp") && moreText(n).includes("b.tab: truncated"));
  const many = readFailure(Array.from({ length: 8 }, (_, i) => ({ file: `f${i}.shp`, error: new Error("x") })));
  assert.ok(noticeText(many).includes("f0.shp, f1.shp, f2.shp … +5") && !noticeText(many).includes("f7.shp"));
});

test("#5285 an OMF that cannot be read is a standard error (the message behind More), and nothing is added", async () => {
  const notices = [];
  const r = await importOmfFile({ name: "bad.omf", size: 1000, arrayBuffer: async () => new ArrayBuffer(8) }, {
    project: { crsSet: true }, addOmfObject() { assert.fail("nothing is added"); }, addVoxelModel() { assert.fail("nothing is added"); },
    setNotices: (fn) => notices.splice(0, notices.length, ...fn(notices)), confirm: async () => true, read: async () => { throw new Error("not an OMF container"); },
  });
  assert.equal(r.added, 0);
  const e = notices.find((n) => noticeLevel(n) === "error");
  assert.ok(e && noticeText(e).startsWith("Couldn't read bad.omf.") && moreText(e).includes("Message: not an OMF container") && !noticeText(e).includes("not an OMF container"));
});

test("#5285 the Import error paths no longer show a bare file: e.message", () => {
  const p = readSrc("src/modules/viewer/importPipelineImpl.js");
  assert.ok(!p.includes("errorNotice(`${file.name}: ${err.message}`)"), "raster / Surpac string");
  assert.ok(!p.includes("couldn't read GOCAD ({message})") && !p.includes("couldn't read DXF ({message})") && !p.includes("could not read the workbook ({message})") && !p.includes("couldn't read the GOCAD Voxet ({message})"));
  assert.ok(!p.includes('"{fileName}: local grid — {message} Nothing was imported."') && !p.includes("Couldn't load the sample project: {message}"));
  assert.ok((p.match(/readFailure\(/g) || []).length >= 7, "the read errors go through readFailure");
  assert.ok(p.includes("describeError({") && p.includes('tr("Couldn\'t use the local grid.")'), "the local-grid fit error keeps the dialog and says what to do");
  assert.ok(!readSrc("src/modules/viewer/importSolid.js").includes("couldn't import as a solid ({v})"));
  assert.ok(!readSrc("src/modules/viewer/omfImport.js").includes("couldn't read the OMF ({message})"));
});

test("#5285 the new words are in every language", () => {
  assert.deepEqual(localeMissing(["Nothing was imported.", "Couldn't use the local grid.", "Check the control points.", "Couldn't read {name}.", "Check the file and try again."]), []);
});

test("#5285 Surface Geology: a map file that cannot be read is said once in the standard shape, the messages behind More", () => {
  const s = readSrc("src/components/SurfaceMappingPanel.jsx");
  for (const bad of ["failed.push(`${f.name}: ${err.message}`)", "failed.push(`${g.name}.TAB: ${err.message}`)", "failed.push(`${g.name}.MIF: ${err.message}`)", "failed.push(`${b}.shp: ${err.message}`)", 'tr("Export failed: {message}"', 'tr("Macrostrat: {message}"', 'tr("{name} could not be read as a workbook: {why}"']) assert.ok(!s.includes(bad), bad);
  assert.ok(s.includes("else { const n = readFailure([{ file: tabFile, error: err }])"), "a MapInfo point table that cannot be parsed");
  assert.ok((s.match(/readErrs\.push\(/g) || []).length === 4 && s.includes("readFailure(readErrs, { affected: null })"), "other files may have gone in: no 'nothing was imported'");
  assert.ok(s.includes("{m.more && <details data-more-fold="), "the message box draws the details behind More");
  assert.ok(s.includes("{ guide: true }") && s.includes("if (err.guide) setStructMsg"), "our own 'select the .MID too' guidance stays in the line");
  assert.deepEqual(localeMissing(["Couldn't export {name}.", "Couldn't apply the time scale.", "More"]), []);
});

test("#5285 Import dialog: the QC columns (Assay import) are under Fine-tune and count what was mapped when closed", () => {
  const a = readSrc("src/components/AssayImportModal.jsx");
  assert.ok(a.includes('import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"') && a.includes("const changes = changedOf(qcRows.map(") && /<AdvancedFold [^\n]*changes=\{changes\}/.test(a));
  assert.ok(!a.includes("open={QC_COLUMN_KEYS.some"), "no hidden fold that opens by itself");
  assert.ok(a.includes('tr("Fine-tune… (sample type, parent sample, CRM name, certificate)")'), "the closed fold names what it holds");
});

test("#5285 Surface Geology dialog: the Geology map's Source CRS is an Advanced slot that says when it was set", () => {
  const s = readSrc("src/components/SurfaceMappingPanel.jsx");
  // since #5779 the closed line says the CRS itself: "File CRS: from the file", or the one that was set
  assert.ok(s.includes('<MoreFold data-fine-tune="geomap" style={{ marginBottom: 0 }} summary={tr("File CRS: {v}", { v: fileCrs })}>') && s.includes('!mapSourceEpsg ? tr("from the file")'));
});
