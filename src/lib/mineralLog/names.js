// TASKS.csv #5677, #5775 — what a mineral log (average.js) is called and how it is known: here, and not in average.js, because the 3D view reads it at startup. Pure.
import { fieldNames, fieldOf, isTable, rowAt, rowCount } from "../layerColumns.js";
import { rowsRefOf } from "../tableFields.js";

export const UNIT = " (% of readings)", OTHER = "Other minerals", NO_MINERAL = "No mineral", LAYER = "Mineral log: "; // LAYER: how a layer's name starts (project data: English)
export const fieldFor = (name) => name + UNIT;
export const nameOfField = (f) => String(f).slice(0, -UNIT.length);
// the averaged fields of a layer's rows, as the file listed them (Other minerals and No mineral last); [] when the layer is no mineral log
export const mineralFields = (row) => Object.keys(row || {}).filter((k) => k.endsWith(UNIT));
export const isMineralLog = (row) => !!row && fieldFor(NO_MINERAL) in row;
export const isMineralLayer = (layer) => { const rows = rowsRefOf(layer); return rowCount(rows) > 0 && (isTable(rows) ? fieldNames(rows).includes(fieldFor(NO_MINERAL)) : isMineralLog(rowAt(rows, 0))); };
// every mineral some length of the layer has a field for, sorted: the holes of a log may have been read with other minerals ticked
export const mineralNames = (rows) => fieldNames(rows).filter((k) => k.endsWith(UNIT)).map(nameOfField).filter((n) => n !== OTHER && n !== NO_MINERAL).sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));

// TASKS.csv #5775 — in the 3D view: just over the lithology tube (2.2 m; 2.55 also clears its 16 sides with 6), and only where a mineral is recorded, so the rock
// shows elsewhere. Coloured by one of its numbers every length is drawn: a measured 0 is not a gap.
export const LOG_RADIUS = 2.55, LOG_OVER = LOG_RADIUS / 2.2;
export const drawsAll = (style) => !!style?.colourBy && style.colourBy !== "value";
export const notDrawn = (style, row) => !drawsAll(style) && row.value === NO_MINERAL;

// what a mineral log says where it draws nothing: -> "none" (read, no mineral), "gap" (no reading), or null: a length is drawn there, or the log is not in this hole
const byHole = new WeakMap(); // rows -> Map(hole -> row indices)
export function logGapAt(layer, holeId, md) {
  const rows = rowsRefOf(layer);
  if (!rows || !(md >= 0)) return null;
  let m = byHole.get(rows);
  if (!m) { m = new Map(); const h = fieldOf(rows, "hole_id"); for (let i = 0; i < rowCount(rows); i++) { const k = String(h(i)), a = m.get(k); if (a) a.push(i); else m.set(k, [i]); } byHole.set(rows, m); }
  const list = m.get(String(holeId));
  if (!list) return null;
  const from = fieldOf(rows, "from"), to = fieldOf(rows, "to"), i = list.find((k) => md >= from(k) && md < to(k));
  return i === undefined ? { kind: "gap" } : fieldOf(rows, "value")(i) === NO_MINERAL ? { kind: "none", row: rowAt(rows, i) } : null;
}
