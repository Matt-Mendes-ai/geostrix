// TASKS.csv #4203 (design: docs/ideas/geochem-diagram-source-switch.md) — the Geochem diagrams can read the surface samples (rock chips, soils) as well as the drill assays. This file is the whole of
// the 'read-only view': each sample becomes a NEW row in the assay-row shape the diagrams read ({ hole_id, from, to, values, bdl ... }), so the plot code is unchanged; the samples themselves are never
// touched, and these rows are never handed to a setter, an import or the QAQC (GeochemModule's scan test pins it). Pure: no React, no store.
import { textAttrFieldGroups } from "./textAttrFields.js"; // the helper split out in #4263: no statistics imported

// samples -> rows. hole_id carries the sample's id (the plot's key and tooltip), from / to are null (a point, not an interval), _surface marks the row, _sample is the sample it came from.
// The below-detection list (bdl) rides along: the diagrams already read qualifiers and bdl alike (isBelowDetection).
export function surfaceDiagramRows(samples) {
  const out = [];
  (samples || []).forEach((s, i) => {
    if (!s || !s.values) return;
    const id = String(s.sample_id ?? s.id ?? `S${i + 1}`);
    out.push({ ...s, hole_id: id, sample_id: id, from: null, to: null, _surface: true, _sample: s });
  });
  return out;
}

// the text columns of the samples a rock code can come from (Lith1, rock type, alteration ...): the main ones of textAttrFieldGroups, the lithology-looking first
export function rockCodeFields(samples) {
  const main = textAttrFieldGroups(samples).main;
  return [...main.filter((f) => /^lith|rock|unit/i.test(f)), ...main.filter((f) => !/^lith|rock|unit/i.test(f))];
}

// row -> the code in that column (null when empty): the Map the lithology filter and the colour-by-lithology read, as lithologyBySample's
export function surfaceCodeMap(rows, field) {
  const out = new Map();
  for (const r of rows || []) {
    const v = field ? String(r.attrs?.[field] ?? "").trim() : "";
    out.set(r, v || null);
  }
  return out;
}
