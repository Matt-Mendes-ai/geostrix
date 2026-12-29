// TASKS.csv #1678 (review #1645, Copley) — Best intercepts, Grade stats and Compositing opened on Ag (the first element alphabetically) and
// Correlation pre-ticked the first 12 (Ag ... Co, no Cu or Mo) on a copper porphyry. They now open on the element last used in that
// tool on this computer (a convenience, localStorage), else the first commodity present; Correlation pre-ticks the commodity and
// alteration suite present, topped up in the file's order.
// TASKS.csv #2908 (WA iron review) — the bulk commodities too, after the metals (so a metal wins a tie): an iron-ore table (36 % mean Fe)
// opened every tool on Cu (mean 0.006 %), the only listed metal with any sample above its level
const COMMODITY = ["Cu", "Au", "Ag", "Zn", "Pb", "Mo", "Ni", "Co", "U", "Li", "Sn", "W"];
// the bulk ones only through leadCommodity (a grade above their level): as a plain fallback order Al would open every multi-element file
const LEAD_CANDIDATES = [...COMMODITY, "Fe", "Mn", "Al"];
// the commodities mined in bulk, where the major elements are the grade and the gangue: their correlation suite is the majors
export const BULK_COMMODITIES = new Set(["Fe", "Mn", "Al"]);
const SUITE = ["Cu", "Au", "Mo", "Ag", "S", "Fe", "K", "Na", "As", "Bi", "Te", "Zn"];
const key = (tool) => `geostrix.lastElement.${tool}`;

export function rememberElement(tool, symbol) {
  try { if (symbol) localStorage.setItem(key(tool), String(symbol)); } catch { /* storage off: nothing to remember */ }
}
// symbols: the tool's element list (strings) -> the one to open on. lead (optional, #1523): the project's lead commodity
// (leadCommodity), taken before the fixed order when the list has it
// avoid (optional, TASKS.csv #4215): a Set / Map of elements that are mostly below detection, passed over unless nothing else is left
export function preferredElement(symbols, tool = null, lead = null, avoid = null) {
  const all = (symbols || []).filter(Boolean);
  const kept = avoid?.size ? all.filter((s) => !avoid.has(s)) : all;
  const list = kept.length ? kept : all;
  if (!list.length) return "";
  if (tool) { try { const last = localStorage.getItem(key(tool)); if (last && list.includes(last)) return last; } catch { /* no storage */ } }
  if (lead && list.includes(lead)) return lead;
  return COMMODITY.find((s) => list.includes(s)) || list[0];
}

// TASKS.csv #1523 (Matt, 2026-11-06: on an Au-Ag project the surface tools should open on Au, not Cu) — the project's lead commodity
// from its own analyses: for each commodity, the share of the samples that have it at or above a grade typical of mineralization
// (MINERALIZED_PPM); the largest share wins, the fixed order breaking ties. Only a default: the user picks any element.
// samples: rows with `values`; valueOf(sample, symbol) -> ppm or null. -> a symbol, or null when nothing reaches its level
// #2908 — the bulk levels are ore grades, set high so a host rock does not read as the commodity: Fe 50 % (direct-shipping iron ore; banded
// iron formation itself runs about 25-35 %, so a BIF-hosted gold project keeps Au), Mn 25 %, Al 21 % (about 40 % Al2O3, bauxite; an
// ordinary rock holds 13-18 % Al2O3). In ppm of the element, as valueOf gives it (an oxide kept as the oxide is read as its element).
export const MINERALIZED_PPM = { Cu: 1000, Au: 0.1, Ag: 5, Zn: 1000, Pb: 1000, Mo: 100, Ni: 1000, Co: 500, U: 50, Li: 500, Sn: 500, W: 500, Fe: 500000, Mn: 250000, Al: 212000 };
// TASKS.csv #6024 — one pass over the samples, every element of a sample together (here and in bestPartner): going through all of them once per
// element was most of Geochem's first opening. The counts and the sums are taken in the same order as before, so the choice is the same.
export function leadCommodity(samples, valueOf) {
  const m = LEAD_CANDIDATES.length, n = new Array(m).fill(0), hi = new Array(m).fill(0);
  for (const s of samples || []) {
    const values = s?.values;
    if (values == null) continue;
    for (let k = 0; k < m; k++) {
      const sym = LEAD_CANDIDATES[k];
      if (values[sym] == null) continue;
      const v = valueOf(s, sym);
      if (v == null || !Number.isFinite(v)) continue;
      n[k]++; if (v >= MINERALIZED_PPM[sym]) hi[k]++;
    }
  }
  let best = null, bestShare = 0;
  LEAD_CANDIDATES.forEach((sym, k) => { const share = n[k] ? hi[k] / n[k] : 0; if (share > bestShare) { best = sym; bestShare = share; } });
  return best;
}
// the first n symbols to tick in a correlation matrix. TASKS.csv #2351 (review #2325, WA uranium) — the fixed sulphide suite (Cu-Mo-Ag-S ...)
// was ticked on a uranium project and U was not: with { lead, counts } the project's lead commodity comes first, then the elements with
// the most values (at least MIN_PAIRS: Bi on 46 core samples, all below detection, was a row of dashes), the suite only breaking ties.
export const MIN_PAIRS = 10;

// TASKS.csv #2741 (split from #2512) — the X-Y scatter's default Y: the element whose values follow the lead's most closely in these
// samples (Pearson on log10 values, |r|, over the samples with both above zero and at least MIN_PAIRS of them), not the next of a fixed
// suite. With no such element: the one with the most values. symbols: the candidates (assayed elements, the lead excluded by the caller
// or here; calculated ones should be left out, a CuEq follows its Cu by construction). -> a symbol, or null
// #5786: only among those with at least half as many samples with the lead as the best covered one: Cd, in a fifth of Century's samples, was shown
export function bestPartner(rows, lead, symbols) {
  const cands = (symbols || []).filter((s) => s && s !== lead);
  if (!cands.length) return null;
  const log = (v) => { const n = typeof v === "number" ? v : Number(v); return n > 0 && n < Infinity ? Math.log10(n) : NaN; }; // NaN: no value above zero
  const m = cands.length, sums = new Float64Array(m * 6), haves = new Float64Array(m); // per candidate: n, sx, sy, sxx, syy, sxy
  for (const r of rows || []) {
    const values = r?.values;
    if (values == null) continue;
    const x = lead ? log(values[lead]) : NaN;
    for (let k = 0, q = 0; k < m; k++, q += 6) {
      const y = log(values[cands[k]]);
      if (y !== y) continue;
      haves[k]++;
      if (x !== x) continue;
      sums[q]++; sums[q + 1] += x; sums[q + 2] += y; sums[q + 3] += x * x; sums[q + 4] += y * y; sums[q + 5] += x * y;
    }
  }
  const found = [];
  let most = null, mostN = -1, top = 0;
  for (let k = 0; k < m; k++) {
    const s = cands[k], have = haves[k], [n, sx, sy, sxx, syy, sxy] = sums.subarray(k * 6, k * 6 + 6);
    if (have > mostN) { mostN = have; most = s; }
    if (n < MIN_PAIRS) continue;
    const vx = sxx - (sx * sx) / n, vy = syy - (sy * sy) / n;
    if (!(vx > 0 && vy > 0)) continue;
    const r = Math.abs((sxy - (sx * sy) / n) / Math.sqrt(vx * vy));
    found.push({ s, r, n });
    if (n > top) top = n;
  }
  let best = null, bestR = -1;
  for (const { s, r, n } of found) if (2 * n >= top && r > bestR) { bestR = r; best = s; }
  return best || (mostN > 0 ? most : null);
}
// #2908 — medians ({ symbol: median grade in ppm }, given for a bulk commodity's project): ties in the count are broken by the higher median
// (the majors: SiO2, Al2O3, LOI, Mn, P beside Fe), not by the sulphide suite
export function correlationDefaults(symbols, n = 12, { lead = null, counts = null, medians = null } = {}) {
  const list = (symbols || []).filter(Boolean);
  if (!counts) {
    const out = [...(lead && list.includes(lead) ? [lead] : []), ...SUITE.filter((s) => list.includes(s) && s !== lead)];
    for (const s of list) { if (out.length >= n) break; if (!out.includes(s)) out.push(s); }
    return out.slice(0, n);
  }
  const out = lead && list.includes(lead) ? [lead] : [];
  const rank = (s) => { const i = SUITE.indexOf(s); return i < 0 ? SUITE.length + list.indexOf(s) : i; };
  const med = (s) => (medians && Number.isFinite(medians[s]) ? medians[s] : -Infinity);
  const rest = list.filter((s) => !out.includes(s) && (counts[s] || 0) >= MIN_PAIRS).sort((a, b) => (counts[b] || 0) - (counts[a] || 0) || (medians ? med(b) - med(a) : 0) || rank(a) - rank(b));
  return [...out, ...rest].slice(0, n);
}
