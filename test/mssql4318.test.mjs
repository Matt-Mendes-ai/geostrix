// TASKS.csv #4318 — SQL Server in the database connection: T-SQL for the table list / import (lib/dbSql.js), the read-only guard and the
// import's reader (electron/dbGuard.js), the profile check (lib/dbProfiles.js), the worker client with a stand-in PowerShell
// (electron/mssqlClient.js), and on Windows the real worker compiled by Windows PowerShell. With SQL Server Express LocalDB on this
// computer (sqllocaldb), a synthetic drillhole database is made, read through a view and dropped. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { quoteIdent, countSql, selectSql, chunkedReadPlan } from "../src/lib/dbSql.js";
import { profileProblem, cleanProfile } from "../src/lib/dbProfiles.js";

const require = createRequire(import.meta.url);
const { guardedQuery, sqlServerReadOnlyProblem } = require("../electron/dbGuard.js");
const { makeMssqlClient, lineSplitter, asObjects, powershellPath } = require("../electron/mssqlClient.js");

test("#4318 T-SQL: bracketed names, TOP, COUNT_BIG and the import's reader plan", () => {
  assert.equal(quoteIdent("mssql", "a]b"), "[a]]b]");
  assert.equal(countSql("mssql", "dbo", "collar"), "SELECT COUNT_BIG(*) AS n FROM [dbo].[collar];");
  assert.equal(selectSql("mssql", "dbo", "collar"), "SELECT * FROM [dbo].[collar];");
  assert.equal(selectSql("mssql", "dbo", "collar", 500), "SELECT TOP (500) * FROM [dbo].[collar];");
  const plan = chunkedReadPlan("mssql", "dbo", "vw_assay");
  assert.equal(plan.open, "DECLARE geostrix_import_cursor CURSOR FOR SELECT * FROM [dbo].[vw_assay];");
  assert.equal(plan.page(20000), "FETCH FORWARD 20000 FROM geostrix_import_cursor;");
  // the other engines are as they were
  assert.equal(selectSql("postgres", "public", "t", 5), 'SELECT * FROM "public"."t" LIMIT 5;');
  assert.match(chunkedReadPlan("postgres", "public", "t").open, /NO SCROLL CURSOR/);
});

test("#4318 the SQL box reads SQL Server with one SELECT / WITH and nothing that writes", () => {
  const ok = [
    "SELECT * FROM dbo.collar",
    "select hole_id, [update], update_date FROM [dbo].[survey];",
    "WITH a AS (SELECT 1 AS x) SELECT x FROM a",
    "SELECT 'DELETE FROM t; DROP TABLE x' AS note, N'it''s' AS s",
    "/* a /* nested */ comment */ SELECT 1 -- DELETE\n",
    'SELECT "set" FROM t WITH (NOLOCK) ORDER BY 1 OFFSET 0 ROWS FETCH NEXT 5 ROWS ONLY',
  ];
  for (const s of ok) assert.equal(sqlServerReadOnlyProblem(s), null, s);
  const bad = [
    ["DELETE FROM t", /SELECT/],
    ["SELECT 1 DELETE FROM t", /DELETE/], // two statements in one batch, no semicolon
    ["SELECT 1; SELECT 2", /one statement/],
    ["SELECT * INTO copy FROM t", /INTO/],
    ["WITH a AS (SELECT 1 AS x) UPDATE t SET y = 1", /UPDATE/],
    ["/**/ EXEC xp_cmdshell 'dir'", /SELECT/],
    ["SELECT 1 COMMIT", /COMMIT/],
    ["SELECT 'open", /not closed/],
    ["SELECT 1 /* open", /not closed/],
    ["", /SELECT/],
  ];
  for (const [s, re] of bad) assert.match(sqlServerReadOnlyProblem(s) || "", re, s);
});

function fakeClient() {
  const calls = [];
  const r = (x) => ({ rows: [x], fields: ["v"], rowCount: 1 });
  return {
    calls,
    entry: {
      safeConfig: { engine: "mssql" },
      client: {
        query: async (s) => { calls.push(["query", s]); return r(s); },
        openCursor: async (s) => { calls.push(["open", s]); return r(0); },
        fetch: async (n) => { calls.push(["fetch", n]); return r(n); },
        closeCursor: async () => { calls.push(["close"]); return r(0); },
      },
    },
  };
}

test("#4318 guardedQuery: SQL Server statements are checked, and the import's statements drive the worker's reader", async () => {
  const f = fakeClient();
  await guardedQuery(f.entry, "SELECT 1");
  await assert.rejects(guardedQuery(f.entry, "DELETE FROM t"), /SELECT/);
  assert.deepEqual(f.calls, [["query", "SELECT 1"]]); // the refused one never reached the server
  const step = { importStep: true };
  const plan = chunkedReadPlan("mssql", "dbo", "collar");
  await assert.rejects(guardedQuery(f.entry, plan.open, step), /not open/);
  await guardedQuery(f.entry, plan.begin, step);
  await guardedQuery(f.entry, plan.open, step);
  await guardedQuery(f.entry, plan.page(3), step);
  await assert.rejects(guardedQuery(f.entry, "SELECT 2"), /import is running/);
  await assert.rejects(guardedQuery(f.entry, "DECLARE geostrix_import_cursor CURSOR FOR SELECT * FROM [dbo].[t]; DELETE FROM t;", step), /may not/);
  await guardedQuery(f.entry, plan.close, step);
  await guardedQuery(f.entry, plan.end, step);
  await guardedQuery(f.entry, "SELECT 3");
  assert.deepEqual(f.calls.slice(1), [["open", "SELECT * FROM [dbo].[collar]"], ["fetch", 3], ["close"], ["close"], ["query", "SELECT 3"]]);
});

test("#4318 a SQL Server profile: Windows login needs no user, the port may stay empty, auth is kept", () => {
  const p = { name: "x", engine: "mssql", host: "SERVER\\INSTANCE", port: "", database: "drill" };
  assert.equal(profileProblem({ ...p, auth: "windows" }), null);
  assert.match(profileProblem({ ...p, auth: "sql" }), /user name/);
  assert.equal(profileProblem({ ...p, auth: "sql", user: "reader" }), null);
  assert.match(profileProblem({ ...p, auth: "windows", port: "99999" }), /port/);
  assert.match(profileProblem({ ...p, engine: "postgres", port: "", user: "u" }), /port/); // the other engines still need one
  assert.equal(cleanProfile({ ...p, auth: "windows", password: "secret" }).auth, "windows");
  assert.equal(cleanProfile({ ...p, password: "secret" }).password, undefined);
});

test("#4318 line splitting keeps a multi-byte character split across chunks; rows become objects", () => {
  const lines = [];
  const feed = lineSplitter((l) => lines.push(l));
  const b = Buffer.from('{"a":"é"}\n{"b":1}\r\n', "utf8");
  feed(b.subarray(0, 8)); feed(b.subarray(8, 12)); feed(b.subarray(12));
  assert.deepEqual(lines, ['{"a":"é"}', '{"b":1}']);
  assert.deepEqual(asObjects(["hole", "x"], [["H1", 1.5], ["H2", null]]), [{ hole: "H1", x: 1.5 }, { hole: "H2", x: null }]);
});

// a stand-in for Windows PowerShell running the worker
function fakeSpawn(answer) {
  const seen = { args: null, lines: [] };
  const spawnFn = (_cmd, args) => {
    seen.args = args;
    const child = new EventEmitter();
    child.stdout = new EventEmitter();
    child.stderr = new EventEmitter();
    child.kill = () => setImmediate(() => child.emit("close", 1));
    let buf = "";
    child.stdin = new EventEmitter();
    child.stdin.end = () => setImmediate(() => child.emit("close", 0));
    child.stdin.write = (s) => {
      buf += s;
      let i;
      while ((i = buf.indexOf("\n")) !== -1) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        seen.lines.push(line);
        if (seen.lines.length === 1) continue; // the C# source
        const out = answer(JSON.parse(line), child);
        if (out) setImmediate(() => child.stdout.emit("data", Buffer.from(`${JSON.stringify(out)}\n`)));
      }
      return true;
    };
    return child;
  };
  return { spawnFn, seen };
}

test("#4318 the worker client: password on standard input only, rows as objects, errors with their number", async () => {
  const { spawnFn, seen } = fakeSpawn((m) => {
    if (m.host) return { ok: true };
    if (m.sql === "SELECT bad") return { id: m.id, ok: false, error: "Invalid column name 'bad'.", code: 207 };
    return { id: m.id, ok: true, fields: ["hole_id", "depth"], rows: [["H-001", 120.5]], rowCount: 1 };
  });
  const c = await makeMssqlClient({ host: "SRV", database: "d", auth: "sql", user: "u", password: "pw-123" }, { spawnFn, platform: "win32", source: "// test" });
  assert.ok(!seen.args.join(" ").includes("pw-123"));
  assert.equal(JSON.parse(seen.lines[1]).password, "pw-123");
  assert.deepEqual(await c.query("SELECT 1"), { rows: [{ hole_id: "H-001", depth: 120.5 }], fields: ["hole_id", "depth"], rowCount: 1 });
  await assert.rejects(c.query("SELECT bad"), (e) => e.code === 207 && /Invalid column/.test(e.message));
  // a Windows login sends no user or password even when the form held some
  const w = fakeSpawn((m) => (m.host ? { ok: true } : null));
  await makeMssqlClient({ host: "SRV", database: "d", auth: "windows", user: "u", password: "pw" }, { spawnFn: w.spawnFn, platform: "win32", source: "// test" });
  const cfg = JSON.parse(w.seen.lines[1]);
  assert.equal(cfg.auth, "windows"); assert.equal(cfg.user, ""); assert.equal(cfg.password, "");
});

test("#4318 the worker client: a failed sign-in rejects; a worker that dies rejects what waits and tells main", async () => {
  const bad = fakeSpawn((m) => (m.host ? { ok: false, error: "Login failed for user 'X'.", code: 18456 } : null));
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: bad.spawnFn, platform: "win32", source: "//" }), (e) => e.code === 18456);
  const dying = fakeSpawn((m, child) => { if (m.host) return { ok: true }; setImmediate(() => child.emit("close", 3)); return null; });
  const c = await makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: dying.spawnFn, platform: "win32", source: "//" });
  let told = false;
  c.raw.on("error", () => { told = true; });
  await assert.rejects(c.query("SELECT 1"), /stopped/);
  assert.ok(told);
  await assert.rejects(c.query("SELECT 1"), /closed/);
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { platform: "linux" }), /Windows/);
});

const win = process.platform === "win32";
test("#4318 on Windows the real worker compiles in Windows PowerShell and reports a server it cannot reach", { skip: !win && "SQL Server is read through Windows PowerShell", timeout: 60000 }, async () => {
  await assert.rejects(makeMssqlClient({ host: "127.0.0.1", port: "1", database: "x" }, { connectTimeoutS: 2 }), (e) => {
    assert.notEqual(e.code, "compile", e.message);
    assert.match(e.message, /SQL Server|network/i);
    return true;
  });
});

// Main's addition: a work PC's policy (Constrained Language mode, AppLocker, an antivirus rule) stops the worker before it answers. Each case is
// one plain line for the dialog, with what PowerShell said kept as detail, never shown.
const STACK = "Add-Type : Cannot add type. Definition of new types is not supported in this language mode.\r\nAt line:7 char:7\r\n+ try { Add-Type -TypeDefinition $src ...\r\n    + CategoryInfo          : PermissionDenied: (:) [Add-Type], PSNotSupportedException\r\n    + FullyQualifiedErrorId : CannotDefineNewType,Microsoft.PowerShell.Commands.AddTypeCommand";
const oneLine = (e, code) => {
  assert.equal(e.code, code);
  assert.ok(!/\r|\n|CategoryInfo|At line|FullyQualifiedErrorId/.test(e.message), e.message);
  assert.match(e.message, /IT team/);
  return true;
};
test("#4318 a policy that stops the worker gives one plain line: Constrained Language, refused compile, PowerShell not run", async () => {
  const clm = fakeSpawn((m) => (m.host ? { ok: false, code: "clm", error: "PowerShell is in Constrained Language mode on this computer." } : null));
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: clm.spawnFn, platform: "win32", source: "//" }), (e) => oneLine(e, "clm") && /Constrained Language/.test(e.message));
  const comp = fakeSpawn((m) => (m.host ? { ok: false, code: "compile", error: STACK } : null));
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: comp.spawnFn, platform: "win32", source: "//" }), (e) => oneLine(e, "compile") && e.detail.includes("CannotDefineNewType"));
  // powershell.exe blocked by AppLocker: it exits at once with a message on standard error and never answers
  const gone = fakeSpawn(() => null);
  const spawnGone = (...a) => { const c = gone.spawnFn(...a); setImmediate(() => { c.stderr.emit("data", Buffer.from(`This program is blocked by group policy.\r\n${STACK}`)); c.emit("close", 1); }); return c; };
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: spawnGone, platform: "win32", source: "//" }), (e) => oneLine(e, "start") && /group policy/.test(e.detail));
  const throws = () => { throw Object.assign(new Error("spawn EACCES"), { code: "EACCES" }); };
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { spawnFn: throws, platform: "win32", source: "//" }), (e) => oneLine(e, "start"));
});

test("#4318 on Windows, real PowerShell in Constrained Language mode and a refused compile give those lines", { skip: !win && "Windows PowerShell only", timeout: 60000 }, async () => {
  const { BOOT, BLOCKED } = require("../electron/mssqlClient.js");
  // the language mode a policy would set, set by the session itself before GeoStrix's boot runs
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { boot: `$ExecutionContext.SessionState.LanguageMode = 'ConstrainedLanguage'\n${BOOT}` }), (e) => oneLine(e, "clm") && e.message === BLOCKED.clm);
  await assert.rejects(makeMssqlClient({ host: "SRV", database: "d" }, { source: "this is not C#" }), (e) => oneLine(e, "compile") && e.detail.length > 0);
});

// SQL Server Express LocalDB (Microsoft's free local server), when this computer has it. The test database is made and dropped through a plain
// SqlClient connection of its own (statements GeoStrix's guard keeps out of the SQL box), then read the way GeoStrix reads it.
const LOCALDB = "(localdb)\\MSSQLLocalDB";
// SqlLocalDB.exe is not on PATH after its installer: also look in the SQL Server tools folders (found in the live check)
let localDbExe = null;
const hasLocalDb = (() => {
  if (!win) return false;
  const works = (exe) => { try { execFileSync(exe, ["info"], { stdio: "pipe", windowsHide: true }); localDbExe = exe; return true; } catch { return false; } };
  if (works("sqllocaldb")) return true;
  const root = join(process.env.ProgramFiles || "C:/Program Files", "Microsoft SQL Server");
  try { return readdirSync(root).some((v) => works(join(root, v, "Tools", "Binn", "SqlLocalDB.exe"))); } catch { return false; }
})();
// TASKS.csv #5279 — the file took 137 s alone and failed at 174 s in a loaded full gate: LocalDB's own start (it stops itself when idle) and every PowerShell
// round trip are what load slows, not the work under test. So the instance is started first, one trivial round trip is timed, and the waits below (the admin
// calls' time limit and connect timeout) are that many times longer than on an idle machine, at most 4 times; a hang still fails, at the longer wait.
let slow = 1;
function adminExec(database, sql) {
  const ps = `$c = New-Object System.Data.SqlClient.SqlConnection('Data Source=${LOCALDB};Integrated Security=True;Initial Catalog=${database};Connect Timeout=${Math.ceil(60 * slow)}'); $c.Open(); $m = $c.CreateCommand(); $m.CommandText = [Console]::In.ReadToEnd(); [void]$m.ExecuteNonQuery(); $c.Close()`;
  execFileSync(powershellPath(), ["-NoProfile", "-NonInteractive", "-Command", ps], { input: sql, windowsHide: true, stdio: ["pipe", "pipe", "pipe"], timeout: Math.ceil(120000 * slow) });
}
function warmLocalDb() {
  try { execFileSync(localDbExe, ["start", "MSSQLLocalDB"], { stdio: "pipe", windowsHide: true, timeout: 300000 }); } catch { /* already running, or the first adminExec says why */ }
  const t = Date.now();
  adminExec("master", "SELECT 1"); // the first connection also loads SqlClient and wakes the instance
  slow = Math.min(4, Math.max(1, (Date.now() - t) / 1000 / 6)); // an idle machine does it in about 5 s
  return slow;
}
// the worker's first start (a C# compile, then the instance's first connection) has its own 90 s limit in the product: once more if only that limit was hit
async function connect(config) {
  try { return await makeMssqlClient(config); } catch (e) { if (!/did not answer in time/.test(e.message)) throw e; return makeMssqlClient(config); }
}
test("#4318 LocalDB: Windows login, tables and a view listed, a SELECT on the view, the import's reader in pages", { skip: !hasLocalDb && "no SQL Server Express LocalDB on this computer (sqllocaldb)", timeout: 600000 }, async () => {
  warmLocalDb();
  const db = `geostrix_test_${process.pid}`;
  adminExec("master", `IF DB_ID('${db}') IS NOT NULL DROP DATABASE [${db}]; CREATE DATABASE [${db}];`);
  try {
    adminExec(db, `CREATE TABLE dbo.collar (hole_id nvarchar(20) PRIMARY KEY, easting float, northing float, rl float, depth float);
      INSERT INTO dbo.collar VALUES (N'SYN-01', 500000, 6250000, 1200.5, 150), (N'SYN-02', 500100, 6250050, 1190, 220.25), (N'SYN-03', 500200, 6250100, 1185, 90);`);
    adminExec(db, "CREATE VIEW dbo.vw_collar_deep AS SELECT hole_id, depth, CAST('2024-05-06T07:08:09' AS datetime2) AS logged FROM dbo.collar WHERE depth > 100");
    const c = await connect({ host: LOCALDB, database: db });
    const entry = { client: c, safeConfig: { engine: "mssql" } };
    try {
      const info = await c.query("SELECT DB_NAME() AS db, SUSER_SNAME() AS usr");
      assert.equal(info.rows[0].db, db);
      assert.match(info.rows[0].usr, /\\/); // DOMAIN\user: the signed-in Windows account
      const tables = await c.query("SELECT TABLE_SCHEMA AS table_schema, TABLE_NAME AS table_name, TABLE_TYPE AS table_type FROM INFORMATION_SCHEMA.TABLES ORDER BY TABLE_SCHEMA, TABLE_NAME");
      assert.deepEqual(tables.rows.map((t) => `${t.table_schema}.${t.table_name}:${t.table_type}`), ["dbo.collar:BASE TABLE", "dbo.vw_collar_deep:VIEW"]);
      const view = await guardedQuery(entry, "SELECT * FROM dbo.vw_collar_deep ORDER BY hole_id");
      assert.deepEqual(view.rows, [{ hole_id: "SYN-01", depth: 150, logged: "2024-05-06T07:08:09" }, { hole_id: "SYN-02", depth: 220.25, logged: "2024-05-06T07:08:09" }]);
      const n = await guardedQuery(entry, countSql("mssql", "dbo", "collar"));
      assert.equal(Number(n.rows[0].n), 3);
      await assert.rejects(guardedQuery(entry, "SELECT 1 DELETE FROM dbo.collar"), /DELETE/);
      const plan = chunkedReadPlan("mssql", "dbo", "collar");
      const step = { importStep: true };
      await guardedQuery(entry, plan.begin, step);
      await guardedQuery(entry, plan.open, step);
      const p1 = await guardedQuery(entry, plan.page(2), step);
      const p2 = await guardedQuery(entry, plan.page(2), step);
      await guardedQuery(entry, plan.close, step);
      await guardedQuery(entry, plan.end, step);
      assert.deepEqual([p1.rows.length, p2.rows.length], [2, 1]);
      assert.deepEqual(p1.fields, ["hole_id", "easting", "northing", "rl", "depth"]);
      // the worker's own rolled-back transaction: even a statement past the guard changes nothing
      await c.query("DELETE FROM dbo.collar");
      assert.equal(Number((await c.query("SELECT COUNT(*) AS n FROM dbo.collar")).rows[0].n), 3);
    } finally { await c.end(); }
  } finally {
    adminExec("master", `ALTER DATABASE [${db}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${db}];`);
  }
});


// found in the live check: a refused / failed query went to `status`, which only the Connection step shows, and switched Run query off
test("#4318 the Data step shows why a query failed and keeps Run query on", async () => {
  const { readFileSync } = await import("node:fs");
  const s = readFileSync(new URL("../src/components/DatabaseConnectModal.jsx", import.meta.url), "utf8");
  assert.match(s, /else setQueryError\(res\.error\)/);
  assert.doesNotMatch(s, /setStatus\(\{ ok: false, error: res\.error \}\)/);
  assert.match(s, /onClick=\{run\} disabled=\{running\}/); // #5779: the query is only on screen once connected
  assert.match(s, /\{queryError && <div role="alert"/);
});

test("#4318 a MySQL or Postgres connection on SQL Server's port 1433 is pointed at the SQL Server engine", () => {
  const { sqlServerPortHint } = require("../electron/dbConfig.js");
  assert.match(sqlServerPortHint({ engine: "mysql", port: 1433 }), /choose SQL Server/);
  assert.match(sqlServerPortHint({ engine: "postgres", port: "1433" }), /1433/);
  assert.equal(sqlServerPortHint({ engine: "mysql", port: 3306 }), "");
  assert.equal(sqlServerPortHint({ engine: "mssql", port: 1433 }), "");
});
