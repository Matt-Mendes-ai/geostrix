import { localStamp } from "./localDate.js"; // TASKS.csv #5871
// TASKS.csv #404 — parameter stamps for tabular outputs (intercepts, composites, block models), the
// JORC Table 1 / NI 43-101 audit-trail point: a CSV of intercepts or composites that does not say which
// cutoff, dilution, minimum length, below-detection rule, cap and QAQC handling produced it cannot be
// reproduced or checked later. Grade shells and meshes already do this (meshExport.js provenanceLines);
// this is the CSV counterpart. Lines go at the top of the file prefixed with "# " — GeoStrix's own CSV
// importers skip them (Papa comments: "#"), and most CSV readers either do the same or show them as
// leading rows that are easy to delete.

export const NOT_A_RESOURCE = "GeoStrix exploration output — not a Mineral Resource estimate; must not be reported publicly as one under NI 43-101 or JORC.";

// How assay values were read at import (geochem.js readAssayCell / parseAssayValue), which every
// downstream grade depends on.
export const ASSAY_READING_RULES = "Assay reading: '<x' (below detection) = x/2; '>x' (over-range) = x, a minimum; negative codes -0.005 style = half the absolute value unless chosen otherwise at import, <= -99 = not assayed.";

// TASKS.csv #2195 (review #2174, WA gold) — every Geochem CSV stamped 'Project CRS: EPSG:3156' (the placeholder) while the status bar said
// 'CRS: not set'. The CRS to stamp for a project: its code once chosen, else "unset" (stamped as not set, never as a code).
export const stampEpsg = (project) => (project?.crsSet === false ? "unset" : project?.epsg ?? null);
// TASKS.csv #5304 — a CRS by its code, or a local grid by its own text (lib/projectTarget.js blockFrame)
export const crsText = (epsg) => (Number(epsg) ? `EPSG:${epsg}` : String(epsg ?? "?"));
export function stampLines({ tool, version, epsg, params = [] }) {
  return [
    NOT_A_RESOURCE,
    `Tool: ${tool}${version ? ` | GeoStrix ${version}` : ""} | generated ${localStamp()}`,
    ...(epsg === "unset" ? ["Project CRS: not set (the coordinates are the project's own numbers, with no real-world reference)"] : epsg ? [`Project CRS: ${crsText(epsg)}`] : []), // unset: #2195
    ...params.filter(Boolean),
  ];
}

export function withStamp(csvText, lines) {
  return `${lines.map((l) => `# ${String(l).replace(/\r?\n/g, " ")}`).join("\n")}\n${csvText}`;
}

// TASKS.csv #1061 (review #1016, Micromine user) — the stamp BESIDE the table instead of above it: Micromine, Datamine and
// Vulcan do not skip "#" lines, and their number changed with the parameters (15 for one block model), so the "start at
// line N" import setting had to be worked out again for every file. -> [{ name, text }] for buildZip: the clean CSV and
// <base>_provenance.txt with the same lines.
export function stampBeside(csvText, lines, base) {
  return [{ name: `${base}.csv`, text: csvText }, { name: `${base}_provenance.txt`, text: `${lines.map((l) => String(l).replace(/\r?\n/g, " ")).join("\r\n")}\r\n` }];
}
// "auto" -> beside for Micromine column names, in the file otherwise
export const stampPlacement = (choice, names) => (choice === "inline" || choice === "beside" ? choice : names === "micromine" ? "beside" : "inline");
