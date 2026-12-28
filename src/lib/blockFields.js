// TASKS.csv #5643 — what a block of a GeoStrix file says beside its value (its share, counts, support, domain, density), read back: lib/blockModelExport.js
// writes these names, and the CSV, OMF and geoh5 readers took the value alone, so 51,000 t of partial blocks came back as 80,000 t. Pure.
//
// Only a file GeoStrix wrote is read so: another program's N_HOLES or DOMAIN may mean something else, and an unknown stays unknown.
export const SUPPORT_CLASSES = ["unsupported", "extrapolated", "interpolated"]; // by code: estimation.js SUPPORT_CODES (a test holds the two together)
const NUMBERS = [["N_SAMPLES", "nSamples"], ["N_HOLES", "nHoles"], ["SUPPORT_INDEX", "supportIndex"], ["HOLE_SHARE", "holeShare"], ["NEAREST_M", "nearestSampleM"], ["KV", "kv"], ["INC_DEG", "inc"], ["DEC_GRID_DEG", "dec"], ["DENSITY", "density"]];
const NAMES = new Set([...NUMBERS.map(([n]) => n), "INSIDE_LIMIT", "MEASURED" /* #5906, INSIDE_LIMIT since #5979: a flag, not a value to open on */, "SUPPORT", "SUPPORT_CODE", "ONE_SIDED", "COVERAGE", "VOLUME_M3", "DOMAIN", "DOMAIN_CODE"]);
export const isBlockField = (name) => NAMES.has(String(name).toUpperCase());
// a column or an array only our estimates and merged models have
const TELLING = ["SUPPORT_CODE", "SUPPORT_INDEX", "HOLE_SHARE", "NEAREST_M", "ONE_SIDED", "DEC_GRID_DEG"];
const COORDS = [["XC", "YC", "ZC", "XINC", "YINC", "ZINC"], ["EAST", "NORTH", "RL", "_EAST", "_NORTH", "_RL"], ["x", "y", "z", "dx", "dy", "dz"]]; // blockModelExport.js BLOCK_COLUMN_NAMES; modelExport.js's cell list

// GeoStrix's stamp above the table (lib/provenance.js stampLines)
export const isStamped = (head) => /^\uFEFF?# .*(GeoStrix exploration output|\| GeoStrix )/m.test(String(head || ""));

// the names of our own columns in a table, or null when the file is not ours. The column after the six coordinates is the value, whatever it is called.
export function ownColumns(headers, stamped = false) {
  const h = (headers || []).map(String), names = COORDS.find((set) => set.every((n) => h.includes(n)));
  if (!names) return null;
  const value = names.reduce((a, n) => Math.max(a, h.indexOf(n)), 0) + 1;
  const own = new Set(h.filter((n, i) => i !== value && NAMES.has(n)));
  const telling = TELLING.some((n) => own.has(n)) || (own.has("N_SAMPLES") && own.has("N_HOLES")) || (own.has("COVERAGE") && own.has("VOLUME_M3"));
  return stamped || telling ? own : null;
}

const has = (v) => v !== null && v !== undefined && v !== "";
// names: the columns the file has; num: the caller's number reader -> (block, get(name)) puts the fields on the block (never its share: that needs its size)
export function fieldReader(names, num, { codes = false, domains = null } = {}) { // codes: support is written as its code (OMF, geoh5); domains: Map(code -> name)
  const n = new Set(names), numbers = NUMBERS.filter(([name]) => n.has(name)), one = n.has("ONE_SIDED"), sup = n.has("SUPPORT"), dom = domains ? "DOMAIN_CODE" : "DOMAIN", hasDom = n.has(dom);
  return (c, get) => {
    for (const [name, field] of numbers) { const v = num(get(name)); if (Number.isFinite(v)) c[field] = v; }
    if (sup) {
      const s = get("SUPPORT");
      if (typeof s === "string" && SUPPORT_CLASSES.includes(s)) c.support = s;
      else if (has(s) && Number.isFinite(num(s))) { const v = num(s); if (!codes) c.support = v; else if (SUPPORT_CLASSES[v]) c.support = SUPPORT_CLASSES[v]; }
    }
    if (one && num(get("ONE_SIDED")) === 1) c.oneSided = true;
    if (hasDom) { const d = domains ? domains.get(num(get(dom))) : get(dom); if (has(d)) c.domain = String(d); }
    return c;
  };
}

// Merged blocks: the merged one says the weakest of its parts (blockCalc.js's rule), a domain only when they share it, and nothing where a part does not say.
const least = (a, b) => (b < a ? b : a), most = (a, b) => (b > a ? b : a);
const RULE = {
  nSamples: least, nHoles: least, supportIndex: least, holeShare: most, nearestSampleM: most,
  support: (a, b) => (typeof a === "string" ? (SUPPORT_CLASSES.indexOf(b) < SUPPORT_CLASSES.indexOf(a) ? b : a) : least(a, b)),
  domain: (a, b) => (a === b ? a : undefined),
};
const RULES = Object.entries(RULE);
export const saysMore = (c) => RULES.some(([f]) => has(c[f])) || c.oneSided === true;
export function mergeFields(into, c) { // into: null for the first part
  if (!into) { const o = {}; for (const [f] of RULES) if (has(c[f])) o[f] = c[f]; if (c.oneSided === true) o.oneSided = true; return o; }
  for (const [f, rule] of RULES) {
    if (into[f] === undefined) continue;
    const v = has(c[f]) && typeof c[f] === typeof into[f] ? rule(into[f], c[f]) : undefined;
    if (v === undefined) delete into[f]; else into[f] = v;
  }
  if (c.oneSided === true) into.oneSided = true;
  return into;
}

// TASKS.csv #5667 — the same block of several models (the Block calculator): the weakest among those that say, a domain or a density only when they agree
const CALC = ["nSamples", "supportIndex", "holeShare", "nearestSampleM", "domain"].map((f) => [f, RULE[f]]).concat([["density", (a, b) => (Math.abs(a - b) <= 1e-6 * Math.abs(a) ? a : undefined)]]);
export function sameBlockFields(out, blocks) {
  for (const [f, rule] of CALC) {
    let v;
    for (const b of blocks) { if (!has(b[f])) continue; if (v === undefined) v = b[f]; else if ((v = rule(v, b[f])) === undefined) break; }
    if (v !== undefined) out[f] = v;
  }
  if (blocks.some((b) => b.oneSided === true)) out.oneSided = true;
  return out;
}

// "DOMAIN_CODE: 1 = Upper, 2 = Lower." in an exported volume's description (blockModelExport.js domainLegendText) -> Map(code -> name), or null
export function readDomainLegend(text) {
  const at = String(text || "").indexOf("DOMAIN_CODE: ");
  if (at < 0) return null;
  let s = String(text).slice(at + 13);
  const end = s.lastIndexOf(". GeoStrix exploration output"); // provenance.js NOT_A_RESOURCE follows an estimate's
  s = end >= 0 ? s.slice(0, end) : s.replace(/\.\s*$/, "");
  const out = new Map();
  for (let k = 1, i = 0; s.startsWith(`${k} = `, i); k++) {
    const from = i + `${k} = `.length, next = s.indexOf(`, ${k + 1} = `, from);
    out.set(k, s.slice(from, next < 0 ? undefined : next));
    if (next < 0) break;
    i = next + 2;
  }
  return out.size ? out : null;
}
