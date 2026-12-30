// TASKS.csv #1501 (review #1497, Lawyers) — a log table committed without the mapping dialog (a folder drop) kept only the one column
// its layer takes: Recovery % of the Geotech table, Mag Max, a structure's Width (cm) and Description, a vein's Dist %, Texture and
// Average Width were dropped, and the notice said nothing. The columns the layer does not take now travel as extra fields (the
// dialog's custom fields, which Identify lists), and a Geotech table with a Recovery % column fills the Recovery % layer too.

import { isDipMark } from "../dipSign.js"; // TASKS.csv #5739
import { isNullText } from "../nullText.js"; // TASKS.csv #4163
import { formationCompanion, namedLayers } from "../layersImport.js"; // TASKS.csv #5278; namedLayers: #5998
import { perMineralOffer, isNamedMineral, mineralPlan, singleMineralRows } from "../perMineralColumns.js"; // TASKS.csv #5998; the last two: #6080
import { num } from "../layersImport.js";
import { fillDownHoleIds, isBlankCode } from "./importHelpers.js";
import { LAYER_META } from "../layers.js";
import { layerOverlapOf } from "./layerOverlap.js";
const RESERVED = new Set(["hole_id", "from", "to", "depth", "value", "extra", "values", "id", "tip", "color", "dip", "azimuth", "alpha", "beta", "type", "x", "y", "z"]);
const FREE_TEXT = /desc|comment|note|remark|observ/i;

// TASKS.csv #5998 — the rows an interval or depth table can place: a second line of headings (descriptions, group names) has no number under From, so its words
// are no codes and make no number column a text one. The same array when every row is placed, or the table has no depths
export function placedRows(rows, mapping) {
  const at = mapping?.from || mapping?.depth;
  if (!at || !rows?.length) return rows;
  const ok = (r) => { const v = r?.[at]; return typeof v === "number" || (v != null && String(v).trim() !== "" && Number.isFinite(Number(String(v).trim().replace(",", ".")))); };
  return rows.every(ok) ? rows : rows.filter(ok);
}

// -> [{ column, name, type: "number" | "category" }] for every column the mapping leaves out that carries values: numbers when 90 %
// of the filled cells are numbers, else categories (up to maxDistinct values, or a description / comment column of any length).
export function autoExtraFields(headers, allRows, mapping, { maxDistinct = 100, exclude = [] } = {}) {
  const rows = placedRows(allRows, mapping); // #5998
  const used = new Set([...Object.values(mapping || {}).filter(Boolean), ...exclude]);
  const out = [];
  for (const h of headers || []) {
    if (!h || used.has(h) || String(h).startsWith("_")) continue;
    let filled = 0, numeric = 0;
    const distinct = new Set();
    for (const r of rows || []) {
      const v = r[h];
      if (v == null) continue;
      const t = String(v).trim(); // TASKS.csv #3544 (C2) — trimmed once (it was trimmed three times per cell: the test, num() and the set)
      if (t === "" || isNullText(t)) continue; // #4163: NULL / NA in a column of numbers is a blank
      filled++;
      if (Number.isFinite(Number(t.replace(",", ".")))) numeric++; // num(v), on the trimmed text
      if (distinct.size <= maxDistinct) distinct.add(t);
    }
    if (!filled) continue;
    const name = RESERVED.has(String(h).trim().toLowerCase()) ? `${h} (file)` : String(h);
    if (numeric >= filled * 0.9) out.push({ column: h, name, type: "number" });
    else if (distinct.size <= maxDistinct || FREE_TEXT.test(h)) out.push({ column: h, name, type: "category" });
  }
  return out;
}

// TASKS.csv #2187 (review #2174, WA gold) — a survey's method / instrument / surveyor column (SURVTYPE GYRO / REFLEX / COLLAR, SurveyBy)
// has no field and was dropped: it is kept as an extra field (Identify lists it) by default, the dialog's custom fields.
const SURVEY_METHOD = /^(surv(ey)?[\s_-]*(type|method|tool|by|instrument|company|contractor)|instrument|method|tool|survey[\s_-]*instrument)$/i;
export function surveyMethodFields(headers, rows) {
  return (headers || []).filter((h) => SURVEY_METHOD.test(String(h).trim()) && (rows || []).some((r) => String(r?.[h] ?? "").trim() !== ""))
    .map((h) => ({ column: h, name: String(h), type: "category" }));
}

// TASKS.csv #3525 (Fireweed rehearsal) — the same file gave two layers: dropped, a density table kept its method / low_recovery / comment columns as extra
// fields (autoExtraFields, above); through + Add layer > Specific gravity the dialog opened with none and said "3 column(s) were not imported". The dialog now
// opens with the same fields ticked (listed under Extra fields, each removable) for every layer a table can fill except collars (which keep their own
// attributes), surveys and mag-susc logs (their own pre-set, above) and a custom layer (the user chooses its columns).
const NO_AUTO_EXTRAS = new Set(["collars", "survey", "magsusc"]); // #4163: custom is no longer one: + Add CSV layer opens with the fields a drop keeps
// TASKS.csv #3544 (C2, the import queue) — a queued file was scanned twice: dialogExtraFields for the dialog's preset, then autoExtraFields again for
// the commit with one more column excluded (a companion layer's, a Geotech table's Recovery %). A column's entry does not depend on the others, so the
// commit's list is the dialog's less the excluded columns; a target the dialog presets nothing for (NO_AUTO_EXTRAS) is scanned here as before.
export function queueExtraFields(target, headers, rows, mapping, dialog, exclude = []) {
  if (!target || NO_AUTO_EXTRAS.has(target)) return autoExtraFields(headers, rows, mapping, { exclude });
  const drop = new Set(exclude.filter(Boolean));
  return (dialog?.customFields || []).filter((f) => !drop.has(f.column));
}
export function dialogExtraFields(target, headers, rows, mapping, exclude = []) {
  if (!target || NO_AUTO_EXTRAS.has(target)) return {};
  const customFields = autoExtraFields(headers, rows, mapping, { exclude });
  return customFields.length ? { customFields } : {};
}

// A second layer the same file fills: a Geotech (RQD %) table's recovery percentage column -> Recovery %. -> { target, column } or null
// TASKS.csv #5278 — and a Lithology table's Formation column -> Formation (a Formation table's Lithology column -> Lithology), when the file has values in it:
// pass the rows and the mapping for that
export function companionLayer(target, headers, rows = null, mapping = {}) {
  if (target === "litho" || target === "formation") { const c = formationCompanion(target, headers, rows, mapping); return c ? { target: c.as, column: c.column } : null; }
  if (target !== "geotech") return null;
  const col = (headers || []).find((h) => /recover/i.test(h) && /%|pct|percent/i.test(h));
  return col ? { target: "recovery", column: col } : null;
}

// TASKS.csv #5998 — a drill log with LITH CODE on 272 intervals and MagSus on 197 went in as susceptibility only. Every other layer the table fills, for the dialog to
// offer: Geotech's recovery and Lithology <-> Formation (above, which also go in with no dialog), then each built-in layer with a column of its own, then the
// minerals logged in per cent (two or more). -> [{ target, column, mapping, mineralCols?, known }]; known: companionLayer's
export function companionLayers(target, headers, allRows, mapping = {}) {
  if (!LAYER_META[target] || target === "structure") return [];
  const rows = placedRows(allRows, mapping), first = companionLayer(target, headers, rows, mapping), out = [];
  if (first) out.push({ ...first, mapping: { ...mapping, value: first.column }, known: true });
  if (!mapping.from || !mapping.to) return out;
  const used = { ...mapping, first: first?.column };
  for (const l of namedLayers(headers, rows, used)) if (l.as !== target && !out.some((c) => c.target === l.as)) out.push({ target: l.as, column: l.column, mapping: l.mapping, known: false });
  if (target !== "mnlgy" && !out.some((c) => c.target === "mnlgy")) {
    const at = { hole_id: mapping.hole_id, from: mapping.from, to: mapping.to, value: "" }, offer = perMineralOffer("mnlgy", headers, rows, at);
    const mineralCols = offer && !offer.composition ? offer.filter((c) => c.n > 0 && isNamedMineral(c.col)).map((c) => c.col) : [];
    if (mineralCols.length >= 2) out.push({ target: "mnlgy", column: mineralCols.join(", "), mapping: at, mineralCols, known: false });
  }
  return out;
}
// the columns those layers read
export const companionColumnsOf = (list) => (list || []).flatMap((c) => c.mineralCols || [c.column]);
// TASKS.csv #6080 — the layers that already hold this file's rows, from one file whatever its name (hole, From, To, value; its depths in feet too), so the same rows again are
// not ticked again. A corrected copy differs somewhere and stays ticked. -> [target]
const FEET = 0.3048, AT = 1e3;
export function companionsThere(list, { layers, rows } = {}) {
  return (list || []).filter((c) => {
    const files = new Map(); for (const r of layers?.[c.target] || []) { const f = files.get(r._src); if (f) f.push(r); else files.set(r._src, [r]); }
    if (!files.size) return false;
    const numeric = LAYER_META[c.target]?.numeric;
    let src = fillDownHoleIds(rows || [], c.mapping).rows, m = c.mapping;
    if (c.mineralCols) { const plan = mineralPlan("mnlgy", Object.keys(src[0] || {}), src, m, { mineralCols: c.mineralCols }); if (!plan || plan.mode !== "single") return false; ({ rows: src, mapping: m } = singleMineralRows(src, m, plan, plan.colourBy)); }
    const key = (hole, from, to, value, k) => `${hole}\u0001${Math.round(from * k * AT)}\u0001${Math.round(to * k * AT)}\u0001${value}`;
    const now = src.map((r) => ({ hole: String(r[m.hole_id] ?? "").trim(), from: num(r[m.from]), to: num(r[m.to]), value: numeric ? num(r[m.value]) : String(r[m.value] ?? "").trim(), extra: m.extra ? num(r[m.extra]) : undefined }))
      .filter((r) => r.hole && Number.isFinite(r.from) && (numeric ? Number.isFinite(r.value) : !isBlankCode(r.value)));
    const val = (v, extra) => (m.extra ? `${v} ${extra}` : v);
    return [...files.values()].some((had) => {
      if (!now.length || now.length !== had.length) return false;
      const count = new Map(); for (const r of had) { const k = key(r.hole_id, r.from, r.to, val(numeric ? r.value : r.as_logged ?? r.value, r.extra), 1); count.set(k, (count.get(k) || 0) + 1); }
      return [1, FEET].some((k) => { const left = new Map(count); return now.every((r) => { const at = key(r.hole, r.from, r.to, val(r.value, r.extra), k), n = left.get(at) || 0; left.set(at, n - 1); return n > 0; }); });
    });
  }).map((c) => c.target);
}
// what the dialog starts with: ticked, except a layer that holds another file's rows for these holes (#1649) or already these (#6080), and all of them on a layer's own button (forced)
export function companionPreset(list, { layers, rows, fileName, forced = false } = {}) {
  const there = new Set(companionsThere(list, { layers, rows }));
  const off = (list || []).filter((c) => there.has(c.target) || !c.known && (forced || layerOverlapOf(layers, c.target, c.mapping, rows || [], fileName))).map((c) => c.target);
  return { companionsOff: off.length ? off : undefined };
}
// the ones left ticked in the dialog; off: modal.companionsOff, the layers unticked
export const companionsOn = (list, off) => (list || []).filter((c) => !(off || []).includes(c.target));

// TASKS.csv #2341 (review #2325) — through the dialog, the columns no field took and no extra field added were dropped without a word
// (Lith1_Strat, Lith1_Oxidation, AMG_Grid_ID): the ones that carry values, named in the notice. used: the column names the import read
export function columnsLeftOut(headers, rows, used) {
  const u = new Set((used || []).filter(Boolean));
  return (headers || []).filter((h) => h && !u.has(h) && !String(h).startsWith("_") && !isDipMark(h) /* #5739 */ && (rows || []).some((r) => String(r?.[h] ?? "").trim() !== ""));
}

// TASKS.csv #2668 (follow-up of #1713) — a mag-susc log's instrument column (MagSus_Instrument = KT-10 on every row) or unit column was dropped
// in the import dialog, so the inversion asked 'Log units: Choose…' with nothing to go on. Kept as an extra field by default, as a survey's
// instrument is (#2187): by its header (instrument / meter / device / unit) or by values naming a meter (KT-10, SM-30, MS2…).
const SUSC_INSTR_HEADER = /(instrument|instr|meter|device|(^|[\s_-])unit(s)?$)/i;
const SUSC_METER = /^(kt|sm|ms|tk|gmk)[\s-]*\d/i;
export function suscInstrumentFields(headers, rows) {
  const sample = (rows || []).slice(0, 300);
  return (headers || []).filter((h) => {
    const vals = sample.map((r) => String(r?.[h] ?? "").trim()).filter(Boolean);
    if (!vals.length) return false;
    return SUSC_INSTR_HEADER.test(String(h).trim()) || vals.filter((v) => SUSC_METER.test(v)).length >= vals.length * 0.9;
  }).map((h) => ({ column: h, name: String(h), type: "category" }));
}

