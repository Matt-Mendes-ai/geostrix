// TASKS.csv #5960 — the contractor's flag column of an IP table (QC, Flag, Accepted ...). What its values mean differs from file to file (1 can be "accepted" or "rejected", a blank
// "rejected" or "not checked"), so nothing is assumed: the rows are counted by value, every row is averaged, and the user chooses which values go into the averages.
// A line keeps { column, values: [[value, rows]], use: null (every row) | [places in values], arrays: [[A, B, M, N]], rows: [[array, rho, ip, value]] }: the rows as they were read, so
// the choice can be changed later, from the project file too. Pure.
const NAMES = /^(qc|qa|qaqc|(qc)?flags?|flagged|(qc)?status|accept(ed)?|reject(ed)?|used?|keep|kept|valid|quality|edit(ed)?|del(eted)?|mask(ed)?|good|bad)$/;
const MOST = 6; // more different values than this is a measurement, not a flag
const text = (v) => { const s = String(v ?? "").trim(); return s !== "" && Number.isFinite(Number(s)) ? String(Number(s)) : s; }; // "1.0" is "1"

// -> { column, valueOf(row) } | null: the first column named as a flag that holds two to six different values
export function flagColumn(headers, rows) {
  for (const h of headers || []) {
    if (!NAMES.test(String(h).toLowerCase().replace(/[^a-z0-9]/g, ""))) continue;
    const seen = new Set();
    for (const r of rows || []) { seen.add(text(r[h])); if (seen.size > MOST) break; }
    if (seen.size > 1 && seen.size <= MOST) return { column: h, valueOf: (r) => text(r[h]) };
  }
  return null;
}

// the flag of one line. rows: [[array, rho, ip, value text]]. null when all of them hold one value
export function lineFlag(column, arrays, rows) {
  const count = new Map();
  for (const r of rows) count.set(r[3], (count.get(r[3]) || 0) + 1);
  if (count.size < 2) return null;
  const values = [...count].sort((a, b) => (a[0] === "") - (b[0] === "") || b[1] - a[1]), at = new Map(values.map(([v], i) => [v, i])); // blank last
  return { column, values, use: null, arrays, rows: rows.map(([k, rho, ip, v]) => [k, rho, ip, at.get(v)]) };
}

const mean = (v) => (v.length ? +(v.reduce((a, b) => a + b, 0) / v.length).toPrecision(6) : "");
// one row per array, its repeats averaged. use: the values that count (null: every row). An array none of whose rows count is left out
export function averageRepeats(arrays, rows, headers, use = null) {
  const sums = arrays.map(() => ({ rho: [], ip: [] })), on = use && new Set(use), [rhoCol, ipCol] = headers.slice(4);
  for (const [k, rho, ip, v] of rows) { if (on && !on.has(v)) continue; sums[k].rho.push(rho); if (ip != null) sums[k].ip.push(ip); }
  return arrays.flatMap(([A, B, M, N], k) => (sums[k].rho.length ? [{ A, B: B ?? "", M, N: N ?? "", [rhoCol]: mean(sums[k].rho), ...(ipCol ? { [ipCol]: mean(sums[k].ip) } : {}) }] : []));
}

// the line with another choice -> { flag, rows }: none, or every value, is every row
export function chooseRows(flag, use, headers) {
  const some = [...new Set(use || [])].sort((a, b) => a - b), kept = some.length && some.length < flag.values.length ? some : null;
  return { flag: { ...flag, use: kept }, rows: averageRepeats(flag.arrays, flag.rows, headers, kept) };
}

// the choice made before for these same rows (the file read again): kept with the line -> use | null
export function keptChoice(flag, lines) {
  const same = JSON.stringify(flag.rows);
  return (lines || []).find((l) => l.flag?.use && l.flag.column === flag.column && JSON.stringify(l.flag.rows) === same)?.flag.use || null;
}

export const flagRows = (flag) => flag.rows.length;
export const usedRows = (flag) => (flag.use ? flag.use.reduce((n, i) => n + flag.values[i][1], 0) : flag.rows.length);

// what went into the averages, for the export's stamp and the result's parameters (English, as every export)
export function flagRecord(flag) {
  if (!flag) return null;
  const say = (i) => `${flag.column} ${flag.values[i][0] || "blank"}`, all = flag.values.map((_, i) => i), n = flag.rows.length;
  if (!flag.use) return `all ${n} rows averaged (${all.map((i) => `${say(i)}: ${flag.values[i][1]}`).join(", ")})`;
  return `${usedRows(flag)} of ${n} rows averaged: ${flag.use.map(say).join(", ")}; left out by the user: ${all.filter((i) => !flag.use.includes(i)).map((i) => `${say(i)} (${flag.values[i][1]})`).join(", ")}`;
}

// a line just read, with the choice made before for the same rows
export function withKeptChoice(line, lines) {
  const use = line.flag ? keptChoice(line.flag, lines) : null;
  return use ? { ...line, ...chooseRows(line.flag, use, line.headers) } : line;
}
