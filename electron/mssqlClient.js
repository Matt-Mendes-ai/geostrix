// TASKS.csv #4318 — Microsoft SQL Server for the database connection (acQuire, Datashed, Geobank and other SQL Server drillhole databases), with
// "Windows login" (the signed-in Windows account, no password, as acQuire's ODBC data source uses) or "SQL login".
//
// The route, and why: Windows login has to sign in as the current Windows user (SSPI), which the pure-JS driver (tedious) cannot do. The native
// drivers (msnodesqlv8, odbc) can, but each is a C++ add-on that must be built for Electron 44's ABI on Windows, and an optional native
// dependency is one more thing that can break `npm ci` on the Linux build and the Node 22 CI. Instead, GeoStrix starts Windows PowerShell 5.1
// (in every Windows 10 / 11) once per connection and has it compile electron/mssqlWorker.cs against the .NET Framework's own
// System.Data.SqlClient: Integrated Security, SQL login, server\instance, ports, LocalDB ((localdb)\MSSQLLocalDB), Encrypt and
// ApplicationIntent=ReadOnly, with nothing added to node_modules. Its cost: about a second to start the worker at connect, and it needs
// PowerShell's full language mode (a computer locked to Constrained Language is told so). The worker is required only when SQL Server is
// picked (main.js makeDbClient); SQL Server is offered on Windows only.
//
// The password (SQL login) goes to the worker on its standard input, never on its command line. Rows come back as arrays, one JSON line per
// answer, and are turned into objects here (the shape pg / mysql2 give, so every handler and the renderer read them alike).
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const { EventEmitter } = require("events");

const START_TIMEOUT_MS = 90000; // compile + a LocalDB instance's first start

// Reads the C# source (base64, one line) from standard input, compiles it, then hands standard input / output to it.
const BOOT = [
  "$ErrorActionPreference = 'Stop'",
  "if ($ExecutionContext.SessionState.LanguageMode -ne 'FullLanguage') { '{\"ok\":false,\"code\":\"clm\",\"error\":\"PowerShell is in Constrained Language mode on this computer.\"}'; exit 1 }",
  "$enc = New-Object System.Text.UTF8Encoding $false",
  "$in = New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $enc)",
  "$out = New-Object System.IO.StreamWriter([Console]::OpenStandardOutput(), $enc)",
  "$src = [Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($in.ReadLine()))",
  "try { Add-Type -TypeDefinition $src -Language CSharp -ReferencedAssemblies System.Data, System.Xml, System.Web.Extensions }",
  "catch { $out.WriteLine('{\"ok\":false,\"code\":\"compile\",\"error\":' + (ConvertTo-Json ([string]$_.Exception.Message)) + '}'); $out.Flush(); exit 1 }",
  "[GsSqlWorker]::Run($in, $out)",
].join("\n");

const powershellPath = (env = process.env) => path.join(env.SystemRoot || env.windir || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
const encoded = (s) => Buffer.from(s, "utf16le").toString("base64");
const readSource = () => fs.readFileSync(path.join(__dirname, "mssqlWorker.cs"), "utf8");

// rows as arrays + field names -> objects keyed by name (a repeated name: the last one, as pg)
function asObjects(fields, rows) {
  return (rows || []).map((r) => { const o = {}; for (let i = 0; i < fields.length; i++) o[fields[i]] = r[i]; return o; });
}

// TASKS.csv #4318 (Main's addition) — a work computer's policy can stop the worker before it answers: PowerShell in Constrained Language mode
// (AppLocker / WDAC), Add-Type refused or its compiler blocked, or powershell.exe itself not allowed to run. Each is one plain line in the
// dialog; what PowerShell said is kept on the error (detail) for the log, not shown.
const BLOCKED = {
  clm: "PowerShell on this computer runs in Constrained Language mode (a company policy such as AppLocker), which stops GeoStrix's SQL Server reader: ask your IT team to allow it.",
  compile: "PowerShell on this computer would not build GeoStrix's SQL Server reader (often a company policy such as AppLocker, or an antivirus rule): ask your IT team to allow it.",
  start: "Windows PowerShell did not start GeoStrix's SQL Server reader on this computer (a company policy may block it): ask your IT team to allow it.",
};
function blockedError(code, detail) {
  const e = new Error(BLOCKED[code]);
  e.code = code;
  e.detail = String(detail || "").slice(0, 2000);
  return e;
}

function workerError(msg) {
  const e = new Error(msg.error || "SQL Server error.");
  if (msg.code != null) e.code = msg.code;
  return e;
}

// splits a byte stream into lines, decoding each whole line (a multi-byte character split across chunks stays intact)
function lineSplitter(onLine) {
  let parts = [];
  return (chunk) => {
    let start = 0, nl;
    while ((nl = chunk.indexOf(10, start)) !== -1) {
      parts.push(chunk.subarray(start, nl));
      const line = Buffer.concat(parts).toString("utf8").replace(/\r$/, "");
      parts = [];
      start = nl + 1;
      if (line.trim()) onLine(line);
    }
    if (start < chunk.length) parts.push(chunk.subarray(start));
  };
}

// config: { host, port?, database, auth: "windows" | "sql", user?, password?, ssl?, sslInsecure? } -> the common { raw, query, end } client
// (main.js) plus openCursor / fetch / closeCursor for the table import (dbGuard.js). spawnFn / source / platform / boot: for tests.
async function makeMssqlClient(config, { spawnFn = spawn, source = null, platform = process.platform, timeoutS = 120, connectTimeoutS = 20, boot = BOOT } = {}) {
  if (platform !== "win32") throw new Error("SQL Server connections need GeoStrix on Windows.");
  let child;
  try { child = spawnFn(powershellPath(), ["-NoLogo", "-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-EncodedCommand", encoded(boot)], { windowsHide: true, stdio: ["pipe", "pipe", "pipe"] }); }
  catch (e) { throw blockedError("start", e.message); }
  const raw = new EventEmitter();
  const pending = new Map();
  let nextId = 0, ready = null, closed = false, stderr = "";
  const fail = (err) => {
    if (ready) { ready.reject(err); ready = null; }
    for (const p of pending.values()) p.reject(err);
    pending.clear();
  };
  child.stderr.on("data", (d) => { stderr = (stderr + d.toString("utf8")).slice(-2000); });
  child.stdout.on("data", lineSplitter((line) => {
    let msg;
    try { msg = JSON.parse(line); } catch { return; } // not ours (PowerShell noise)
    if (ready && msg.id == null) { const r = ready; ready = null; if (msg.ok) r.resolve(); else r.reject(BLOCKED[msg.code] ? blockedError(msg.code, msg.error) : workerError(msg)); return; }
    const p = pending.get(String(msg.id));
    if (!p) return;
    pending.delete(String(msg.id));
    if (!msg.ok) { p.reject(workerError(msg)); return; }
    const fields = msg.fields || [];
    p.resolve({ rows: asObjects(fields, msg.rows), fields, rowCount: msg.rowCount ?? 0 });
  }));
  const onGone = (why) => {
    if (closed) return;
    closed = true;
    const tail = stderr.trim().split(/\r?\n/).filter(Boolean).slice(-3).join(" ");
    if (ready) fail(blockedError("start", `${why} ${stderr}`.trim())); // gone before its first answer: PowerShell never ran the worker
    fail(new Error(`The SQL Server connection stopped${why ? ` (${why})` : ""}.${tail ? ` ${tail}` : ""}`));
    if (raw.listenerCount("error")) raw.emit("error", new Error("SQL Server worker exited.")); // main.js listens once connected
  };
  child.on("error", (e) => onGone(e.message));
  child.on("close", (code) => onGone(code ? `exit ${code}` : "")); // close, not exit: after the last line it wrote has been read
  child.stdin.on("error", () => {}); // a write after the worker died: its exit handler has already answered

  const send = (obj) => { if (!closed) child.stdin.write(`${JSON.stringify(obj)}\n`); };
  const started = new Promise((resolve, reject) => { ready = { resolve, reject }; });
  const timer = setTimeout(() => { fail(new Error("SQL Server did not answer in time.")); try { child.kill(); } catch (_) { /* gone */ } }, START_TIMEOUT_MS);
  child.stdin.write(`${Buffer.from(source ?? readSource(), "utf8").toString("base64")}\n`);
  send({
    host: String(config.host || ""), port: config.port == null ? "" : String(config.port), database: String(config.database || ""),
    auth: config.auth === "sql" ? "sql" : "windows", user: config.auth === "sql" ? String(config.user || "") : "", password: config.auth === "sql" ? String(config.password || "") : "",
    ssl: !!config.ssl, sslInsecure: !!config.sslInsecure, timeoutS, connectTimeoutS,
  });
  try { await started; } catch (e) { try { child.kill(); } catch (_) { /* gone */ } throw e; } finally { clearTimeout(timer); }

  const request = (op, extra) => new Promise((resolve, reject) => {
    if (closed) { reject(new Error("This connection has been closed — reconnect and try again.")); return; }
    const id = String(++nextId);
    pending.set(id, { resolve, reject });
    send({ id, op, ...extra });
  });
  return {
    raw,
    query: (sql) => request("query", { sql: String(sql) }),
    openCursor: (sql) => request("open", { sql: String(sql) }),
    fetch: (n) => request("fetch", { n: Math.max(0, Math.floor(Number(n) || 0)) }),
    closeCursor: () => request("close", {}),
    end: async () => { if (closed) return; send({ op: "end" }); try { child.stdin.end(); } catch (_) { /* gone */ } setTimeout(() => { if (!closed) try { child.kill(); } catch (_) { /* gone */ } }, 3000).unref?.(); },
  };
}

module.exports = { makeMssqlClient, asObjects, lineSplitter, powershellPath, BOOT, BLOCKED };
