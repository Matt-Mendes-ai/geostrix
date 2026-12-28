// TASKS.csv #5960 — the contractor's flag column of an IP table (QC, Flag, Accepted ...). What its values mean differs from file to file (1 can be "accepted" or "rejected", a blank
// "rejected" or "not checked"), so nothing is assumed: the rows are counted by value, every row is averaged, and the user chooses which values go into the averages.
// A line keeps { column, values: [[value, rows]], use: null (every row) | [places in values], arrays: [[A, B, M, N]], rows: [[array, rho, ip, value]] }: the rows as they were read, so
// the choice can be changed later, from the project file too. Pure.
// #5975 — in a table with distances along the line each row is a reading of its own, nothing is averaged: that line keeps each: [[A, B, M, N, rho, ip, error, value]] in place of arrays and rows.
import { parseDcipRows, savedLineToFile } from "./dcip.js";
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
  const data = (f) => JSON.stringify(f.each || f.rows), same = data(flag);
  return (lines || []).find((l) => l.flag?.use && l.flag.column === flag.column && data(l.flag) === same)?.flag.use || null;
}

export const flagRows = (flag) => (flag.each || flag.rows).length;
export const usedRows = (flag) => (flag.use ? flag.use.reduce((n, i) => n + flag.values[i][1], 0) : flagRows(flag));

// what went into the averages, for the export's stamp and the result's parameters (English, as every export)
export function flagRecord(flag) {
  if (!flag) return null;
  const say = (i) => `${flag.column} ${flag.values[i][0] || "blank"}`, all = flag.values.map((_, i) => i), n = flagRows(flag), done = flag.each ? "used" : "averaged";
  if (!flag.use) return `all ${n} rows ${done} (${all.map((i) => `${say(i)}: ${flag.values[i][1]}`).join(", ")})`;
  return `${usedRows(flag)} of ${n} rows ${done}: ${flag.use.map(say).join(", ")}; left out by the user: ${all.filter((i) => !flag.use.includes(i)).map((i) => `${say(i)} (${flag.values[i][1]})`).join(", ")}`;
}

// a line just read, with the choice made before for the same rows
export function withKeptChoice(line, lines) {
  const use = line.flag ? keptChoice(line.flag, lines) : null;
  return use ? { ...line, ...chooseRows(line.flag, use, line.headers) } : line;
}

// #5975 — a table with distances along the line, its rows by flag value. file: { headers, rows } as read, or what this returned before (all: every row; rows: the ones in use).
// use: the values that count (null or none: every row); not given, the choice the file has. -> the file with { all, flagCol, flag, rows }, or as it was when it has no flag
export function flagEach(file, mapping, use = file.flag?.use || null) {
  if (!mapping.a || !mapping.m || !mapping.rho) return file; // the columns are still being chosen
  const all = file.all || file.rows, data = Object.values(mapping), column = file.flagCol || flagColumn(file.headers.filter((h) => !data.includes(h)), all)?.column;
  const each = [], count = new Map();
  if (column && !data.includes(column)) for (const r of all) {
    const p = parseDcipRows([r], mapping), v = text(r[column]);
    if (!p.readings.length) continue;
    each.push([...p.readings[0], p.rho[0], p.ip?.[0] ?? null, p.err?.[0] ?? null, v]); count.set(v, (count.get(v) || 0) + 1);
  }
  if (count.size < 2) return file.all ? { ...file, rows: all, flag: undefined } : file;
  const values = [...count].sort((a, b) => (a[0] === "") - (b[0] === "") || b[1] - a[1]), at = new Map(values.map(([v], i) => [v, i])); // blank last
  const names = file.flag?.values || values, some = [...new Set((use || []).map((i) => at.get(names[i]?.[0])).filter((i) => i != null))].sort((a, b) => a - b); // by value: other columns can change the counts, so the order
  const kept = some.length && some.length < values.length ? some : null, on = kept && new Set(kept.map((i) => values[i][0]));
  const kind = mapping.ip && parseDcipRows(all, mapping).ipKind === "phase" ? { ipKind: "phase" } : {};
  return { ...file, all, flagCol: column, flag: { column, values, use: kept, ...kind, each: each.map((r) => [...r.slice(0, 7), at.get(r[7])]) }, rows: kept ? all.filter((r) => on.has(text(r[column]))) : all };
}

// the same for a file just read, with the choice made before for the same rows
export function flagEachKept(file, mapping, lines) {
  const f = flagEach(file, mapping), use = f.flag ? keptChoice(f.flag, lines) : null;
  return use ? flagEach(f, mapping, use) : f;
}

// a kept line back into the pane (dcip.js savedLineToFile), with every row behind its choice
export function savedFlagFile(entry) {
  const { flag } = entry, e = flag?.each;
  if (!e) { const s = savedLineToFile(entry); if (flag) s.file.flag = flag; return s; }
  const some = (k) => e.some((r) => r[k] != null), col = (k) => (some(k) ? e.map((r) => r[k]) : null);
  const { file, mapping } = savedLineToFile({ name: entry.name, readings: e.map((r) => r.slice(0, 4)), rho: col(4), ip: col(5), err: col(6), ipKind: flag.ipKind || "chargeability" });
  file.rows.forEach((r, i) => { r[flag.column] = flag.values[e[i][7]][0]; });
  return { file: flagEach({ ...file, flagCol: flag.column, flag }, mapping), mapping };
}
