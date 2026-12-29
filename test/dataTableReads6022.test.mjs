// TASKS.csv #6022 — the Data table reads a cell when it is shown, sorted, filtered or exported: opening it made an array for each of 111,000 assays and looked at every
// qualifier. What it gives is checked against the plain way it was worked out before: all the rows as arrays, one comparison per pair of cells.
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildTable, applyTable, parseColumnFilter } from "../src/lib/dataTable.js";
import { tableOf } from "../src/lib/rowTableBuild.js";

let seed = 11;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const pick = (a) => a[Math.floor(rnd() * a.length)];
const els = [{ symbol: "Au", unit: "ppm" }, { symbol: "Cu", unit: "%" }, { symbol: "Zn", unit: "%" }];
const assays = Array.from({ length: 400 }, (_, i) => {
  const a = { hole_id: pick(["DH-1", "DH-10", "DH-2", "dh-2"]), from: rnd() < 0.05 ? null : i, to: i + 1, sample_id: pick([`S${i}`, i, "", null]), values: {} };
  for (const e of els) if (rnd() < 0.7) a.values[e.symbol] = pick([0, 0.15, 0.2, 3, 12.5, +rnd().toPrecision(4)]);
  if (rnd() < 0.2) { delete a.values.Zn; a.notRead = { Zn: pick(["1.00-1.25", "NSS", "0.15 ?"]) }; }
  if (rnd() < 0.3) a.qualifiers = { Au: pick(["<", ">"]), Cu: pick(["<", null]) };
  if (rnd() < 0.1) a.bdl = ["Au"];
  if (rnd() < 0.6) a.attrs = pick([{ Zone: "West 10" }, { ZONE: "west 9", Target: "T1" }, { Zone: "" }]);
  return a;
});
const log = Array.from({ length: 300 }, (_, i) => ({ hole_id: pick(["A", "a2", "A10"]), from: i, to: i + 1, value: pick(["V1", 3, "v10", "v9", null, ""]), ...(rnd() < 0.5 ? { method: pick(["REG", "reg", "LAB-4"]) } : {}), ...(rnd() < 0.5 ? { recovery: pick([90, 2.5, null]) } : {}) }));
const store = { assays, assayElements: els, layers: { litho: log }, customLayers: [{ id: 1, name: "Log", rows: log }, { id: 2, name: "Columns", unit: "%", rows: tableOf(log) }] };

const isNum = (v) => typeof v === "number" && Number.isFinite(v);
const own = (a, name) => { const k = Object.keys(a.attrs || {}).find((x) => x.toLowerCase() === name.toLowerCase()); return k && a.attrs[k] !== "" ? String(a.attrs[k]) : null; };
function plainRows(t, source) { // each row as an array
  if (source !== "assays") return log.map((r) => t.columns.map((c) => r[c.key] ?? null));
  return assays.map((a) => t.columns.map((c) => (c.element ? a.values[c.element] ?? a.notRead?.[c.element] ?? null : c.key.startsWith("attr:") ? own(a, c.label) : a[c.key])));
}
function plainApply(t, rows, { filters = {}, search = "", sort = null }) {
  let out = rows.map((_, i) => i);
  for (const [ci, text] of Object.entries(filters)) { const p = parseColumnFilter(text, t.columns[ci].numeric); if (p) out = out.filter((i) => p(rows[i][ci])); }
  if (search) out = out.filter((i) => rows[i].some((v) => v != null && String(v).toLowerCase().includes(search.toLowerCase())));
  if (sort) out.sort((a, b) => {
    const x = rows[a][sort.col], y = rows[b][sort.col], bx = x == null || x === "", by = y == null || y === "";
    if (bx || by) return bx && by ? a - b : bx ? 1 : -1;
    const c = t.columns[sort.col].numeric && isNum(x) && isNum(y) ? x - y : String(x).localeCompare(String(y), undefined, { numeric: true });
    return c ? c * sort.dir : a - b;
  });
  return out;
}

test("#6022 every cell, and every order, filter and search, is what the rows held as arrays gave: assays, a log, a custom layer and one held as columns", () => {
  for (const source of ["assays", "litho", "custom:1", "custom:2"]) {
    const t = buildTable(source, store), rows = plainRows(t, source);
    assert.equal(t.n, rows.length);
    for (let i = 0; i < t.n; i++) for (let c = 0; c < t.columns.length; c++) assert.equal(t.cell(i, c), rows[i][c], `${source} row ${i}, ${t.columns[c].key}`);
    for (let col = -1; col < t.columns.length; col++) for (const dir of [1, -1]) for (const [filters, search] of [[{}, ""], [{ 1: ">= 40" }, ""], [{ 0: "!10", 2: "5..250" }, "1"], [{}, "west"]]) {
      const o = { filters, search, sort: col < 0 ? null : { col, dir } };
      assert.deepEqual(Array.from(applyTable(t, o)), plainApply(t, rows, o), `${source} ${JSON.stringify(o)}`);
    }
  }
});

test("#6022 a cell is flagged under detection by its '<' or the sample's list, and only where it holds a number", () => {
  const t = buildTable("assays", store);
  let flagged = 0;
  for (let i = 0; i < t.n; i++) t.columns.forEach((c, ci) => {
    const a = assays[i], q = a.qualifiers?.[c.element], want = !!c.element && isNum(a.values[c.element]) && (q === "<" || (q !== ">" && !!a.bdl?.includes(c.element)));
    assert.equal(t.below(i, ci), want, `row ${i}, ${c.key}`);
    if (want) flagged++;
  });
  assert.ok(flagged > 50, `${flagged} flagged cells`);
});

test("#6022 opening the table reads no grade and no qualifier, and a sort only its own column", () => {
  const seen = { grades: 0, flags: 0 };
  const watched = assays.map((a) => new Proxy(a, { get(o, k) { if (k === "values") seen.grades++; if (k === "qualifiers" || k === "bdl") seen.flags++; return o[k]; } }));
  const t = buildTable("assays", { ...store, assays: watched });
  assert.equal(applyTable(t, {}).length, watched.length);
  assert.deepEqual(seen, { grades: 0, flags: 0 });
  applyTable(t, { sort: { col: t.columns.findIndex((c) => c.element === "Au"), dir: -1 } });
  assert.deepEqual(seen, { grades: watched.length, flags: 0 });
});
