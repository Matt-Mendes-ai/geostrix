// TASKS.csv #5217 B4b — Geochem's error messages in the standard shape (describeError.js): what happened and what it touched, then a step the user
// can do there, the rest behind More. Each step was checked against what it does to the data, so change one only with that check.
import { describeError } from "./describeError.js";
import { notReadNote, notReadCells } from "./assayCells.js";
import { t as tr } from "./i18n.js";

export const certificateSkipped = (files) => describeError({
  what: tr("Not a lab certificate, skipped: {files}.", { files: files.join(", ") }),
  next: tr("Use the lab's CSV as issued; re-saving may have changed it."),
  details: { message: tr('A certificate has a "<id> - Finalized" title and SAMPLE, DESCRIPTION rows.') },
});

export const certificateShort = (short) => describeError({ what: short, next: tr("The file may be incomplete; use the lab's original.") });

// never "edit the certificate": it is the QA/QC record
export const unitNotRead = (headers, files) => describeError({
  what: tr("{list} not checked or filled: unit not read.", { list: headers.join(", ") }),
  next: tr("Ask the lab for them in ppm or %."),
  details: { file: files.join(", ") },
});

// noId: drill rows with no sample id. Only a one-row-per-sample file has a Sample ID field, hence the condition; the file is removed first
// because importing it again with ids ADDS its standards and blanks a second time (their merge key changes).
export function noSampleMatch({ files, surface, noId, read, unmatched }) {
  return describeError({
    what: tr("No sample in {files} matches a loaded assay.", { files: files.join(", ") }),
    // written here, inside the call: the word count reads these as notice text
    next: [surface ? tr(" For surface samples, use Surface QAQC.").trim() : null /* #4158 (5) */, noId ? tr("For drill samples with no ID: if you have them one row per sample, remove their file under Imported files & elements, then import that with Sample ID set.") : null].filter(Boolean).join(" ")
      || tr("Check this certificate is for these assays."),
    details: { ids: [...new Set(unmatched.filter(Boolean))] /* #4195: a re-assayed id once */, message: [tr("Certificate samples read: {n}.", { n: read.toLocaleString() }), noId ? tr("Assay rows with no sample ID: {n}.", { n: noId.toLocaleString() }) : null].filter(Boolean).join(" ") },
  });
}

// the line must not name the project's unit: picking it in the dialog skips the over-100 % check (only a differing unit is converted and checked)
export const over100 = ({ file, list, units }) => describeError({
  what: tr("{file} not imported: {list} would be over 100 %.", { file, list }),
  next: tr("Set each to the file's own unit, or check those values."),
  details: { message: tr("The project has them in {units}.", { units: units.join(", ") }) },
});

// null when every cell was read. A drill file imported again updates its rows; surface samples with no id are ADDED again, hence Undo.
export function cellsNotRead(rows, file, { surface = false } = {}) {
  const what = notReadNote(rows);
  if (!what) return null;
  return describeError({
    what,
    next: surface ? tr("If they should be numbers, undo, correct them in {file}, then import it again.", { file }) : tr("If they should be numbers, correct them in {file} and import it again.", { file }),
    details: { rows: notReadCells(rows) },
  });
}

export const dropRefused = (names) => describeError({
  what: names.length ? tr("Not imported: {files}.", { files: names.join(", ") }) : null,
  next: tr("Drop .csv, .xlsx, shapefile, GeoPackage or KML."),
});

export const missingElements = (label, missing) => describeError({
  what: tr("{label}: the drill assays have no {missing}.", { label, missing: missing.join(", ") }),
  next: tr("Import an assay file with them ticked, for the same intervals."),
});

export const boxNotFitted = (label, n, codes) => describeError({
  what: tr("Least-altered box not fitted: it needs 5 usable samples, {codes} has {n}.", { codes: codes.join(", ") || "—", n }),
  next: tr("Open {label} again and choose more codes, or a protolith.", { label }),
  details: { message: tr("Usable: lab samples with Na, K, Mg, Ca and Fe.") },
});
