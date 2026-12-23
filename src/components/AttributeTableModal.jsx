import React, { useMemo, useState, useEffect } from "react";
import { X, Trash2, Save, Sigma } from "./icons.js";
import { useVirtualRows } from "../lib/useVirtualRows.js";
import { useEscapeKey } from "../lib/useEscapeKey.js";
import { useFocusTrap } from "../lib/useFocusTrap.js";
import { backdropProps } from "../lib/modalStyles.js"; // TASKS.csv #387
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { compileCalc } from "../lib/calcExpr.js"; // TASKS.csv #344
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { askConfirm, askAlert } from "../lib/confirmDialog.js"; // TASKS.csv #3957
import { cellValue, columnKind } from "../lib/cellValue.js"; // TASKS.csv #5394
import { useLeaveGuard } from "../lib/leaveGuard.js"; // TASKS.csv #5397

// TASKS.csv #222 (QGIS-specialist audit finding: 652ms open + 702ms per-keystroke search block on a
// 200-hole/8000-interval project, hard 500-row cap with no paging) — two separate fixes. (1) row
// windowing via useVirtualRows.js, same as DataQCModal.jsx, so the hard 500-row cap can go away
// entirely — every matching row is still editable, just not all rendered as DOM at once. (2) the search
// filter recomputed (JSON.stringify over every row) on every single keystroke; now debounced so typing
// doesn't re-filter/re-render until the user pauses briefly.
const ATTR_ROW_H = 30;
const SEARCH_DEBOUNCE_MS = 150;

// TASKS.csv #116 — QGIS-style field calculator. TASKS.csv #344 — formulas are compiled by lib/calcExpr.js
// (a small parser; no eval/Function), because the old `new Function(...columnNames, ...)` let a column
// NAME carried in a shared project file run code.
// User request: "We need options to right click on the vector layers, including collar and survey,
// and do a few things: ... inspect the table and be able to edit attributes in that table." A generic
// spreadsheet-style grid over whatever rows a layer/collars/survey array actually has — columns are
// derived from the union of keys across all rows (so it works unmodified for collars' {hole_id,x,y,z,
// azimuth,dip,length}, survey's {hole_id,depth,azimuth,dip}, and every interval layer's {hole_id,from,
// to,value,extra}), rather than a hardcoded column set per data kind like the existing LayerInspector
// (which is a category-legend/filter tool, not a raw editable grid — this is a different, complementary
// tool). Internal-only bookkeeping fields (starting with "_", e.g. "_src") are hidden from the grid —
// editing them would be meaningless/dangerous, but they're preserved unmodified on save.
export default function AttributeTableModal({ title, rows, onSave, onClose, owner }) {
  useFocusTrap(); // TASKS.csv #238
  const [token] = useState(() => owner?.getProjectToken()); // TASKS.csv #5435 — the project these rows are of
  const [working, setWorking] = useState(() => rows.map((r) => ({ ...r })));
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [searchDebounced, setSearchDebounced] = useState("");
  const [calcOpen, setCalcOpen] = useState(false);
  const [calcField, setCalcField] = useState("");
  const [calcExpr, setCalcExpr] = useState("");
  const [calcError, setCalcError] = useState("");
  const [calcOnlyMatching, setCalcOnlyMatching] = useState(false); // #554 — only the rows the search shows
  const [calcKeepExisting, setCalcKeepExisting] = useState(true); // #554 — a blank result keeps the row's value

  useEffect(() => {
    const t = setTimeout(() => setSearchDebounced(search), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(t);
  }, [search]);

  const columns = useMemo(() => {
    const set = new Set();
    working.forEach((r) => Object.keys(r).forEach((k) => { if (!k.startsWith("_")) set.add(k); }));
    return Array.from(set);
  }, [working]);

  const filtered = useMemo(() => {
    if (!searchDebounced) return working.map((r, i) => [r, i]);
    const q = searchDebounced.toLowerCase();
    return working.map((r, i) => [r, i]).filter(([r]) => JSON.stringify(r).toLowerCase().includes(q));
  }, [working, searchDebounced]);
  const { scrollRef, onScroll, startIndex, endIndex, topPad, bottomPad } = useVirtualRows(filtered.length, ATTR_ROW_H);

  // TASKS.csv #5394 — the cell being typed in shows what was typed, not the value read from it: "45." reads 45, and the point went as it was typed
  const [draft, setDraft] = useState(null); // { row, col, text, was } | null
  const typedIn = (rowIdx, col) => (draft && draft.row === rowIdx && draft.col === col ? draft : null);
  const setCell = (rowIdx, col, text) => {
    const was = typedIn(rowIdx, col) ? draft.was : working[rowIdx][col];
    setDraft({ row: rowIdx, col, text, was });
    setWorking((prev) => {
      const next = prev.slice();
      next[rowIdx] = { ...next[rowIdx], [col]: cellValue(was, text, columnKind(prev, rowIdx, col)) };
      return next;
    });
    setDirty(true);
  };
  const deleteRow = (rowIdx) => {
    setDraft(null); // the rows below move up
    setWorking((prev) => prev.filter((_, i) => i !== rowIdx));
    setDirty(true);
  };
  const save = () => {
    if (token && !owner.isSameProject(token)) throw new Error(tr("Another project is shown now: this table was not saved.")); // #5435
    onSave(working); setDirty(false);
  };
  // TASKS.csv #5397 — leaving with changes asks; a click outside then does nothing
  const leave = useLeaveGuard(onClose, dirty, { message: () => tr("The table has unsaved changes."), save });
  useEscapeKey(leave); // TASKS.csv #238

  const runCalc = async () => {
    const field = calcField.trim();
    if (!field) { setCalcError(tr("Field name is required.")); return; }
    if (field.startsWith("_")) { setCalcError(tr("Field names starting with \"_\" are reserved.")); return; }
    if (!calcExpr.trim()) { setCalcError(tr("Expression is required.")); return; }
    try {
      // Compiling throws on a bad expression before any row is touched, so the table stays as it was.
      const calc = compileCalc(calcExpr, columns, { allowText: true }); // #554 — if() / comparisons / 'text'
      // TASKS.csv #554 — which rows, and what a blank result does. A row whose inputs are missing gets a BLANK result
      // (never a number from invented zeros); with "keep existing" that row keeps what it had instead of being wiped.
      const targets = calcOnlyMatching && searchDebounced ? new Set(filtered.map(([, i]) => i)) : null;
      const exists = columns.includes(field);
      if (exists) {
        const n = working.filter((r, i) => (!targets || targets.has(i)) && r[field] != null && r[field] !== "").length;
        if (n && !await askConfirm(tr("\"{field}\" already exists and {n} of the {v} row(s) being calculated have a value in it.\n\nOK — overwrite them with the formula's results{v2}.\nCancel — change nothing.", { field, n, v: targets ? targets.size : working.length, v2: calcKeepExisting ? tr(" (a row whose result is blank keeps its value)") : tr(" (a blank result BLANKS the row)") }))) return;
      }
      let changed = 0, blank = 0;
      const next = working.map((r, i) => {
        if (targets && !targets.has(i)) return r;
        let v = calc(r);
        if (typeof v === "boolean") v = v ? 1 : 0;
        if (v == null || (typeof v === "number" && !Number.isFinite(v))) { blank++; if (calcKeepExisting && exists) return r; v = null; }
        changed++;
        return { ...r, [field]: v };
      });
      setWorking(next);
      setDirty(true);
      setCalcError(blank ? tr("{changed} row(s) calculated; {blank} gave a blank result (a missing input){v}.", { changed, blank, v: calcKeepExisting && exists ? tr(" and kept their existing value") : "" }) : "");
    } catch (e) {
      setCalcError(e.message || tr("Invalid expression."));
    }
  };

  return (
    <div style={overlay} {...backdropProps(dirty ? null : onClose)}>
      <div style={panel} role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <div style={header}>
          <div style={{ fontSize: "var(--font-size-lg)", color: "var(--color-accent-dark)", fontWeight: 600 }}>{title} <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-base)", fontWeight: 400 }}>{tr("({working} rows)", { working: working.length })}</span></div>
          <X role="button" tabIndex={0} onKeyDown={activateOnKey} aria-label={tr("Close")} size={18} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={leave} />
        </div>
        <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--color-border)", display: "flex", gap: 8, alignItems: "center" }}>
          <input placeholder={tr("Search rows…")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ flex: 1, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "7px 10px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" }} />
          <button data-btn-own="" onClick={() => setCalcOpen((v) => !v)} style={{ ...saveBtn, background: calcOpen ? "var(--color-selected-bg)" : "transparent", borderColor: calcOpen ? "var(--color-selected-border)" : "var(--color-border-light)", color: calcOpen ? "var(--color-text)" : "var(--color-text-secondary)" }}><Sigma size={14} />{" "}{tr("Field calculator")}</button>
          <button className="gs-btn gs-btn--primary" onClick={() => { try { save(); } catch (e) { askAlert(e.message); } }} disabled={!dirty}><Save size={14} /> {dirty ? tr("Save changes") : tr("Saved")}</button>
        </div>
        {calcOpen && (
          <div style={{ padding: "10px 14px", borderBottom: "1px solid var(--color-border)", background: "#f9fafb", display: "flex", flexDirection: "column", gap: 6 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <input
                placeholder={tr("New/target field name (e.g. Au_eq)")}
                value={calcField}
                onChange={(e) => setCalcField(e.target.value)}
                style={{ width: 200, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 9px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" }}
              />
              <span style={{ color: "var(--color-text-muted)", fontSize: "var(--font-size-base)" }}>=</span>
              <input
                placeholder={tr("Expression, e.g. Au + Cu * 1.5 or if(Au >= 0.5, 'MIN', 'WASTE')")}
                value={calcExpr}
                onChange={(e) => setCalcExpr(e.target.value)}
                style={{ flex: 1, minWidth: 260, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 9px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" }}
              />
              <button className="gs-btn gs-btn--sm" onClick={runCalc}>{tr("Apply to {v} rows", { v: calcOnlyMatching && searchDebounced ? filtered.length : working.length })}</button>
            </div>
            <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
              <label title={tr("Only the rows the search box shows")}><input type="checkbox" checked={calcOnlyMatching} onChange={(e) => setCalcOnlyMatching(e.target.checked)} />{" "}{tr("Only rows matching the search{v}", { v: searchDebounced ? ` (${filtered.length})` : "" })}</label>
              <label title={tr("When the target column already exists: a row whose result is blank (a missing input) keeps its current value instead of being blanked")}><input type="checkbox" checked={calcKeepExisting} onChange={(e) => setCalcKeepExisting(e.target.checked)} />{" "}{tr("Keep the existing value when the result is blank")}</label>
            </div>
            <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("Columns: {v} — write [Column name] for names with spaces or symbols. Arithmetic + - * / % ^, comparisons < <= > >= = !=, and / or / not, if(condition, then, else) and text in quotes, e.g.", { v: columns.join(", ") || "—" })}{" "}<code>if(Au &gt;= 0.5, 'MIN', 'WASTE')</code>{tr(". Functions: abs, sqrt, min, max, round, floor, ceil, pow, log, log10, exp. A row with a missing input gets a blank result.")}</div>
            {calcError && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-danger-icon-strong)" }}>{calcError}</div>}
          </div>
        )}
        <div ref={scrollRef} onScroll={onScroll} style={{ flex: 1, overflow: "auto", padding: "0 14px 14px" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
            <thead>
              <tr style={{ position: "sticky", top: 0, background: "var(--color-bg)" }}>
                {columns.map((c) => <th key={c} style={th}>{c}</th>)}
                <th style={{ ...th, width: 30 }} />
              </tr>
            </thead>
            <tbody>
              {topPad > 0 && <tr style={{ height: topPad }}><td colSpan={columns.length + 1} style={{ padding: 0, border: "none" }} /></tr>}
              {filtered.slice(startIndex, endIndex).map(([r, rowIdx]) => (
                <tr key={rowIdx} style={{ borderBottom: "1px solid var(--color-hover-bg)", height: ATTR_ROW_H, boxSizing: "border-box" }}>
                  {columns.map((c) => (
                    <td key={c} style={td}>
                      <input
                        className="ge-attr-cell"
                        value={typedIn(rowIdx, c)?.text ?? (typeof r[c] === "number" && !Number.isFinite(r[c]) ? "" : r[c] ?? "")}
                        onChange={(e) => setCell(rowIdx, c, e.target.value)}
                        onBlur={() => setDraft(null)}
                        style={cellInput}
                      />
                    </td>
                  ))}
                  <td style={{ ...td, textAlign: "center" }}>
                    <Trash2 aria-label={tr("Delete this row")} title={tr("Delete this row")} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-danger-icon-strong)" }} onClick={() => deleteRow(rowIdx)} />
                  </td>
                </tr>
              ))}
              {bottomPad > 0 && <tr style={{ height: bottomPad }}><td colSpan={columns.length + 1} style={{ padding: 0, border: "none" }} /></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

const overlay = { position: "fixed", inset: 0, background: "rgba(8,10,14,0.7)", zIndex: 60, display: "flex", alignItems: "center", justifyContent: "center" };
const panel = { width: "min(1000px, 94vw)", height: "min(680px, 88vh)", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 10, display: "flex", flexDirection: "column", overflow: "hidden", fontFamily: "'Exo 2', system-ui, sans-serif" };
const header = { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: "1px solid var(--color-border)" };
const th = { textAlign: "start", padding: "6px 8px", color: "var(--color-text-muted)", fontWeight: 500, borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, background: "var(--color-bg)", whiteSpace: "nowrap" };
const td = { padding: "2px 4px", color: "var(--color-text-strong)" };
const cellInput = { width: "100%", minWidth: 60, background: "transparent", border: "1px solid transparent", borderRadius: 3, padding: "4px 5px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const saveBtn = { display: "flex", alignItems: "center", gap: 6, padding: "7px 12px", borderRadius: 6, border: "1px solid var(--color-success-border)", background: "var(--color-success-bg)", color: "var(--color-success-text)", fontSize: "var(--font-size-base)", whiteSpace: "nowrap" };
