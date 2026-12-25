// TASKS.csv #5677 — a core scanner's mineral table (docs/ideas/mineral-log.md): a row every centimetre, a column per mineral, each row naming one or two
// minerals whose shares add up to 1, or none. Read into small arrays: the readings are never kept, only their averages (average.js). Pure.
import Papa from "papaparse";

const plain = (h) => String(h ?? "").toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");
const NAMES = {
  hole: ["holeid", "hole", "bhid", "dhid", "drillhole", "drillholeid", "borehole", "boreholeid", "holename", "sondaje", "sondage", "furo", "trou"],
  from: ["from", "fromm", "depthfrom", "fromdepth", "startdepth", "depthstart", "mfrom", "desde", "de"],
  to: ["to", "tom", "depthto", "todepth", "todepthm", "enddepth", "depthend", "mto", "hasta", "ate"],
  depth: ["depth", "depthm", "depthmetres", "depthmeters", "md", "profundidad", "profundidade", "profondeur"],
};
const noFeet = (h) => plain(h).replace(/^(?:ft|feet)|(?:us)?(?:ft|feet)$/, ""); // "Depth (ft)", "ft_depth": #5748
// a column in feet is read where the file gives none in metres
export const columnsOf = (headers) => { const at = (list, read) => headers.findIndex((h) => list.includes(read(h))), c = Object.fromEntries(Object.entries(NAMES).map(([k, list]) => [k, at(list, plain)])); if (c.depth < 0 && c.from < 0) for (const k of ["from", "to", "depth"]) if (c[k] < 0) c[k] = at(NAMES[k], noFeet); return c; };
const inFeet = (h) => noFeet(h) !== plain(h) && [...NAMES.from, ...NAMES.to, ...NAMES.depth].includes(noFeet(h));

// "Kaolinite (SWIR method Mineral)" -> the mineral, and what the brackets say of the scanner's sensor and method
export const mineralOf = (header) => { const m = /^\s*([^([{]+?)\s*(?:[([{]\s*(.*?)\s*[)\]}]\s*)?$/.exec(String(header ?? "")); return m ? { name: m[1], method: m[2] || "" } : { name: String(header ?? "").trim(), method: "" }; };
// a class of the scanner that is no mineral: it names nothing, or not rock
const NONE = /aspectral|not in lib|noisy|high error|masked|\bdark\b|marker|trays?\b|teflon|wood\b|\bisa(?:\b|white|yellow|red|blue|green|black)|vegetation|galvani|zincalume|unknown|no feature|\bnull\b|\bnil\b|invalid/i;
export const isNone = (name) => NONE.test(name);

const numberIn = (cell) => {
  const s = String(cell ?? "").trim();
  if (s === "") return NaN;
  const n = Number(s);
  return Number.isFinite(n) ? n : /^[-+]?\d*,\d+$/.test(s) ? Number(s.replace(",", ".")) : NaN; // a decimal comma (a semicolon or tab file)
};

// the columns that can be minerals: number columns, not the hole or a depth
const others = (headers) => { const c = Object.values(columnsOf(headers)); return headers.map((h, i) => i).filter((i) => !c.includes(i) && headers[i] !== "" && !inFeet(headers[i])); };
const UNIT = /^(%|pct|percent|per cent|vol\.? ?%?|wt\.? ?%?|ppm|ppb|g\/t)$/i, FAR = 0.25;
const wholeOf = (sum) => (Math.abs(sum - 1) <= 0.03 ? 1 : Math.abs(sum - 100) <= 3 ? 100 : 0);

// Is this a mineral table? headers, rows (objects by header, or arrays): a depth, five or more number columns, rows that add up to 1 (or 100) or to
// nothing, headers that say minerals (a method in brackets on most, or one of the classes above), and readings close together. An assay table, a log or spectra
// do not fit; nor does a geologist's own estimate, "Quartz (%)" a metre or more at a time.
export function looksLikeMineralLog(headers, rows) {
  const cols = columnsOf(headers), at = others(headers);
  if ((cols.depth < 0 && cols.from < 0) || at.length < 5 || !rows?.length) return false;
  const parts = at.map((i) => mineralOf(headers[i]));
  if (parts.filter((p) => p.method && !UNIT.test(p.method)).length < 0.6 * at.length && !parts.some((p) => isNone(p.name))) return false;
  const get = Array.isArray(rows[0]) ? (r, i) => r[i] : (r, i) => r[headers[i]];
  const top = cols.from >= 0 ? cols.from : cols.depth, steps = [];
  for (let k = 1; k < rows.length && k <= 400; k++) steps.push(Math.abs(numberIn(get(rows[k], top)) - numberIn(get(rows[k - 1], top))));
  if (!(steps.sort((a, b) => a - b)[steps.length >> 1] < FAR)) return false;
  let named = 0, wrong = 0, seen = 0;
  for (let k = 0; k < rows.length; k += Math.max(1, Math.floor(rows.length / 400))) {
    let sum = 0;
    for (const i of at) { const v = numberIn(get(rows[k], i)); if (v < 0) return false; if (v > 0) sum += v; }
    seen++;
    if (sum > 0) { if (wholeOf(sum)) named++; else wrong++; }
  }
  return named > 0 && wrong <= 0.05 * seen;
}

// text -> { names, methods, none: [bool], count: readings that name each, holes: [ids] or null, hole, mid, start, col, share, rows, noDepth, depthName and
// depthUnit: the depth column's header and first cell, for its unit }, or
// { refused: "depth" | "minerals" }. Reading r's minerals are col / share from start[r] to start[r + 1], their shares adding up to 1; none = nothing named.
export function readMineralTable(text) {
  let headers = null, cols = null, at = [];
  const mid = [], hole = [], holes = new Map(), start = [0], col = [], share = [];
  let noDepth = 0, wrong = 0, rows = 0, depthUnit = "";
  Papa.parse(String(text || "").replace(/^\ufeff/, ""), {
    skipEmptyLines: "greedy",
    step: ({ data }) => {
      if (!headers) { headers = data.map((h) => String(h).trim()); cols = columnsOf(headers); at = others(headers); return; }
      const top = data[cols.from >= 0 ? cols.from : cols.depth];
      if (!rows++) depthUnit = String(top ?? "");
      const from = numberIn(top), to = cols.to >= 0 ? numberIn(data[cols.to]) : NaN;
      if (!(from >= 0)) { noDepth++; return; }
      const first = col.length;
      let sum = 0;
      for (const i of at) { const v = numberIn(data[i]); if (v > 0) { col.push(i); share.push(v); sum += v; } }
      if (sum > 0 && !wholeOf(sum)) wrong++;
      for (let k = first; k < share.length; k++) share[k] /= sum;
      start.push(col.length);
      mid.push(to > from ? (from + to) / 2 : from);
      const id = cols.hole >= 0 ? String(data[cols.hole] ?? "").trim() : "";
      if (!holes.has(id)) holes.set(id, holes.size);
      hole.push(holes.get(id));
    },
  });
  if (!headers || (cols.depth < 0 && cols.from < 0)) return { refused: "depth" };
  if (at.length < 2 || !col.length || wrong > 0.05 * rows) return { refused: "minerals" };
  // columns of one name are one mineral; each keeps the place of its first column
  const names = [], methods = [], place = new Map(), byName = new Map();
  for (const i of at) { const p = mineralOf(headers[i]); if (!byName.has(p.name)) { byName.set(p.name, names.length); names.push(p.name); methods.push(p.method); } place.set(i, byName.get(p.name)); }
  const count = new Float64Array(names.length), c = new Uint16Array(col.length);
  for (let k = 0; k < col.length; k++) { c[k] = place.get(col[k]); count[c[k]]++; }
  return { names, methods, none: names.map(isNone), count, holes: cols.hole >= 0 ? [...holes.keys()] : null, hole: Uint32Array.from(hole), mid: Float64Array.from(mid), start: Uint32Array.from(start), col: c, share: Float32Array.from(share), rows, noDepth, depthName: headers[cols.from >= 0 ? cols.from : cols.depth], depthUnit };
}

// the minerals, the one most readings name first; and the commonest `most`, which start ticked
export const byCount = (t) => t.names.map((name, i) => ({ name, i, share: t.mid.length ? t.count[i] / t.mid.length : 0 })).filter((m) => !t.none[m.i] && m.share > 0).sort((a, b) => b.share - a.share || a.i - b.i);
export const startKept = (t, most = 8) => new Set(byCount(t).slice(0, most).map((m) => m.name));
