// TASKS.csv #2348 (review #2325, WA uranium) — Isocon averaged each element over whichever samples of a group carried it: on five method
// sets U was a mean of 1,181 rows, Al of 120 and Zr of 70 (all pXRF), three different sets of samples in one mass balance, and Ti (ticked
// immobile, no value in the precursor) left the table without a word. Pure helpers for the group means.

// the ticked immobile elements that have at least one value in BOTH groups (the others are named, not dropped in silence)
export function sharedImmobile(precRows, altRows, ticked, valueOf) {
  const has = (rows, s) => (rows || []).some((a) => valueOf(a, s) != null);
  const shared = [], missing = [];
  for (const s of ticked || []) {
    const p = has(precRows, s), q = has(altRows, s);
    if (p && q) shared.push(s); else missing.push({ symbol: s, group: !p && !q ? "both" : !p ? "precursor" : "altered" });
  }
  return { shared, missing };
}

// one group's means. require: the elements a sample must carry to be used (the shared immobile set), or [] for every sample.
// -> { n (samples in the group), used (samples used), values: { sym: mean | null }, ns: { sym: count } } | null
// #2505: isLt(a, sym) -> the value is below detection; lts: { sym: count } of those among ns
export function groupMeans(rows, symbols, valueOf, require = [], isLt = null) {
  if (!rows?.length) return null;
  const used = require.length ? rows.filter((a) => require.every((s) => valueOf(a, s) != null)) : rows;
  const values = {}, ns = {}, lts = {};
  for (const sym of symbols || []) {
    let sum = 0, k = 0;
    let lt = 0;
    for (const a of used) { const v = valueOf(a, sym); if (v != null) { sum += v; k++; if (isLt && isLt(a, sym)) lt++; } }
    values[sym] = k ? sum / k : null; ns[sym] = k; lts[sym] = lt;
  }
  return { n: rows.length, used: used.length, values, ns, lts };
}

export const MIN_GROUP_N = 3; // a mean of fewer samples is shown greyed, as unreliable

// TASKS.csv #4102 — the assay intervals grouped by the code of a log: [{ code, ids }], the most intervals first. codeOf(a) is the code an interval overlaps most (lib/sampleLithology codeAt);
// an interval with no code is in no group. rows: [{ a, id }].
export function codeGroups(rows, codeOf) {
  const m = new Map();
  for (const { a, id } of rows) { const c = codeOf(a); if (c == null || c === "") continue; (m.get(c) || m.set(c, []).get(c)).push(id); }
  return [...m].map(([code, ids]) => ({ code, ids })).sort((x, y) => y.ids.length - x.ids.length || String(x.code).localeCompare(String(y.code)));
}
// A code's intervals into one group, or out of it when they all are already; going in takes them out of the other group (a code is in one group at a time). Sets in, sets out.
export function switchCode(ids, mine, other) {
  const all = ids.every((id) => mine.has(id)), m = new Set(mine), o = new Set(other);
  for (const id of ids) { if (all) m.delete(id); else { m.add(id); o.delete(id); } }
  return { mine: m, other: o };
}

// TASKS.csv #4108 — the mass balance of two groups' means (Grant 1986, the closed form): the isocon slope is the mean of altered / precursor over the immobile elements that have data in both groups,
// %change(i) = 100 * (ratio_i / slope - 1), the bulk mass change (1 / slope - 1) * 100, and the spread of the immobile ratios (their SD about the slope, as a fraction of it) the honesty check.
// precursor / altered: groupMeans() results; concSymbols: the elements that are concentrations; immobile: a Set of the ticked ones. -> { error } | { slope, spread, bulkMassChangePct, table, immobileList }
export function isoconBalance(precursor, altered, concSymbols, immobile) {
  const immobileList = concSymbols.filter((s) => immobile.has(s) && precursor.values[s] != null && altered.values[s] != null && precursor.values[s] > 0);
  if (!immobileList.length) return { error: "Pick at least one immobile element that has data in both groups." };
  const ratios = immobileList.map((s) => altered.values[s] / precursor.values[s]);
  const slope = ratios.reduce((s, r) => s + r, 0) / ratios.length;
  // spread across the immobile set is the honesty check — if "immobile" elements disagree a lot,
  // either the pairing is wrong or one of them wasn't actually immobile in this alteration system
  const spread = ratios.length > 1 ? Math.sqrt(ratios.reduce((s, r) => s + (r - slope) ** 2, 0) / ratios.length) / slope : 0;
  const bulkMassChangePct = (1 / slope - 1) * 100;
  const table = concSymbols // #1521 — no mass change for an index
    .filter((s) => precursor.values[s] != null && altered.values[s] != null && precursor.values[s] > 0)
    .map((s) => {
      const ratio = altered.values[s] / precursor.values[s];
      const pct = 100 * (ratio / slope - 1);
      return { symbol: s, precursor: precursor.values[s], altered: altered.values[s], ratio, pct, isImmobile: immobile.has(s), precursorN: precursor.ns[s], alteredN: altered.ns[s], precursorLt: precursor.lts?.[s] || 0, alteredLt: altered.lts?.[s] || 0 }; // n: #2348; lt: #2505
    })
    .sort((a, b) => a.pct - b.pct);
  return { slope, spread, bulkMassChangePct, table, immobileList };
}
