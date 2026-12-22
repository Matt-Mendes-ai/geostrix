// TASKS.csv #5356 — the numeric logs a section can print as numbers, and the values of the chosen ones only. Loaded with the section payload.
import { LAYER_META } from "./layers.js";
import { customFields } from "./customColour.js";
import { resultText } from "./detectionLimit.js";
import { gradeText } from "./gradeText.js";
import { gradeUnitLabel } from "./geochemColumns.js";
import { t as tr } from "./i18n.js";

// "" and null are no value, never 0; "<0.5" is printed as written and ranks as 0.5
const numberOf = (v) => (v == null || String(v).trim() === "" ? NaN : Number(String(v).trim().replace(/^[<>]\s*/, "")));
const textOf = (v) => (typeof v === "number" ? gradeText(v) : /^\s*[<>]/.test(String(v)) ? String(v).trim() : gradeText(Number(v)));
const midOf = (r) => (r.from != null && r.to != null && !isNaN(r.to) ? (Number(r.from) + Number(r.to)) / 2 : Number(r.depth ?? NaN));

export function numberLogsFor({ keys = [], holeIds, layers = {}, customLayers = [], assays = [], assayElements = [], isRowVisible, assayShown }) {
  const choices = [], logs = [];
  const add = (key, head, rows, read) => {
    const out = [];
    let any = false;
    const wanted = keys.includes(key);
    for (const row of rows) {
      if (!holeIds.has(row.hole_id)) continue;
      const got = read(row);
      if (!got) continue;
      any = true;
      if (!wanted) break;
      out.push({ hole_id: row.hole_id, md: got.md, value: got.value, text: got.text });
    }
    if (any) choices.push({ key, head });
    if (any && wanted) logs.push({ key, head, rows: out });
  };
  const plain = (field, shown) => (row) => {
    const value = numberOf(row[field]), md = midOf(row);
    return Number.isFinite(value) && Number.isFinite(md) && shown(row) ? { md, value, text: textOf(row[field]) } : null;
  };
  for (const [key, head] of [["geotech", "RQD %"], ["recovery", tr(LAYER_META.recovery.label)], ["sg", "SG t/m³"], ["magsusc", tr(LAYER_META.magsusc.label)]]) add(key, head, layers[key] || [], plain("value", (r) => isRowVisible(key, r)));
  for (const layer of customLayers) {
    const fields = customFields(layer);
    for (const f of fields.length ? fields : ["value"]) {
      const field = f;
      add(`custom:${layer.id}:${field}`, field === "value" ? String(layer.name) : String(field), layer.rows || [], plain(field, () => true));
    }
  }
  for (const e of assayElements) {
    add(`assay:${e.symbol}`, `${e.symbol}${e.unit ? ` ${gradeUnitLabel(e.symbol, e.unit)}` : ""}`, assays, (a) => {
      const value = a.values?.[e.symbol], md = midOf(a);
      return value != null && Number.isFinite(Number(value)) && Number.isFinite(md) && assayShown(a) ? { md, value: Number(value), text: resultText(a, e.symbol, gradeText) } : null;
    });
  }
  return { choices, logs };
}
