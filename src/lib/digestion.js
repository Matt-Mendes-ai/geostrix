// TASKS.csv #1518 (review #1497, Lawyers) — which digestion each element was measured by, and the warning the immobile-element tools owe.
// Every Lawyers drill assay was ME-MS61 (four-acid): zircon does not fully dissolve, so Zr and Hf (and partly Nb, Ta and the REE) read
// low and the Zr/TiO2-based fields shift, while the Winchester caption said 'Robust to alteration'. The import dropped the
// *_analysis_code columns, so nothing could warn.

// The elements a partial digestion leaves short (held in zircon, rutile, other resistant minerals).
export const RESISTANT_ELEMENTS = new Set(["Zr", "Hf", "Nb", "Ta", "Y", "La", "Ce", "Pr", "Nd", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb", "Lu"]);
// Four-acid and aqua-regia packages (ALS ME-MS61 / ME-ICP61 / ME-MS41 / ME-ICP41, Bureau Veritas MA2xx / AQ2xx, SGS GE_ICP40 ...),
// as lab codes or words. A total (fusion / lithium-borate) code (ME-MS81, LF, FUS, XRF) does not match.
export const PARTIAL_DIGESTION = /\b(ME-?MS6[1-9]|ME-?ICP6[1-9]|ME-?MS4[1-9]|ME-?ICP4[1-9]|MS6[1-9]|ICP6[1-9]|MS4[1-9]|ICP4[1-9]|MA2\d\d|AQ2\d\d|GE_?ICP4\dQ?|GE_?IMS4\dQ?|4A|4-?ACID|FOUR[- ]?ACID|AQUA[- ]?REGIA|AR)\b/i;

// The method-code column for one element in a wide file: 'zr_analysis_code', 'Zr method', 'ZR_ppm_method' ...
export function methodColumnFor(headers, symbol) {
  const s = String(symbol).toLowerCase();
  return (headers || []).find((h) => {
    const n = String(h).toLowerCase().replace(/[\s-]+/g, "_");
    return (n.startsWith(`${s}_`) || n.startsWith(`${s}(`)) && /(analysis_code|method|meth_code|lab_code|procedure)/.test(n);
  }) || null;
}

// The distinct codes in that column (up to 6).
export function methodsIn(rows, column) {
  if (!column) return [];
  const seen = new Set();
  for (const r of rows || []) { const v = String(r[column] ?? "").trim(); if (v) seen.add(v); if (seen.size >= 6) break; }
  return [...seen];
}

// TASKS.csv #4200 (the Kendal review's #4183: 1,220 aqua-regia core samples read as tholeiitic basalt, CCPI above 90 for 99 %) — aqua regia also leaves the silicate Al, Na, K, Mg and Ti undissolved
// (median Al 2.1 % in the core against 8.3 % in the same property's four-acid rocks), the major elements of the classifiers and the box plot. Four-acid dissolves them.
export const MAJOR_PARTIAL_ELEMENTS = new Set(["Al", "Na", "K", "Mg", "Ti"]);
export const AQUA_REGIA = /\b(ME-?MS4[1-9]|ME-?ICP4[1-9]|MS4[1-9]|ICP4[1-9]|AQ2\d\d|GE_?ICP4\dQ?|GE_?IMS4\dQ?|AQUA[- ]?REGIA|AR)\b/i;
// what the question offers: the value kept on the element's methods (PARTIAL_DIGESTION reads the first two; 'unknown' is only a marker that it was asked)
export const DIGESTION_ANSWERS = [["four-acid", "Four-acid"], ["aqua regia", "Aqua regia"], ["fusion", "Fusion"], ["unknown", "Not known"]];

// [[symbol, method]] for the required elements measured by a partial digestion, from assayElements' kept methods: the resistant elements by four-acid or aqua regia, the silicate majors by aqua regia.
export function partialDigestionFor(elements, symbols) {
  const by = new Map((elements || []).map((e) => [e.symbol, e]));
  const out = [];
  for (const sym of symbols || []) {
    const resistant = RESISTANT_ELEMENTS.has(sym), major = MAJOR_PARTIAL_ELEMENTS.has(sym);
    if (!resistant && !major) continue;
    const m = (by.get(sym)?.methods || []).find((x) => (resistant ? PARTIAL_DIGESTION : AQUA_REGIA).test(x));
    if (m) out.push([sym, m]);
  }
  return out;
}
// the silicate majors alone (the classifiers that write a layer are refused on these unless confirmed)
export const partialMajorsFor = (elements, symbols) => partialDigestionFor(elements, (symbols || []).filter((s) => MAJOR_PARTIAL_ELEMENTS.has(s)));
// the required elements the digestion matters for that have no kept method (no method column in the file, nothing answered yet): ask once, store it on them
export function digestionUnknownFor(elements, symbols) {
  const by = new Map((elements || []).map((e) => [e.symbol, e]));
  return (symbols || []).filter((s) => (RESISTANT_ELEMENTS.has(s) || MAJOR_PARTIAL_ELEMENTS.has(s)) && by.has(s) && !(by.get(s).methods || []).length);
}
