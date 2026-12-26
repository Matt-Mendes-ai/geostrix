import React, { useMemo, useRef, useState, useEffect } from "react";
import { Trash2, Sigma } from "./icons.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #5779 — the shared window (Escape, the focus trap, the "?")
import DialogHelpCard from "./DialogHelpCard.jsx";
import { Field } from "./toolParts.jsx";
import { useVirtualRows } from "../lib/useVirtualRows.js";
import { backdropProps } from "../lib/modalStyles.js"; // TASKS.csv #387
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { compileCalc, columnToken, CALC_FUNCTIONS } from "../lib/calcExpr.js"; // TASKS.csv #344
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
  const [token] = useState(() => owner?.getProjectToken()); // TASKS.csv #5435 — the project these rows are of
  const [working, setWorking] = useState(() => rows.map((r) => ({ ...r })));
  const [was, setWas] = useState(working); // #5779 — each row as it was last saved, beside its row of `working`: what is tinted and counted as changed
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
    const before = typedIn(rowIdx, col) ? draft.was : working[rowIdx][col];
    setDraft({ row: rowIdx, col, text, was: before });
    setWorking((prev) => {
      const next = prev.slice();
      next[rowIdx] = { ...next[rowIdx], [col]: cellValue(before, text, columnKind(prev, rowIdx, col)) };
      return next;
    });
    setDirty(true);
  };
  const deleteRow = (rowIdx) => {
    setDraft(null); // the rows below move up
    setWorking((prev) => prev.filter((_, i) => i !== rowIdx));
    setWas((prev) => prev.filter((_, i) => i !== rowIdx));
    setDirty(true);
  };
  const save = () => {
    if (token && !owner.isSameProject(token)) throw new Error(tr("Another project is shown now: this table was not saved.")); // #5435
    onSave(working); setWas(working); setDirty(false);
  };
  // TASKS.csv #5397 — leaving with changes asks; a click outside then does nothing
  const leave = useLeaveGuard(onClose, dirty, { message: () => tr("The table has unsaved changes."), save });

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

  // TASKS.csv #5779 (group 3, as Matt approved) — on the shared window: the search, the calculator's button and the counts in a row, the calculator under it when it is open, then the
  // table in all the height there is. A changed cell is tinted until it is saved. What a formula can hold is in the Help card.
  const cellChanged = (r, i, c) => r !== was[i] && !Object.is(r[c] ?? "", was[i]?.[c] ?? "");
  const changedCells = useMemo(() => working.reduce((n, r, i) => (r === was[i] ? n : n + columns.filter((c) => !Object.is(r[c] ?? "", was[i]?.[c] ?? "")).length), 0), [working, was, columns]);
  const numeric = useMemo(() => new Set(columns.filter((c) => typeof was.find((r) => r[c] != null && r[c] !== "")?.[c] === "number")), [columns, was]);
  // a column is as wide as its longest entry (first 200 rows), within bounds; the longest text column takes what is left
  const widths = useMemo(() => {
    const chars = new Map(columns.map((c) => [c, was.slice(0, 200).reduce((n, r) => Math.max(n, String(r[c] ?? "").length), c.length)]));
    const text = columns.filter((c) => !numeric.has(c)), rest = text.reduce((a, c) => (a == null || chars.get(c) > chars.get(a) ? c : a), null);
    return new Map(columns.map((c) => [c, c === rest ? { minWidth: 200, width: "99%" } : { minWidth: Math.max(64, Math.min(240, chars.get(c) * 8 + 22)) }]));
  }, [columns, was, numeric]);
  const formulaRef = useRef(null);
  const insertColumn = (name) => {
    const el = formulaRef.current, from = el?.selectionStart ?? calcExpr.length, to = el?.selectionEnd ?? from, head = calcExpr.slice(0, from);
    const put = (head && !/[\s(]$/.test(head) ? " " : "") + columnToken(name);
    setCalcExpr(head + put + calcExpr.slice(to));
    requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(head.length + put.length, head.length + put.length); });
  };
  const chip = (name, value) => <span className="ge-stat">{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  const count = (n) => n.toLocaleString();
  const tick = { display: "flex", alignItems: "center", gap: 6 };
  const calculator = (
    <div data-field-calculator="" style={{ border: "1px solid var(--color-border)", borderRadius: 6, padding: "9px 12px", background: "var(--color-bg-subtle)", display: "flex", flexDirection: "column", gap: 8 }}>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
        <Field label={tr("New or existing column")}><input placeholder="Au_eq" value={calcField} onChange={(e) => setCalcField(e.target.value)} style={{ ...box, width: 190 }} /></Field>
        <span style={{ color: "var(--color-text-muted)", paddingBottom: 6 }}>=</span>
        <div style={{ flex: 1, minWidth: 0 }}><Field label={tr("Formula")}><input ref={formulaRef} dir="ltr" placeholder="if(Au >= 0.5, 'MIN', 'WASTE')" value={calcExpr} onChange={(e) => setCalcExpr(e.target.value)} style={{ ...box, width: "100%" }} /></Field></div>
        <button type="button" className="gs-btn" onClick={runCalc}>{tr("Apply to {v} rows", { v: count(calcOnlyMatching && searchDebounced ? filtered.length : working.length) })}</button>
      </div>
      <div role="group" aria-label={tr("Columns")} style={{ display: "flex", gap: 6, flexWrap: "wrap", maxHeight: 62, overflowY: "auto" }}>
        {columns.map((c) => <button key={c} type="button" className="gs-chip" data-btn-own="" onMouseDown={(e) => e.preventDefault()} onClick={() => insertColumn(c)}><bdi>{c}</bdi></button>)}
      </div>
      <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>
        <label style={tick} title={tr("Only the rows the search box shows")}><input type="checkbox" checked={calcOnlyMatching} onChange={(e) => setCalcOnlyMatching(e.target.checked)} />{tr("Only rows matching the search{v}", { v: searchDebounced ? ` (${filtered.length})` : "" })}</label>
        <label style={tick} title={tr("When the target column already exists: a row whose result is blank (a missing input) keeps its current value instead of being blanked")}><input type="checkbox" checked={calcKeepExisting} onChange={(e) => setCalcKeepExisting(e.target.checked)} />{tr("Keep the value when the result is blank")}</label>
      </div>
      {calcError && <div role="status" style={{ fontSize: "var(--font-size-sm)", color: "var(--color-warn-text)" }}>{calcError}</div>}
    </div>
  );
  const steps = [{ key: "table", label: title, primary: { label: tr("Save changes"), disabled: !dirty, onClick: () => { try { save(); } catch (e) { askAlert(e.message); } } }, render: () => (
    <div style={{ flex: "1 1 100%", minWidth: 0, minHeight: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      <div style={{ display: "flex", gap: 10, alignItems: "center" }}>
        <input placeholder={tr("Search rows…")} aria-label={tr("Search rows…")} value={search} onChange={(e) => setSearch(e.target.value)} style={{ ...box, flex: 1, minWidth: 120 }} />
        <button type="button" className="gs-btn" aria-pressed={calcOpen} onClick={() => setCalcOpen((v) => !v)} style={calcOpen ? { background: "var(--color-selected-bg)", borderColor: "var(--color-selected-border)" } : undefined}><Sigma size={14} />{" "}{tr("Field calculator")}</button>
        <div style={{ display: "flex", gap: 7, whiteSpace: "nowrap", fontSize: "var(--font-size-sm)" }}>
          {chip(tr("Rows"), searchDebounced ? `${count(filtered.length)} / ${count(working.length)}` : count(working.length))}
          {chip(tr("Changed cells"), count(changedCells))}
        </div>
      </div>
      {calcOpen && calculator}
      <div ref={scrollRef} onScroll={onScroll} dir="ltr" style={{ flex: "1 1 0", minHeight: 150, overflow: "auto", border: "1px solid var(--color-border)", borderRadius: 6 }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-base)" }}>
          <thead>
            <tr>
              {columns.map((c) => <th key={c} style={{ ...th, ...widths.get(c), textAlign: numeric.has(c) ? "right" : "left" }}>{c}</th>)}
              <th style={{ ...th, width: 30 }} />
            </tr>
          </thead>
          <tbody>
            {topPad > 0 && <tr style={{ height: topPad }}><td colSpan={columns.length + 1} style={{ padding: 0, border: "none" }} /></tr>}
            {filtered.slice(startIndex, endIndex).map(([r, rowIdx]) => (
              <tr key={rowIdx} style={{ borderBottom: "1px solid var(--color-hover-bg)", height: ATTR_ROW_H, boxSizing: "border-box" }}>
                {columns.map((c) => (
                  <td key={c} data-changed={cellChanged(r, rowIdx, c) || undefined} style={cellChanged(r, rowIdx, c) ? { ...td, background: "var(--color-warn-bg)" } : td}>
                    <input
                      className="ge-attr-cell"
                      value={typedIn(rowIdx, c)?.text ?? (typeof r[c] === "number" && !Number.isFinite(r[c]) ? "" : r[c] ?? "")}
                      onChange={(e) => setCell(rowIdx, c, e.target.value)}
                      onBlur={() => setDraft(null)}
                      style={numeric.has(c) ? { ...cellInput, textAlign: "right" } : cellInput}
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
  ) }];
  return <StepDialog title={tr("Edit table: {name}", { name: title })} onClose={leave} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} width="min(1120px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} overlayProps={backdropProps(dirty ? null : onClose)} help={<DialogHelpCard lines={[
    tr("A column name with a space or a symbol goes in [brackets]."),
    <>{tr("Operators:")} <bdi dir="ltr">+ - * / % ^ &lt; &lt;= &gt; &gt;= = != and or not</bdi></>,
    <>{tr("Functions:")} <bdi dir="ltr">if(condition, then, else), {Object.keys(CALC_FUNCTIONS).join(", ")}</bdi></>,
    <>{tr("Text goes in quotes:")} <code dir="ltr">if(Au &gt;= 0.5, 'MIN', 'WASTE')</code></>,
    tr("A row with a missing input gets a blank result."),
  ]} />} />;
}

const box = { background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 6, padding: "6px 9px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
const th = { padding: "6px 8px", color: "var(--color-text-muted)", fontWeight: 500, borderBottom: "1px solid var(--color-border)", position: "sticky", top: 0, zIndex: 1, background: "var(--color-bg)", whiteSpace: "nowrap" };
const td = { padding: "2px 4px", color: "var(--color-text-strong)" };
const cellInput = { textOverflow: "ellipsis", width: "100%", minWidth: 60, background: "transparent", border: "1px solid transparent", borderRadius: 3, padding: "4px 5px", color: "var(--color-text)", fontSize: "var(--font-size-base)", fontFamily: "inherit" };
