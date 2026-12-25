// TASKS.csv #5770 — "Reload from database" said "240 row(s) pulled (the layer had 480 row(s) before)" for a table that had not changed: the first
// figure counted the table's rows, the second the rows of every channel's layer (or, for a log layer, rows that came from files too). Now both
// count the table: the last pull's figure is kept on the import record and said only when the table gives fewer. Synthetic rows only.
import test from "node:test";
import assert from "node:assert/strict";
import { app, asked, tables, cleanUp } from "./helpers/dbReloadHarness.mjs";

test.after(cleanUp);

const HOLES = [{ hole_id: "SYN-1", x: 500000, y: 6200000, z: 1000, length: 100 }, { hole_id: "SYN-2", x: 500100, y: 6200000, z: 1000, length: 100 }];
const log = (n) => Array.from({ length: n }, (_, i) => ({ hole_id: `SYN-${1 + (i % 2)}`, depth: i + 1, gamma: 100 + i, res: 5 + i }));
const reloadLine = async (a) => { a.state.notices.length = 0; await a.reload(); return a.state.notices.map((n) => n.text || n.message || String(n)).join(" | "); };

test("#5770 two channels from one table: an unchanged table is not said to have lost rows; a shorter one is", async () => {
  tables.log_tbl = log(6);
  const a = await app({ collars: HOLES.map((c) => ({ ...c })) });
  await a.dialogImport(asked("log_tbl", "custom", { hole_id: "hole_id", depth: "depth" }, { logChannels: ["gamma", "res"] }));
  assert.deepEqual(a.state.customLayers.map((l) => l.rows.length), [6, 6]);
  const same = await reloadLine(a);
  assert.match(same, /6 row\(s\) pulled\./);
  assert.doesNotMatch(same, /before|last pull/);
  tables.log_tbl = log(8);
  assert.doesNotMatch(await reloadLine(a), /before|last pull/, "more rows: nothing to warn about");
  tables.log_tbl = log(4);
  assert.match(await reloadLine(a), /4 row\(s\) pulled \(the last pull had 8\)\./);
});

test("#5770 a record from before the count was kept says only what it pulled", async () => {
  tables.log_tbl = log(6);
  const a = await app({ collars: HOLES.map((c) => ({ ...c })) });
  await a.dialogImport(asked("log_tbl", "custom", { hole_id: "hole_id", depth: "depth" }, { logChannels: ["gamma"] }));
  a.state.dbImports = a.state.dbImports.map(({ pulled, ...rec }) => rec);
  tables.log_tbl = log(4);
  const line = await reloadLine(a);
  assert.match(line, /4 row\(s\) pulled\./);
  assert.doesNotMatch(line, /before|last pull/);
});
