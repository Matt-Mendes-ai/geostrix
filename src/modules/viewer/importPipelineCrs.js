// TASKS.csv #615 — a table's coordinates in a project whose coordinate system was never chosen: the project CRS window, with what the file itself says of it (its column
// names, its rows' own grid name, a local mine grid). Moved here from the collar import for the surface samples and the outcrop structures (#6031), which kept numbers in
// silence: samples when one row could be a latitude / longitude (a 0, 0 row, a small grid answered "Metres"), structures always.
import { requestProjectCrs } from "../../lib/projectCrsRequest.js";
import { t as tr } from "../../lib/i18n.js";

// { file: its name; headers, rows; x, y: the coordinate columns; what: "collars", else the window says points; points: the [{ x, y }] that come in, when not every row does }
// -> the EPSG chosen (already the project's), null: later, or a local grid; undefined: another project is shown, do nothing
export async function askCrsForRows({ file, headers, rows, x, y, what = "points", points = null }) {
  const read = (v) => parseFloat(String(v).replace(",", "."));
  const pts = points || (x && y ? (rows || []).map((r) => ({ x: read(r[x]), y: read(r[y]) })).filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y)) : null);
  const { epsgFromColumns, gridFrameFromRows, smallGridCoordinates, crsFamilyFromColumns } = await import("../../lib/crsFromColumns.js"); // #1345 — the headers may name it
  const hdrs = headers || Object.keys((rows || [])[0] || {});
  // TASKS.csv #2155 / #2156 / #2181 — or the rows' own grid name (GRIDNAME = MGA94_51), a local grid, frames mixed in one file, eastings no zone has
  const frame = gridFrameFromRows(hdrs, rows), small = smallGridCoordinates(pts);
  // TASKS.csv #2495 — the MAPPED coordinate columns named after a grid family (MGA_E / MGA_N): its zones, each with where the points land
  // (one code when the header names the zone and datum, MGA94_50_E: chosen like a named CRS)
  const byCols = crsFamilyFromColumns([x, y].filter(Boolean)), family = byCols || frame?.family || null; // frame: #5996 — "MGA55" in the rows
  const byHeader = epsgFromColumns(hdrs) || (family?.codes.length === 1 ? family.codes[0] : null), named = byHeader || frame?.epsg || null;
  const zones = !named && family && !frame?.local && !small ? family : null; // not over a local grid's own warning
  const fr = (g) => tr("{name}: {n} row(s)", { name: g.name, n: g.rows });
  const warn = [
    frame?.mixed ? tr("Import each group as its own file: the {col} column names more than one coordinate system ({list}).", { col: frame.cols.join(" / "), list: frame.groups.slice(0, 4).map(fr).join(", ") }) : "",
    !frame?.mixed && frame?.local ? tr("The {col} column names a local grid ({name}), not a map projection: no CRS here places it on the map.", { col: frame.cols.join(" / "), name: frame.groups[0].name }) : "",
    small && !frame?.local ? tr("{n} of {of} points have eastings {x0}–{x1} and northings {y0}–{y1}, which no UTM / MGA zone has: they look like a local mine grid.", { n: small.n, of: small.of, x0: Math.round(small.x[0]).toLocaleString(), x1: Math.round(small.x[1]).toLocaleString(), y0: Math.round(small.y[0]).toLocaleString(), y1: Math.round(small.y[1]).toLocaleString() }) : "",
  ].filter(Boolean).join(" ");
  return requestProjectCrs((named
    ? (byHeader ? tr("{file}: check EPSG:{code} on the map, then use it: the column names give it. No conversion is made.", { file, code: named })
      : tr("{file}: the {col} column says {name} (EPSG:{code}), chosen below. Check it on the map, then use it. They are placed as they are, with no conversion.", { file, col: frame.cols.join(" / "), name: frame.groups[0].name, code: named }))
    : zones?.zone ? tr("{file}: {col} says {name}.", { file, col: (byCols || frame).cols.join(" / "), name: `${zones.grid} ${zones.zone}` }) // #5996
    : zones ? tr("{file}: pick the zone where these points land: the {cols} column names say {grid}, but not which zone. No conversion is made.", { file, cols: zones.cols.join(" / "), grid: zones.grid }) // #2495
    : tr("{file}: which coordinate system are these coordinates in? No conversion is made.", { file })) + (warn ? ` ${warn}` : ""), pts, named, { family: zones, what });
}
// TASKS.csv #6031 — the same question for point surveys, terrain from points and block models: only in a project with no CRS and no mine grid. Files dropped together ask one at a
// time, and the CRS chosen for the first serves the next. project: () => the one shown now; gone: () => true once the file's own project is not
// -> the EPSG chosen; null: nothing to ask, later, or a local grid; undefined: another project was shown while it was asked, do nothing
// is any of these numbers a place on a map? Not when all could be degrees; `x`, `y`: how far from 0, 0 a file's own distances may reach
export const isPlace = (points, x = 180, y = 90) => points.some((p) => Math.abs(p.x) > x || Math.abs(p.y) > y);
let turn = Promise.resolve();
// TASKS.csv #6051 — once for the files picked together: "later" for one is "later" for the others. pick: any object that stands for them; pickedTogether(files) says it of
// files that go their own ways (one drop's solids, grids and lines), read back from each File
const putOff = new WeakSet(), picks = new WeakMap();
export const pickedTogether = (files) => { const pick = {}; for (const f of files) picks.set(f, pick); };
export const pickOf = (file) => picks.get(file) || null;
export function askCrsIfUnset(project, { gone = null, pick = null, ...file }) {
  const unset = () => project()?.crsSet === false && !project()?.localGrid;
  const mine = turn.then(async () => {
    if (gone?.(true) || !unset() || (pick && putOff.has(pick))) return null; // gone: its rows go into its own project as before (#5487), never asked about over another
    const a = await askCrsForRows(file);
    if (a === undefined) return undefined;
    if (!a && pick) putOff.add(pick);
    for (let i = 0; i < (a ? 50 : 3) && unset(); i++) await new Promise((r) => setTimeout(r, 10)); // the store shows the answer a render later
    return Number(a) || null;
  });
  turn = mine.catch(() => null);
  return mine;
}
// TASKS.csv #6051 — for a file that states no CRS, from the coordinates read in it ([{ x, y }]); nothing is asked when they could all be degrees
export const askCrsOfPoints = (project, { points, ...file }) => (points?.length && isPlace(points) ? askCrsIfUnset(project, { headers: [], rows: [], points, ...file }) : Promise.resolve(null));
export const boxCorners = ([x0, y0, x1, y1]) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }];
// the four corners in plan, for the window's "where would they be"; null with nothing in it: of a block model's cells ([{ x, y, dx, dy }]),
export const cellCornersXY = (cells) => importCornersXY({ voxelModels: [{ cells }] });
// or of all an OMF or .geoh5 holds: its points, lines and surfaces (flat x, y, z from their origin) and its block models
export function importCornersXY({ omfObjects = [], voxelModels = [] }) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const take = (x, y, hx, hy) => { if (x - hx < x0) x0 = x - hx; if (x + hx > x1) x1 = x + hx; if (y - hy < y0) y0 = y - hy; if (y + hy > y1) y1 = y + hy; };
  for (const o of omfObjects) { const v = o.vertices || [], [ox = 0, oy = 0] = o.origin || []; for (let i = 0; i + 1 < v.length; i += 3) take(v[i] + ox, v[i + 1] + oy, 0, 0); }
  for (const m of voxelModels) for (const c of m.cells || []) take(c.x, c.y, c.dx / 2, c.dy / 2);
  return x1 >= x0 && y1 >= y0 ? [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x0, y: y1 }, { x: x1, y: y1 }] : null;
}
