// TASKS.csv #4319 — the highlighted holes' chip over the 3D view: how many, Zoom (frames them), Dim others, Add… (paste ids), Clear.
// Escape does not clear it: only Clear does (a highlight is kept for the session and saved with the project).
import { t as tr } from "../../lib/i18n.js";
import { Highlighter } from "../../components/icons.js";

const link = { background: "none", border: "none", color: "var(--color-accent-dark)", cursor: "pointer", padding: 0, fontSize: "inherit", textDecoration: "underline" };
export default function HighlightChip({ count, dimOthers, setDimOthers, onZoom, onAdd, onClear }) {
  if (!count) return null;
  return (
    <div role="status" data-highlight-chip="" style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", display: "flex", alignItems: "center", gap: 10, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", background: "var(--color-bg)", padding: "4px 10px", borderRadius: 6, border: "1px solid var(--color-border)", boxShadow: "0 2px 8px rgba(0,0,0,0.15)", zIndex: 5, whiteSpace: "nowrap" }}>
      <span style={{ display: "flex", alignItems: "center", gap: 5, color: "var(--color-text)" }}><Highlighter size={12} color="#d6007a" />{tr("{n} highlighted", { n: count.toLocaleString() })}</span>
      <button data-btn-own="" type="button" onClick={onZoom} style={link}>{tr("Zoom")}</button>
      <label style={{ display: "flex", alignItems: "center", gap: 4, cursor: "pointer" }}><input type="checkbox" checked={dimOthers} onChange={(e) => setDimOthers(e.target.checked)} />{tr("Dim others")}</label>
      <button data-btn-own="" type="button" onClick={onAdd} style={link}>{tr("Add…")}</button>
      <button data-btn-own="" type="button" onClick={onClear} style={link}>{tr("Clear")}</button>
    </div>
  );
}
