// TASKS.csv #4263 — the text fields of a sample set (Lith1, alteration, a 0 / 1 mineral flag ...), which 'Colour by' and the 3D View's 'Label by' offer.
// They lived in anomalyMap.js, and the 3D View's label choices (#4244) imported them from there at startup: that pulled anomalyMap.js, thresholds.js and
// geochem.js (about 55 kB of the first screen's JavaScript) in for two small functions. anomalyMap.js re-exports them, so its other callers are unchanged;
// keep this file free of imports of the statistics.
import { isNoValue } from "./nullText.js"; // TASKS.csv #4245 — NULL / NA in a flag column are no value
import { isLabMetaField } from "./labMetaFields.js"; // TASKS.csv #2089

// TASKS.csv #1822 — the text fields a sample set carries that a map can be coloured by: at least one value, at most `maxDistinct`
// distinct (a free-text description is read in Identify, not drawn as 600 classes)
// TASKS.csv #4261 (#4245) — a measured number kept as a sample attribute (MagSusc, a wavelength): 90 % of its filled values are numbers and there are more than 12 different ones
// (fewer is a coded field). It is drawn as a ramp, whatever its number of values. -> the finite numbers, or null
export function numericAttrValues(samples, field) {
  let filled = 0; const nums = [], distinct = new Set();
  for (const s of samples || []) {
    const t = String(s.attrs?.[field] ?? "").trim();
    if (!t || isNoValue(t)) continue;
    filled++;
    const n = Number(t);
    if (t !== "" && Number.isFinite(n)) { nums.push(n); if (distinct.size <= 12) distinct.add(n); }
  }
  return filled > 0 && nums.length >= filled * 0.9 && distinct.size > 12 ? nums : null;
}
export function textAttrFields(samples, { maxDistinct = 200 } = {}) {
  const seen = new Map();
  for (const s of samples || []) for (const [k, v] of Object.entries(s.attrs || {})) { const t = String(v ?? "").trim(); if (!t) continue; (seen.get(k) || seen.set(k, new Set()).get(k)).add(t); }
  // TASKS.csv #4245 — and a 0 / 1 column (the SWIR mineral flags: White_mica, Chlorite, Epidote), which holds no text: present / absent as two classes. NULL / NA cells are no value in it
  const isFlagSet = (set) => { const vals = [...set].filter((t) => !isNoValue(t)); return vals.length > 0 && vals.every((t) => t === "0" || t === "1"); };
  const numeric = new Set([...seen].filter(([k, set]) => set.size > 12 && numericAttrValues(samples, k)).map(([k]) => k)); // #4261
  return [...seen].filter(([k, set]) => numeric.has(k) || (set.size >= 1 && set.size <= maxDistinct && ([...set].some((t) => !/^-?\d+(\.\d+)?$/.test(t)) || isFlagSet(set)))).map(([k]) => k).sort();
}

// TASKS.csv #2089 (review #2013, Woodjam) — 'Colour by' offered ~160 fields, the lab's bookkeeping (ag_cert_num, ag_analysis_code, the LDL
// flags, uuid, colour_rgb, sampled_tstamp) burying loc_meth / elev_meth / purpose / status. -> { main, other }: textAttrFields split so the
// main list holds the fields that can tell samples apart; 'other' holds the lab columns (labMetaFields.js), a field with one value on every
// sample, and one with a different value on every sample (of 10 or more): kept, offered after the others
export function textAttrFieldGroups(samples, opts) {
  const fields = textAttrFields(samples, opts), n = (samples || []).length;
  const distinct = new Map(fields.map((f) => [f, new Set()])), filled = new Map(fields.map((f) => [f, 0]));
  for (const s of samples || []) for (const f of fields) { const t = String(s.attrs?.[f] ?? "").trim(); if (t) { distinct.get(f).add(t); filled.set(f, filled.get(f) + 1); } }
  const main = [], other = [];
  for (const f of fields) {
    const d = distinct.get(f).size, constant = d === 1 && filled.get(f) === n && n > 1, unique = n >= 10 && d === filled.get(f) && d === n;
    (isLabMetaField(f) || constant || (unique && !numericAttrValues(samples, f)) /* a measurement differs on every sample: #4261 */ ? other : main).push(f);
  }
  return { main, other };
}
