// TASKS.csv #5304 (found while drawing it, 2026-12-27) — a file with its own CRS on a project that works on a local mine grid (#2180). Point surveys,
// terrain from points, lidar and GeoTIFFs took the "CRS never chosen" way (#4160) there: the file's CRS became the project's, which ends the
// local grid and its tie (store setEpsg) while the holes stayed at their grid numbers. The collars' rule (#2288) for them too: through the tie into
// the grid; with no tie the file's numbers are kept and it is said; the grid is never replaced by a file.
import { tieOf, fileToLocal } from "./localGridTie.js";
import { tieReaches, noReachNote } from "./rasterTie.js";
import { getProj4Def } from "./reproject.js";
import { onLocalGrid } from "./projectTarget.js";
import { t as tr } from "./i18n.js";

// the collars' two sentences (one copy, importPipelineImpl.js takes them from here)
export const throughTieNote = (moved, tieEpsg, failed = 0) => {
  const note = " " + tr("On import: {moved} row(s) brought into the local grid through its tie to EPSG:{tie}{v}.", { moved, tie: tieEpsg, v: failed ? tr("; {failed} could not be placed and kept their numbers", { failed }) : "" });
  return note;
};
export const untiedNote = (kept) => {
  const note = " " + tr("Tie the mine grid to a CRS (Maps > Project CRS) to convert such files: this one declares a CRS, so its {kept} row(s) kept their numbers.", { kept });
  return note;
};

// null when the project is not on a local grid or the file states no CRS (the caller's own way then), else
// { place(x, y) -> { x, y } | null (it cannot be placed), or null = keep the file's numbers; note(n rows) -> the sentence for the message }
export async function gridPlacer(project, srcEpsg) {
  const src = Number(srcEpsg);
  if (!onLocalGrid(project) || !(src > 0)) return null;
  const tie = tieOf(project);
  if (!tie) return { place: null, note: untiedNote };
  await Promise.all([getProj4Def(src), getProj4Def(Number(tie.epsg))]); // registry codes load on demand (#834)
  if (!tieReaches(tie, src)) return { place: null, note: () => " " + noReachNote(src, tie.epsg) };
  return { place: (x, y) => fileToLocal(tie, x, y, src), note: (n) => throughTieNote(n, tie.epsg) };
}

// rows with x, y -> { rows, note } | null as above; a row that cannot be placed is left out, and counted. total: the files of one batch share it,
// so the last note counts them all
export async function rowsOntoGrid(project, rows, srcEpsg, total = { n: 0, out: 0 }) {
  const g = await gridPlacer(project, srcEpsg);
  if (!g) return null;
  if (!g.place) { total.n += rows.length; return { rows, note: g.note(total.n) }; }
  const placed = [];
  for (const r of rows) { const p = g.place(r.x, r.y); if (p) placed.push({ ...r, x: p.x, y: p.y }); }
  total.n += placed.length; total.out += rows.length - placed.length;
  return { rows: placed, note: g.note(total.n) + (total.out ? tr(" Left out {n} reading(s) that could not be placed.", { n: total.out.toLocaleString() }) : "") };
}
