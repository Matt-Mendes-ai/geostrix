// TASKS.csv #5196 (Codex audit 43, GS-531) — a surface sample whose x or Au was spaces or a tab came into SQL as 0 (Number(" ") is 0). Both
// surface builders now trim a numeric string and leave a blank one NULL; a real 0 stays 0. Made-up samples.
import test from "node:test";
import assert from "node:assert/strict";
import initSqlJs from "sql.js";
import { buildTables } from "../src/lib/sqlTables.js";
import { createSurfaceSamplesTable } from "../src/lib/sqlSurfaceTable.js";

const SQL = await initSqlJs();
const elements = [{ symbol: "Au" }];
const samples = [
  { sample_id: "SS-001", x: "  ", y: 2, values: { Au: "\t" } },
  { sample_id: "SS-002", x: 0, y: " 3 ", values: { Au: 0 } },
  { sample_id: "SS-003", y: 4, values: { Au: " 1.5 " } },
];
const want = [["SS-001", null, 2, null], ["SS-002", 0, 3, 0], ["SS-003", null, 4, 1.5]];

test("#5196 the workspace's surface table: blanks NULL, zero kept, padded numbers read", async () => {
  const db = new SQL.Database();
  await buildTables(db, { surfaceSamples: samples, surfaceElements: elements });
  assert.deepEqual(db.exec("SELECT sample_id, x, y, Au FROM surface_samples ORDER BY sample_id")[0].values, want);
  db.close();
});

test("#5196 the other surface builder does the same", () => {
  const db = new SQL.Database();
  createSurfaceSamplesTable(db, samples, elements);
  assert.deepEqual(db.exec("SELECT sample_id, x, y, Au FROM surface_samples ORDER BY sample_id")[0].values, want);
  db.close();
});
