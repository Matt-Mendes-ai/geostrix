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

export const leftOutNote = (n) => (n ? tr(" Left out {n} reading(s) that could not be placed.", { n: n.toLocaleString() }) : "");
// a file in degrees has no use without the tie (a sounding's place, a path in metres)
export const untiedPlace = () => tr("Tie the mine grid to a CRS first (Maps > Project CRS).");
// a terrain file with a CRS on a grid with no tie (TASKS.csv #5902)
export const untiedTerrainNote = (src) => `${tr("It kept its EPSG:{src} numbers.", { src })} ${untiedPlace()}`;

// TASKS.csv #5903 — points whose every X and Y could be degrees, on a local grid: small grid numbers look the same, so it is asked as a survey's columns are
// (#5611); columns named longitude and latitude say it. x, y: the columns' names. -> true (degrees) | false | null (dismissed)
export async function gridPointsInDegrees(project, { name, x = "", y = "" }, ask) {
  if (!onLocalGrid(project)) return true;
  if (!(/lon/i.test(x) && /lat/i.test(y))) {
    const a = await ask(`${name}: ${tr("x / y look like degrees, not metres.")}`, [{ label: "WGS 84", value: "wgs84" }, { label: tr("Metres"), value: "metres" }]);
    if (a == null) return null;
    if (a !== "wgs84") return false;
  }
  if (!tieOf(project)) throw Object.assign(new Error(untiedPlace()), { said: true });
  return true;
}

// null when the project is not on a local grid or the file states no CRS (the caller's own way then), else
// { place(x, y) -> { x, y } | null (it cannot be placed), or null = keep the file's numbers; note(n rows) -> the sentence for the message }
export async function gridPlacer(project, srcEpsg) {
  const src = Number(srcEpsg);
  if (!onLocalGrid(project) || !(src > 0)) return null;
  const tie = tieOf(project);
  if (!tie) return { place: null, note: untiedNote };
  await Promise.all([getProj4Def(src), getProj4Def(Number(tie.epsg))]); // registry codes load on demand (#834)
  if (!tieReaches(tie, src)) return { place: null, note: () => " " + noReachNote(src, tie.epsg) };
  // a blank coordinate is a row that cannot be placed: the projection throws on it, which stopped the whole file
  return { place: (x, y) => (Number.isFinite(x) && Number.isFinite(y) ? fileToLocal(tie, x, y, src) : null), note: (n) => throughTieNote(n, tie.epsg) };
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
  return { rows: placed, note: g.note(total.n) + leftOutNote(total.out) };
}

// stations as two arrays -> { xy: [[x, y]] in the same order (NaN where one cannot be placed), placed (false: the numbers were kept), note } | null
export async function xyOntoGrid(project, xs, ys, srcEpsg) {
  const g = await gridPlacer(project, srcEpsg);
  if (!g) return null;
  const xy = Array.from(xs, (x, k) => { const p = g.place ? g.place(x, ys[k]) : { x, y: ys[k] }; return p ? [p.x, p.y] : [NaN, NaN]; });
  const out = g.place ? xy.filter((p) => !Number.isFinite(p[0])).length : 0;
  return { xy, placed: !!g.place, note: g.note(xy.length - out) + leftOutNote(out) };
}

// DC / IP station files ([{ lines: { [line]: [{ s, x, y, z }] }, epsg }], dcipStations.js) -> { files, note }: one with a CRS comes back on the grid with epsg
// null, so nothing converts it again
export async function stationFilesOntoGrid(project, read) {
  const files = [], totals = new Map(), notes = new Map(); // one count and one sentence per CRS
  for (const f of read) {
    if (!(await gridPlacer(project, f.epsg))) { files.push(f); continue; }
    if (!totals.has(f.epsg)) totals.set(f.epsg, { n: 0, out: 0 });
    const lines = {};
    for (const [k, list] of Object.entries(f.lines)) { const r = await rowsOntoGrid(project, list, f.epsg, totals.get(f.epsg)); lines[k] = r.rows; notes.set(f.epsg, r.note); }
    files.push({ ...f, lines, epsg: null });
  }
  return { files, note: [...notes.values()].join("") };
}
