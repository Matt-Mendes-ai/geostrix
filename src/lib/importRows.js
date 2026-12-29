// TASKS.csv #6033 — which rows of a table an import brings in. One rule per table, read by the import itself (viewer/importPipelineImpl.js, GeochemModule) and by the
// counts its window shows (the assay and surface-sample windows: importRowsGeochem.js): the button said "Import 8 rows" for a file whose second line of headings is left out (7), and the same with blank or refused rows. Pure.
import { num, TARGET_SCHEMAS, pickRankedCollarRows } from "./layersImport.js";
import { LAYER_META } from "./layers.js";
import { applyRowFilter, defaultRowFilter } from "./importRowFilter.js";
import { surveyIdsWithoutCollar } from "./surveyCollarCheck.js";
import { fillDownHoleIds, isBlankCode, numberedSiblings, normNumericInterval } from "./viewer/importHelpers.js";
import { recoveryColumns, recoveryPct } from "./recoveryCalc.js";
import { mineralPlan, mineralRows, sumRows, singleMineralRows } from "./perMineralColumns.js";
import { logChannelsFor, isLogTable, isNum, toNum, readingDepth, channelNoData, unitFromHeader, logRange } from "./downholeLogChannels.js";
import { perHoleJoinOf } from "./perHoleJoin.js";
import { zOptional } from "./collarElevation.js";

// why a row, as the import reads it, is left out (importHelpers' SKIP_REASONS); null: it comes in
export const collarOut = (r) => (!r.hole_id ? "no hole id" : !(Number.isFinite(r.x) && Number.isFinite(r.y)) ? "no coordinates" : null);
export const depthOut = (r) => (!r.hole_id ? "no hole id" : isNaN(r.depth) ? "no depth" : null); // a survey station, a downhole structure
export const stationRead = (r) => Number.isFinite(r.azimuth) && Number.isFinite(r.dip);
export const intervalOut = (r, numeric) => (!r.hole_id ? "no hole id" : isNaN(r.from) ? "no from" : numeric && isNaN(r.value) ? "no value" : !numeric && r.value == null ? "no code" : null);
export function customOut(r) {
  if (!r.hole_id) return "no hole id";
  if (isBlankCode(r.value)) return "no code";
  if (!Number.isFinite(r.depth) && !(Number.isFinite(r.from) && Number.isFinite(r.to))) return "no interval";
  return Number.isFinite(r.from) && Number.isFinite(r.to) && r.to < r.from ? "reversed" : null; // #3211
}

const text = (r, col) => String(r?.[col] ?? "").trim();
const count = (rows, keep) => { let n = 0; for (const r of rows) if (keep(r)) n++; return n; };

// the choices of the import window the count depends on: nothing else of it is read, so typing a layer's name does not count a big table again
const CHOICES = ["target", "mapping", "rowFilter", "keepBlankCodes", "dropUncollared", "recoveryCalcOff", "perRowEpsgCol", "mineralMode", "mineralCols", "mineralSum", "mineralColourBy", "mixedBelow", "logChannels", "logKeepNoData", "logRanges"];
const cache = new WeakMap(); // the file's rows -> { collars, by: Map(choices -> n) }
// the drillhole import window: the rows Import brings in; the rows the filter keeps while a column it needs is not chosen
export function rowsComing(modal, collars = []) {
  const rows = modal.allRows;
  if (!rows?.length) return modal.rowCount;
  const use = {}; for (const k of CHOICES) use[k] = modal[k];
  let c = cache.get(rows);
  if (!c || c.collars !== collars) cache.set(rows, (c = { collars, by: new Map() }));
  const key = JSON.stringify(use);
  if (!c.by.has(key)) c.by.set(key, coming(use, rows, modal.headers || Object.keys(rows[0]), modal.logTable, modal.rowCount, collars));
  return c.by.get(key);
}

function coming(d, allRows, headers, logTable, rowCount, collars) {
  const { target } = d, m = d.mapping || {};
  const filter = d.rowFilter !== undefined ? d.rowFilter : defaultRowFilter(headers, allRows, { qc: target !== "assays" });
  if (logTable && filter?.col) return rowCount; // its first rows stand here for a log that is read again on Import
  let rows = filter ? applyRowFilter(allRows, filter).rows : allRows;
  const all = logTable ? rowCount : rows.length, schema = TARGET_SCHEMAS[target];
  if (!schema || !m.hole_id) return all;

  const channels = logChannelsFor(target, headers, rows, m, d.logChannels);
  if (channels) return logRowsIn(logTable || rows, m, channels, d);
  if (logTable) return all;

  if (target === "collars") {
    if (!m.x || !m.y) return perHoleJoinOf(rows, m, collars)?.n ?? all;
    if (!m.z && !zOptional(target)) return all;
    const at = pickRankedCollarRows(rows, m.hole_id, headers).rows, ids = new Set();
    for (const r of at) { const c = { hole_id: text(r, m.hole_id), x: num(r[m.x]), y: num(r[m.y]) }; if (!collarOut(c)) ids.add(c.hole_id); }
    return ids.size;
  }
  if (target === "survey") {
    if (!m.depth || !m.azimuth || !m.dip) return all;
    const st = rows.map((r) => ({ hole_id: text(r, m.hole_id), depth: num(r[m.depth]), azimuth: num(r[m.azimuth]), dip: num(r[m.dip]) })).filter((r) => !depthOut(r));
    const gone = new Set(d.dropUncollared !== false ? surveyIdsWithoutCollar(st, collars)?.ids : []); // #3202
    return count(st, (r) => stationRead(r) && !gone.has(r.hole_id));
  }
  if (target === "structure") return m.depth ? count(rows, (r) => !depthOut({ hole_id: text(r, m.hole_id), depth: num(r[m.depth]) })) : all;

  // a table with a column per mineral or component: its rows are made from those columns (#3205, #3307)
  let value = m.value;
  const plan = mineralPlan(target, headers, rows, m, d);
  if (plan?.mode === "layers" && !(plan.composition && value && target !== "custom")) return count(rows, (r) => plan.cols.some((c) => mineralRows([r], m, c.col).rows.length) || (plan.sum.length > 0 && sumRows([r], m, plan.sum).rows.length > 0));
  if (plan?.mode === "single") { const made = singleMineralRows(rows, m, plan, plan.colourBy); rows = made.rows; value = made.mapping.value; }
  if (target === "custom") {
    if (!value) return all;
    return count(rows, (r) => !customOut({ hole_id: text(r, m.hole_id), value: r[value], from: m.from ? num(r[m.from]) : undefined, to: m.to ? num(r[m.to]) : undefined, depth: m.depth ? num(r[m.depth]) : undefined }));
  }
  if (!m.from && !m.depth) return all;
  const numeric = !!LAYER_META[target]?.numeric, rec = target === "recovery" && !value && !d.recoveryCalcOff ? recoveryColumns(headers) : null;
  if (!value && !rec) return all;
  const at = { ...m, value }, sib = numeric ? null : numberedSiblings(headers, value, m.extra);
  return count(fillDownHoleIds(rows, m).rows, (raw) => {
    if (numeric) { const r = normNumericInterval(raw, at, null); if (rec) r.value = recoveryPct(raw, rec, m); return !intervalOut(r, true); }
    const code = !isBlankCode(raw[value]) || d.keepBlankCodes || !!sib?.codes.some((c) => !isBlankCode(raw[c])); // #2182, #2493
    return !intervalOut({ hole_id: text(raw, m.hole_id), from: num(raw[m.from]), value: code ? "" : null }, false);
  });
}

// a downhole log's readings: those with a hole, a depth and a number kept in one ticked channel at least
function logRowsIn(src, mapping, channels, d) {
  const table = isLogTable(src) ? src : null, n = table ? table.n : src.length;
  const ch = channels.map((col) => ({ col, of: table?.channels[col], drop: d.logKeepNoData ? null : channelNoData(src, col, unitFromHeader(col))?.values, range: logRange(d.logRanges?.[col]) }));
  let k = 0;
  for (let i = 0; i < n; i++) {
    const r = table ? null : src[i];
    if (table ? table.holeIdx[i] < 0 || !Number.isFinite(table.depth[i]) : !text(r, mapping.hole_id) || !Number.isFinite(readingDepth(r, mapping))) continue;
    if (ch.some((c) => {
      const v = table ? (c.of ? c.of[i] : NaN) : isNum(r[c.col]) ? toNum(r[c.col]) : NaN;
      return !Number.isNaN(v) && !c.drop?.has(v) && !(c.range && (v < c.range.min || v > c.range.max));
    })) k++;
  }
  return k;
}
