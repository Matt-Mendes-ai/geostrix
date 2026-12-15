// TASKS.csv #5187 (Codex audit 43, GS-522) — a surface sample below detection (bdl list or a '<' qualifier) came into surface_samples as a plain
// number. Both surface builders now add <element>_q beside each element that has a '<' / '>' anywhere, read by the same resolver as the drill
// assays, so a query can keep the measured results. Made-up samples.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";
import { createSurfaceSamplesTable } from "../src/lib/sqlSurfaceTable.js";

const SQL = await initSqlJs();
const elements = [{ symbol: "Zn" }, { symbol: "Au" }];
const samples = [
  { sample_id: "SS-001", x: 1, y: 2, medium: "soil", values: { Zn: 10, Au: 0.1 }, bdl: ["Zn"], qualifiers: { Zn: "<" } },
  { sample_id: "SS-002", x: 3, y: 4, medium: "soil", values: { Zn: 50, Au: 0.2 } },
  { sample_id: "SS-003", x: 5, y: 6, medium: "soil", values: { Zn: 9000, Au: 0.3 }, qualifiers: { Zn: ">" } },
];
const read = (db) => db.exec("SELECT sample_id, Zn, Zn_q FROM surface_samples ORDER BY sample_id")[0].values;
const want = [["SS-001", 10, "<"], ["SS-002", 50, null], ["SS-003", 9000, ">"]];

test("#5187 the workspace's surface table carries Zn_q (and none for Au, which has no flag)", async () => {
  const db = new SQL.Database();
  const tables = await buildTables(db, { surfaceSamples: samples, surfaceElements: elements });
  assert.deepEqual(read(db), want);
  assert.ok(!tables.find((t) => t.name === "surface_samples").columns.includes("Au_q"));
  db.close();
});

test("#5187 the other surface builder gives the same columns", () => {
  const db = new SQL.Database();
  createSurfaceSamplesTable(db, samples, elements);
  assert.deepEqual(read(db), want);
  db.close();
});

test("#5187 drill and surface queries agree on measured, below and above the limit", async () => {
  const db = new SQL.Database();
  await buildTables(db, {
    surfaceSamples: samples, surfaceElements: elements, assayElements: elements,
    assays: [{ hole_id: "DH-23-001", from: 0, to: 1, values: { Zn: 10 }, bdl: ["Zn"] }, { hole_id: "DH-23-001", from: 1, to: 2, values: { Zn: 50 } }, { hole_id: "DH-23-001", from: 2, to: 3, values: { Zn: 9000 }, qualifiers: { Zn: ">" } }],
  });
  const a = db.exec('SELECT Zn, Zn_q FROM assays ORDER BY "from"')[0].values, s = db.exec("SELECT Zn, Zn_q FROM surface_samples ORDER BY sample_id")[0].values;
  assert.deepEqual(a, s);
  db.close();
});
