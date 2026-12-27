import React, { useEffect, useMemo, useState } from "react";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779 — the shared window (Escape, the focus trap, the "?")
import { saveFile } from "../lib/desktop.js";
import { buildWorkspaceDatabase, runQuery } from "../lib/sqlWorkspace.js";
import { t as tr, fmtNum } from "../lib/i18n.js"; // TASKS.csv #786
import { sqlCellText } from "../lib/sqlTables.js"; // TASKS.csv #2521
import { toExportCsv } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped
import { sqlResultRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import { defaultQueryFor, sqlColumnLabel } from "../lib/sqlDefaults.js"; // TASKS.csv #2034 / #2360 / #2204
import { leadFor } from "../lib/useLeadCommodity.js"; // TASKS.csv #2360

// TASKS.csv #50 — ad hoc SQL against whatever's currently loaded (collars/survey/assays/layers/
// boundaries), no Postgres connection needed. sqlWorkspace.js builds the in-memory database and runs
// queries; this is just the editor/results UI.
// TASKS.csv #2034 / #2360 — the opening query is built in lib/sqlDefaults.js: the lead element, highest first, from / to quoted

// #2916 — close quietly: a database already closed (or never opened) has nothing to free
function closeDb(db) { try { db?.close?.(); } catch { /* already closed */ } }
export default function SQLWorkspaceModal({ collars, survey, layers, assays, assayElements, boundaries, surfaceSamples = [], surfaceElements = [], customLayers = [], onClose }) { // surface*: TASKS.csv #1799; customLayers: #1516
  const [state, setState] = useState({ status: "loading" }); // loading | ready | error
  const [progress, setProgress] = useState(null); // #1516 — { table, done, total } between chunks of a big table
  const [sql, setSql] = useState("");
  const [result, setResult] = useState(null); // { columns, rows } | null
  const [queryError, setQueryError] = useState(null);
  const [running, setRunning] = useState(false);

  // TASKS.csv #2916 (review #2876, WA iron) — the database is closed when the dialog closes (or when it closes before the build ends): an open
  // sql.js database keeps its pages in the WebAssembly heap, and each visit to the workspace kept about 60 MB more
  useEffect(() => {
    let cancelled = false, built = null;
    buildWorkspaceDatabase({ collars, survey, layers, assays, assayElements, boundaries, surfaceSamples, surfaceElements, customLayers }, (p) => { if (!cancelled) setProgress(p); }) // #1516
      .then(({ db, tables }) => {
        if (cancelled) { closeDb(db); return; }
        built = db;
        setState({ status: "ready", db, tables });
        setSql(defaultQueryFor(tables, leadFor(assays, assayElements))); // #2360 — the project's lead commodity
      })
      .catch((err) => { if (!cancelled) setState({ status: "error", message: err.message }); });
    return () => { cancelled = true; if (built) closeDb(built); built = null; };
  }, []);

  const run = () => {
    if (state.status !== "ready" || !sql.trim()) return;
    setRunning(true);
    setQueryError(null);
    try {
      setResult(runQuery(state.db, sql));
    } catch (err) {
      setQueryError(err.message);
      setResult(null);
    } finally {
      setRunning(false);
    }
  };

  const exportCSV = () => {
    if (!result || !result.rows.length) return;
    // #1083 — positional: keyed by name, two columns of the same name (a.hole_id, b.hole_id) kept only one
    saveFile({ suggestedName: "sql_query_result.csv", filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(sqlResultRows(result.columns, result.rows)) });
  };

  const emptyLoaded = useMemo(() => !collars.length && !assays.length && !surfaceSamples.length && !Object.values(layers || {}).some((r) => r?.length) && !customLayers.some((l) => l.rows?.length), [collars, survey, layers, assays, surfaceSamples, customLayers]);

  const title = tr("SQL workspace"), ready = state.status === "ready", opens = ready && (state.tables.find((t) => t.name === "assays") || state.tables[0])?.name;
  const numeric = useMemo(() => (result ? result.columns.map((_, j) => { let any = false; for (const row of result.rows) { if (row[j] === null) continue; if (typeof row[j] !== "number") return false; any = true; } return any; }) : []), [result]);
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{title}</summary>
      <div style={{ ...note, lineHeight: 1.5 }}>{tr("Ad hoc SQL against whatever's currently loaded — a snapshot taken when this opened, not a live connection.")}</div>
      <div style={{ ...note, lineHeight: 1.5, marginTop: 6 }}>{tr("Columns shown in double quotes (\"from\", \"to\") are SQL words or unusual names: write them with the quotes, e.g. SUM(\"to\" - \"from\") for the metres sampled.")}</div>
    </details>
  );
  // TASKS.csv #5779 (group 16, Matt's yes of 2026-12-27) — each table opens to its own columns, the box and Run query stand over the result, which has the height left
  const render = () => (<>
    <div style={{ width: 200, flexShrink: 0, minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: 7, borderInlineEnd: "1px solid var(--color-border-subtle)", paddingInlineEnd: 10 }}>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Tables")}</div>
      {state.status === "loading" && <div style={note}>{progress ? tr("Building… {table}: {done} of {total} rows", { table: progress.table, done: progress.done.toLocaleString(), total: progress.total.toLocaleString() }) : tr("Building…")}</div>}
      {ready && state.tables.length === 0 && <div style={note}>{tr("Nothing loaded yet — import collars/assays/layers first.")}</div>}
      {ready && state.tables.map((t) => { const names = t.columns.map(sqlColumnLabel); return ( // #2204 — as a query must write them
        <details key={t.name} data-sql-table={t.name} open={t.name === opens}>
          <summary style={{ cursor: "pointer", overflowWrap: "anywhere" }}><bdi dir="ltr">{t.name}</bdi></summary>
          <div dir="ltr" style={{ ...note, color: "var(--color-text-muted)", paddingInlineStart: 16, overflowWrap: "anywhere" }}>{names.join(", ")}</div>
          {names.some((c, i) => c !== t.columns[i]) && <div style={{ ...tiny, paddingInlineStart: 16, marginTop: 3 }}>{tr("Keep the quotes where a name has them.")}</div>}
        </details>
      ); })}
      <span style={{ flex: 1 }} />
      <div style={tiny}>{tr("The data as it was when this window opened.")}</div>
    </div>
    <div style={{ flex: 1, minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 9 }}>
      {state.status === "error" && <div role="alert" style={bad}>{tr("Couldn't set up the SQL engine: {message}", { message: state.message })}</div>}
      {emptyLoaded && ready && <div style={note}>{tr("No data loaded yet — import collars, assays, or a layer first, then reopen this workspace.")}</div>}
      <textarea
        dir="ltr"
        aria-label={tr("Query")}
        value={sql}
        onChange={(e) => setSql(e.target.value)}
        placeholder={state.status === "ready" ? defaultQueryFor(state.tables, leadFor(assays, assayElements)) : tr("SELECT * FROM assays WHERE Au > 1;") /* #2925 (6) — the lead's query, not Au on an iron project */}
        spellCheck={false}
        style={{ width: "100%", boxSizing: "border-box", height: 66, minHeight: 44, flexShrink: 0, fontFamily: "monospace", fontSize: "var(--font-size-base)", lineHeight: 1.4, padding: "9px 10px", border: "1px solid var(--color-border)", borderRadius: 6, resize: "vertical", background: "var(--color-bg)", color: "var(--color-text)" }}
      />
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <button type="button" onClick={run} disabled={!ready || running} className="gs-btn gs-btn--primary" style={{ minWidth: 120, justifyContent: "center" }}>{running ? tr("Running…") : tr("Run query")}</button>
        {result && <span className="ge-stat" style={{ fontSize: "var(--font-size-sm)" }}>{tr("Rows")} <b>{fmtNum(result.rows.length)}</b></span>}
        {result?.rows.length > 500 && <span style={note}>{tr("Showing the first 500 of {rows} rows — export to CSV for the full result.", { rows: fmtNum(result.rows.length) })}</span>}
        {result?.omitted?.length > 0 && <span style={note}>{tr("{list} are computed oxide columns, left out of SELECT *: name them to include them.", { list: result.omitted.join(", ") })}</span>}
      </div>
      {queryError && <div role="alert" dir="ltr" style={bad}>{queryError}</div>}
      {result?.rows.length > 0 && (
        <div style={{ overflow: "auto", flex: "1 1 0", minHeight: 120, border: "1px solid var(--color-border)", borderRadius: 6 }}>
          <table dir="ltr" data-sql-result="" style={{ borderCollapse: "separate", borderSpacing: 0, fontSize: "var(--font-size-sm)", width: "100%" }}>
            <thead><tr>{result.columns.map((c, j) => <th key={j} style={numeric[j] ? { ...th, textAlign: "right" } : th}>{c}</th>)}</tr></thead>
            <tbody>
              {result.rows.slice(0, 500).map((row, i) => (
                <tr key={i}>{row.map((v, j) => <td key={j} style={{ ...td, ...(numeric[j] ? { textAlign: "right" } : null), ...(result.columns[j] === "hole_id" ? { fontWeight: 600 } : null) }}>{v === null ? "—" : sqlCellText(v)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  </>);
  return <StepDialog title={title} onClose={onClose} at={0} onAt={() => {}} inlineHint help={help} cancelLabel={tr("Close")} width="min(1100px, 95vw)" panelStyle={{ height: "min(700px, 90vh)" }}
    steps={[{ key: "sql", label: title, primary: null, bodyStyle: { flexWrap: "nowrap", gap: 18, overflow: "hidden", minHeight: 0 }, render, footer: result?.rows.length > 0 && <button type="button" onClick={exportCSV} className="gs-btn">{tr("Export CSV")}</button> }]} />;
}

const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
const tiny = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 };
const bad = { padding: "8px 10px", background: "var(--color-danger-bg)", border: "1px solid var(--color-danger-border)", borderRadius: 6, fontSize: "var(--font-size-base)", color: "var(--color-danger-text)", overflowWrap: "anywhere" };
const th = { padding: "5px 9px", color: "var(--color-text-secondary)", fontWeight: 600, textAlign: "left", borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, background: "var(--color-bg)" };
const td = { padding: "4px 9px", color: "var(--color-text)", textAlign: "left", borderBottom: "1px solid var(--color-border-subtle)", whiteSpace: "nowrap" };
