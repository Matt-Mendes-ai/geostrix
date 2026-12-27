import React, { useEffect, useState } from "react";
import { useTablePull, ROW_WARN_THRESHOLD } from "../lib/useTablePull.js"; // TASKS.csv #921 / #925
import { profileProblem } from "../lib/dbProfiles.js"; // TASKS.csv #1267
import TablePullConfirm from "./TablePullConfirm.jsx";
import { Loader2, Trash2 } from "./icons.js";
import { dbLiveQuery, dbLiveListTables, dbPasswordStatus, dbForgetPassword } from "../lib/desktop.js";
import { useStore } from "../lib/store.jsx";
import { useSavedQueries } from "../lib/useSavedQueries.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import PromptModal from "./PromptModal.jsx";
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { Field } from "./toolParts.jsx"; // TASKS.csv #5779
// TASKS.csv #3926 — NumberInput hands back a number (null when emptied); the handlers here read e.target.value, so it goes back to them as text
const asEvent = (fn) => (v) => fn({ target: { value: v == null ? "" : String(v) } });
// TASKS.csv #4318 — SQL Server is read through Windows' own PowerShell and .NET (electron/mssqlClient.js): offered on Windows only
const ON_WINDOWS = typeof navigator !== "undefined" && /Windows/i.test(navigator.userAgent || "");

// TASKS.csv #925 / #921 — clicking a table imports ALL of it through the Browser panel's guard rails (count first,
// confirm when large, chunked cursor reads: lib/useTablePull.js). It used to write `SELECT * ... LIMIT 500` into the
// query box, and since #917 hands assay tables to Geochem, those 500 rows reached the assay dialog unannounced (review
// #918); Geochem's variant dropped the LIMIT and pulled everything in one query. `initialSql`: the query box's start.
export default function DatabaseConnectModal({ onCancel, onResults, initialSql = "SELECT * FROM lithology LIMIT 500;" }) {
  const { dbConnections, setDbConnections, liveDbConnections, connectDb } = useStore();
  // TASKS.csv #177 — engine picker, MySQL/MariaDB added alongside the original Postgres-only path
  // (Matt confirmed MySQL as the priority engine over SQL Server/Oracle/SQLite). "postgres" stays the
  // default for a brand-new form and is what an old saved connection profile with no engine field at
  // all falls back to, so nothing about an existing saved Postgres connection changes.
  const DEFAULT_PORT = { postgres: 5432, mysql: 3306, mssql: "" }; // #4318 — SQL Server's port may stay empty (a named instance or LocalDB finds its own)
  // TASKS.csv #5779 — with a connection already open, the window starts on its tables: the one opened last
  const [conn, setConn] = useState(() => { const [name, live] = Object.entries(liveDbConnections).sort((a, b) => b[1].connectedAt - a[1].connectedAt)[0] || []; return live ? { id: live.id, info: live.info, name } : null; }); // { id, info, name, reused? }: whose tables are shown
  const [login, setLogin] = useState(!conn);
  const [config, setConfig] = useState(() => ({ name: "", engine: "postgres", host: "localhost", port: 5432, database: "", user: "", ssl: false, ...(conn && (dbConnections.find((c) => c.name === conn.name) || { ...liveDbConnections[conn.name].config, name: conn.name })), password: "" }));
  const [error, setError] = useState(null); // why the last Connect failed
  const [testing, setTesting] = useState(false);
  const tsqlStart = initialSql.replace(/^SELECT \* FROM (\S+) LIMIT (\d+);$/i, "SELECT TOP ($2) * FROM $1;"); // #4318 — T-SQL has TOP, not LIMIT
  const [sql, setSql] = useState(config.engine === "mssql" ? tsqlStart : initialSql);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null); // {rows, fields}
  const [queryError, setQueryError] = useState(null); // #4318 — why the last Run query failed (shown under the query)
  const [tables, setTables] = useState(null);
  const [tablesError, setTablesError] = useState(null);
  const listTables = async (id) => { const t = await dbLiveListTables(id); if (t.ok) setTables(t.tables); setTablesError(t.ok ? null : t.error); };
  useEffect(() => { if (conn) listTables(conn.id); }, []);
  // TASKS.csv #12 — saved query library, not just the last-typed SQL. Cross-project, cross-connection
  // (a saved query is just text — it's up to the user to point it at a compatible schema), so this is
  // independent of `config`/`dbConnections` above.
  const { queries: savedQueries, saveQuery, removeQuery } = useSavedQueries();
  const [savePromptOpen, setSavePromptOpen] = useState(false);
  // TASKS.csv #206 — "the database stays connected... so I don't have [to] enter the password
  // everytime." connectDb() (see store.jsx) reuses an already-live connection for this name instead of
  // opening a new one, so once connected here the SAME live connection also shows up (and stays open)
  // in the new Browser panel, and vice-versa — one shared live-connection pool, not two separate ones.

  const set = (k, v) => setConfig((p) => ({ ...p, [k]: v }));
  const [pullError, setPullError] = useState(null);
  const { pending, setPending, busyTable, pickTable, fetchTable } = useTablePull({ liveId: conn?.id, profile: config, onRows: onResults, setError: setPullError });
  // TASKS.csv #621 — is a password remembered (OS-encrypted, this computer only) for exactly this login?
  const [pw, setPw] = useState({ saved: false, available: false });
  const loginKey = `${config.engine}|${config.host}|${config.port}|${config.database}|${config.user}`;
  useEffect(() => {
    let live = true;
    dbPasswordStatus(config).then((r) => { if (live) setPw(r || { saved: false, available: false }); });
    return () => { live = false; };
  }, [loginKey]);
  const forgetPassword = async () => { await dbForgetPassword(config); setPw((p) => ({ ...p, saved: false })); set("rememberPassword", false); };

  const loadSaved = (name) => {
    const saved = dbConnections.find((c) => c.name === name);
    if (!saved) return;
    setConfig((p) => ({ ...p, engine: "postgres", ...saved, password: "" }));
    startSql(saved.engine);
  };
  const startSql = (engine) => setSql((q) => (q === initialSql || q === tsqlStart ? (engine === "mssql" ? tsqlStart : initialSql) : q));
  const setEngine = (engine) => {
    setConfig((p) => ({ ...p, engine, port: String(p.port) === String(DEFAULT_PORT[p.engine]) ? DEFAULT_PORT[engine] : p.port, ...(engine === "mssql" && !p.auth ? { auth: "windows" } : {}) }));
    startSql(engine);
  };
  const windowsLogin = config.engine === "mssql" && config.auth !== "sql"; // #4318 — the signed-in Windows account: no user or password

  const connect = async () => {
    const problem = profileProblem(config); // #1267
    if (problem) { setError(tr(problem)); return; }
    setTesting(true); setError(null);
    const res = await connectDb(config);
    setTesting(false);
    if (!res.ok) setError(res.error);
    else {
      if (res.passwordSaved) setPw((p) => ({ ...p, saved: true })); // #621
      // save profile without the password
      const { password, ...safe } = config;
      setDbConnections((prev) => {
        const others = prev.filter((c) => c.name !== config.name);
        return config.name ? [...others, safe] : others;
      });
      if (res.id !== conn?.id) { setTables(null); setTablesError(null); setResult(null); setQueryError(null); setPullError(null); setPending(null); } // another database: nothing of the last one's stays
      setConn({ id: res.id, info: res.info, name: config.name, reused: res.reused });
      setLogin(false);
      listTables(res.id);
    }
  };

  const run = async () => {
    setRunning(true); setQueryError(null);
    const res = await dbLiveQuery(conn.id, sql);
    setRunning(false);
    if (res.ok) setResult(res);
    // TASKS.csv #4318 (live check) — a refused or failed query is said under the query (the guard's reason was never seen), and Run stays on
    else setQueryError(res.error);
  };

  const useResults = () => {
    if (!result || !result.rows.length) return;
    onResults({ headers: result.fields, rows: result.rows, sourceName: `db:${config.database} (query)` }); // #953 — not a table's name
  };

  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Connect to database")}</summary>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5 }}>{tr("Connects to the database directly, not through DBeaver. The password is used for this session only unless you tick \"Remember the password\" (then it is kept encrypted on this computer, never in the project file). Once connected, it stays open in the Browser panel for the session, so you are not asked again until you disconnect.")}</div>
      <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.5, marginTop: 6 }}>{tr("GeoStrix opens the database read-only, one statement at a time, and stops any query after 2 minutes. This guards against accidental changes but is not a security boundary: for a real guarantee, connect as a database user with read permission only.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 16, Matt's yes of 2026-12-27) — the login first; connected, it is one line and the tables and the query take the window
  const wrap = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  const loginForm = () => (
    <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      {dbConnections.length > 0 && (
        <select aria-label={tr("— saved connections —")} onChange={(e) => loadSaved(e.target.value)} style={inp}>
          <option value="">{tr("— saved connections —")}</option>
          {dbConnections.map((c) => <option key={c.name} value={c.name}>{c.name}</option>)}
        </select>
      )}
      <div style={grid2}>
        <Field label={tr("Connection name")}>
          <input value={config.name} onChange={(e) => set("name", e.target.value)} placeholder={tr("My Database")} style={inp} />
        </Field>
        <Field label={tr("Engine")}>
          <select aria-label={tr("Database type")} value={config.engine} onChange={(e) => setEngine(e.target.value)} style={inp}>
            <option value="postgres">{tr("PostgreSQL")}</option>
            <option value="mysql">{tr("MySQL / MariaDB")}</option>
            {(ON_WINDOWS || config.engine === "mssql") && <option value="mssql">{tr("SQL Server")}</option>}
          </select>
        </Field>
        <Field label={tr("Host")}>
          <input value={config.host} onChange={(e) => set("host", e.target.value)} style={inp} />
        </Field>
        <Field label={tr("Port")}>
          <NumberInput allowEmpty value={config.port} onChange={asEvent((e) => set("port", e.target.value))} style={inp} />
        </Field>
        <Field label={tr("Database")}>
          <input value={config.database} onChange={(e) => set("database", e.target.value)} style={inp} />
        </Field>
        {config.engine !== "mssql" ? <span /> : (
          <Field label={tr("Authentication")}>
            <select aria-label={tr("Authentication")} value={windowsLogin ? "windows" : "sql"} onChange={(e) => set("auth", e.target.value)} style={inp}>
              <option value="windows">{tr("Windows login")}</option>
              <option value="sql">{tr("SQL login")}</option>
            </select>
          </Field>
        )}
        {!windowsLogin && (
          <>
            <Field label={tr("User")}>
              <input value={config.user} onChange={(e) => set("user", e.target.value)} style={inp} />
            </Field>
            <Field label={tr("Password")}>
              <input type="password" value={config.password} onChange={(e) => set("password", e.target.value)} style={inp}
                placeholder={pw.saved ? tr("Saved on this computer — leave empty") : ""} aria-describedby="db-pw-note" />
            </Field>
          </>
        )}
      </div>
      {/* TASKS.csv #621 — opt-in remembered password */}
      {!windowsLogin && <div id="db-pw-note" style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
        {pw.saved ? (
          <>
            <span style={{ flex: 1 }}>{tr("A password is saved on this computer for this login (encrypted with your Windows account). Leave the box empty to use it.")}</span>
            <button className="gs-btn gs-btn--sm" type="button" onClick={forgetPassword}>{tr("Forget it")}</button>
          </>
        ) : pw.available ? (
          <label style={{ display: "flex", alignItems: "flex-start", gap: 6 }} title={tr("Kept encrypted by the operating system (Windows: only your Windows account on this computer can read it), in GeoStrix's own settings folder — never in the project file. Untick and use Forget to remove it.")}>
            <input type="checkbox" checked={!!config.rememberPassword} onChange={(e) => set("rememberPassword", e.target.checked)} style={{ marginTop: 2 }} />
            <span>{tr("Remember the password on this computer (encrypted, never in the project file)")}</span>
          </label>
        ) : (
          <span>{tr("The password is used for this session only (remembering it needs the desktop app with an OS key store).")}</span>
        )}
      </div>}
      <label style={{ display: "flex", alignItems: "center", gap: 6, ...wrap }}>
        <input type="checkbox" checked={config.ssl} onChange={(e) => set("ssl", e.target.checked)} />{tr("Use SSL (server certificate is verified)")}</label>
      {/* TASKS.csv #348 — verification is the default; skipping it is an explicit, labelled choice. */}
      {config.ssl && (
        <label style={{ display: "flex", alignItems: "flex-start", gap: 6, ...wrap, color: config.sslInsecure ? "var(--color-danger-icon-strong)" : "var(--color-text-muted)" }}>
          <input type="checkbox" checked={!!config.sslInsecure} onChange={(e) => set("sslInsecure", e.target.checked)} style={{ marginTop: 2 }} />
          <span>{tr("Trust a self-signed / unverified certificate (insecure: on a shared network, someone else could pose as this server and capture the password)")}</span>
        </label>
      )}
      <div style={{ ...wrap, color: "var(--color-text-muted)" }}>{/* TASKS.csv #477 — honest wording: the read-only session is a guard, not a guarantee */}{tr("Read-only guard, not a security boundary: connect as a read-only user for a guarantee.")}</div>
    </div>
  );
  const stat = (name, value) => value && <span className="ge-stat">{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const tableRow = (t) => {
    const key = `${t.table_schema}.${t.table_name}`;
    return (
      <div role="button" tabIndex={0} onKeyDown={activateOnKey} key={key} dir="ltr" onClick={() => { if (!busyTable) pickTable(t); }} title={tr("Import {key} (checks its row count first)", { key })} style={{ cursor: busyTable ? "default" : "pointer", padding: "5px 10px", display: "flex", alignItems: "center", gap: 7, opacity: busyTable && busyTable !== key ? 0.5 : 1 }}>
        {busyTable === key && <Loader2 size={12} className="spin" style={{ flexShrink: 0 }} />}
        {/* TASKS.csv #177 — a company database's useful thing to pull from is often a pre-joined, pre-cleaned view: marked, so it does not look like a table */}
        {t.table_type === "VIEW" && <span style={{ fontSize: "var(--font-size-xs)", color: "var(--color-accent-dark)", border: "1px solid var(--color-accent)", borderRadius: 3, padding: "0 4px", flexShrink: 0 }}>{tr("VIEW")}</span>}
        <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>{key}</span>
      </div>
    );
  };
  const shown = result?.rows.slice(0, 20) || [], numeric = (h) => shown.some((r) => r[h] != null) && shown.every((r) => r[h] == null || typeof r[h] === "number" || (typeof r[h] === "string" && /^-?\d+(\.\d+)?$/.test(r[h]))); // a database hands its decimals over as text
  const data = () => (
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 11 }}>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, fontSize: "var(--font-size-sm)", paddingBottom: 10, borderBottom: "1px solid var(--color-border-subtle)" }}>
        <span style={{ color: "var(--color-success-fg)", fontWeight: 600 }}>● {tr("Connected")}</span>
        {stat(tr("Database"), conn.info?.db || config.database)}{stat(tr("User"), conn.info?.usr || config.user)}
        <button type="button" className="gs-btn gs-btn--sm" onClick={() => setLogin(true)}>{tr("Change…")}</button>
        <span style={{ flex: 1 }} />
        <span style={wrap}>{conn.reused ? tr(" (reused existing connection)") : tr("Stays open for the rest of this session.")}</span>
      </div>
      <div style={{ display: "flex", gap: 18, flex: 1, minHeight: 0 }}>
        <div style={{ width: 250, flexShrink: 0, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: 7, borderInlineEnd: "1px solid var(--color-border-subtle)", paddingInlineEnd: 18 }}>
          <div style={small}>{tables ? tr("Tables & views ({tables})", { tables: tables.length }) : tablesError ? "" : tr("Loading tables…")}</div>
          {tablesError && <div role="alert" style={{ ...wrap, color: "var(--color-danger-fg)" }}>{tablesError}</div>}
          {tables?.length > 0 && <div data-db-tables="" style={{ flex: "0 1 auto", minHeight: 90, overflowY: "auto", border: "1px solid var(--color-border)", borderRadius: 6, padding: "4px 0" }}>{tables.map(tableRow)}</div>}
          <TablePullConfirm pending={pending} onFirst={() => fetchTable(pending.t, pending.total, ROW_WARN_THRESHOLD)} onAll={() => fetchTable(pending.t, pending.total, null)} onCancel={() => setPending(null)} />
          {pullError && <div role="status" style={{ ...wrap, color: pullError.level === "info" ? "var(--color-text-secondary)" : "var(--color-danger-fg)" }}>{pullError.text ?? pullError}</div>}
          {tables?.length > 0 && <div style={{ ...wrap, color: "var(--color-text-muted)" }}>{tr("Click a table to import all of it. Over {n} rows, it asks first.", { n: fmtNum(ROW_WARN_THRESHOLD) })}</div>}
        </div>
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 9 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span style={small}>{tr("Query")}</span><span style={{ flex: 1 }} />
            {savedQueries.length > 0 && <SavedQueries queries={savedQueries} onPick={setSql} onRemove={removeQuery} />}
            <button type="button" className="gs-btn" style={{ padding: "5px 11px" }} onClick={() => setSavePromptOpen(true)} disabled={!sql.trim()} aria-label={tr("Save this query for reuse across projects/connections")} title={tr("Save this query for reuse across projects/connections")}>＋</button>
          </div>
          <textarea dir="ltr" aria-label={tr("Query")} value={sql} onChange={(e) => setSql(e.target.value)} spellCheck={false} style={{ ...inp, height: 60, minHeight: 44, flexShrink: 0, padding: "9px 10px", fontFamily: "monospace", lineHeight: 1.4, resize: "vertical" }} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: "var(--font-size-sm)" }}>
            <button type="button" className="gs-btn" onClick={run} disabled={running}>{running ? tr("Running…") : tr("Run query")}</button>
            {result && stat(tr("Rows"), fmtNum(result.rowCount))}
            {result?.rowCount > 20 && <span style={wrap}>{tr("The first 20 are shown.")}</span>}
          </div>
          {queryError && <div role="alert" style={{ ...wrap, color: "var(--color-danger-fg)" }}>{queryError}</div>}
          {shown.length > 0 && (
            <div style={{ flex: "0 1 auto", minHeight: 110, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
              <table dir="ltr" data-db-preview="" style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)" }}>
                <thead><tr>{result.fields.map((h) => <th key={h} style={numeric(h) ? { ...th, textAlign: "right" } : th}>{h}</th>)}</tr></thead>
                <tbody>{shown.map((r, i) => <tr key={i}>{result.fields.map((h) => <td key={h} style={{ ...td, ...(numeric(h) ? { textAlign: "right" } : null), ...(h === "hole_id" ? { fontWeight: 600 } : null) }}>{String(r[h] ?? "")}</td>)}</tr>)}</tbody>
              </table>
            </div>
          )}
          {savePromptOpen && (
            <PromptModal
              title={tr("Save query as…")}
              defaultValue=""
              confirmLabel="Save"
              onCancel={() => setSavePromptOpen(false)}
              onConfirm={(name) => { if (name && name.trim()) saveQuery(name.trim(), sql); setSavePromptOpen(false); }}
            />
          )}
        </div>
      </div>
    </div>
  );
  const heading = tr("Connect to database"); // the dialog's name, seen (not a tooltip)
  const flow = login
    ? [{ key: "connect", label: tr("Connection"), bodyStyle: { minHeight: 0 }, primary: { label: testing ? <Loader2 size={14} className="spin" aria-label={tr("Connect")} /> : tr("Connect"), onClick: connect, disabled: testing }, render: loginForm }]
    : [{ key: "data", label: tr("Data"), bodyStyle: { minHeight: 0, overflow: "hidden", flexWrap: "nowrap" /* the rows scroll in their own box */ }, primary: result ? { label: tr("Import these {v} rows…", { v: fmtNum(result.rowCount || 0) }), onClick: useResults, disabled: !result.rows.length } : null, render: data }];
  return <StepDialog title={heading} key={login ? "login" : "data" /* the keyboard starts at the top of each */} onClose={onCancel} steps={flow} at={0} onAt={() => {}} inlineHint help={help} error={login ? error : null} {...(login ? { width: "min(620px, 95vw)" } : { width: "min(1100px, 95vw)", panelStyle: { height: "min(680px, 90vh)" } })} />;
}

// the saved queries (#12) as one list over the box: a name puts its text in the box, the bin takes it off the list
function SavedQueries({ queries, onPick, onRemove }) {
  const close = (e) => { e.currentTarget.closest("details").open = false; };
  return (
    <details style={{ position: "relative" }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }} onKeyDown={(e) => { if (e.key === "Escape" && e.currentTarget.open) { e.currentTarget.open = false; e.stopPropagation(); } }}>
      <summary className="gs-btn" style={{ listStyle: "none", cursor: "pointer", padding: "5px 11px", fontWeight: 400 }}>{tr("— saved queries —")} ▾</summary>
      <div style={{ position: "absolute", top: "100%", insetInlineEnd: 0, marginTop: 4, zIndex: 5, width: 260, maxHeight: 240, overflowY: "auto", padding: 6, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, boxShadow: "0 6px 20px rgba(0,0,0,0.15)" }}>
        {queries.map((q) => { const remove = tr("Remove saved query \"{name}\"", { name: q.name }); return (
          <div key={q.name} style={{ display: "flex", alignItems: "center", gap: 4 }}>
            <button type="button" data-btn-own="" onClick={(e) => { onPick(q.sql); close(e); }} title={q.sql} style={{ flex: 1, minWidth: 0, textAlign: "start", background: "none", border: "none", padding: "6px 6px", font: "inherit", color: "var(--color-text)", cursor: "pointer", overflowWrap: "anywhere" }}>{q.name}</button>
            <button type="button" className="gs-btn gs-btn--icon" aria-label={remove} title={remove} onClick={() => onRemove(q.name)}><Trash2 size={12} /></button>
          </div>
        ); })}
      </div>
    </details>
  );
}

const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" };
const inp = { width: "100%", boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "7px 9px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const grid2 = { display: "grid", gridTemplateColumns: "1fr 1fr", gap: "9px 12px" };
const th = { textAlign: "left", padding: "5px 9px", color: "var(--color-text-secondary)", fontWeight: 600, borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, background: "var(--color-bg)" };
const td = { textAlign: "left", padding: "4px 9px", color: "var(--color-text-strong)", borderBottom: "1px solid var(--color-border-subtle)", whiteSpace: "nowrap" };
