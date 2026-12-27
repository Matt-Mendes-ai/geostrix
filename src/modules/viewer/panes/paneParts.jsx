// TASKS.csv #5779 — what the 3D Modelling panes in one column share, on the parts of docs/design/tool-design.md (components/toolParts.jsx)
import { PanelFigures } from "../../../components/tileParts.jsx"; // TASKS.csv #5853
import { t as tr } from "../../../lib/i18n.js";

export const box = { width: "100%", minWidth: 0, boxSizing: "border-box", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 8, color: "var(--color-text)", fontSize: "var(--font-size-base)", minHeight: 34, padding: "6px 8px" };
export const muted = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.4 }, amber = { ...muted, color: "var(--color-warn-text)" };
export const amberBox = { ...amber, background: "var(--color-warn-bg)", border: "1px solid var(--color-warn-border)", borderRadius: 5, padding: "5px 7px" };
// two choices side by side; wrap: one under the other when a heading would not fit (the panel at 220 px)
export const Pair = ({ wrap = false, children }) => <div style={{ display: "grid", gridTemplateColumns: wrap ? "repeat(auto-fit, minmax(110px, 1fr))" : "repeat(2, minmax(0, 1fr))", gap: 8, alignItems: "end" }}>{children}</div>;
export const Head = ({ children, end }) => <div style={{ display: "flex", alignItems: "center", gap: 5, fontSize: "var(--font-size-xs)", fontWeight: 600, color: "var(--color-text-secondary)" }}>{children}{end}</div>;
export const Tick = ({ title, checked, onChange, disabled, children }) => <label title={title} style={{ display: "flex", alignItems: "flex-start", gap: 6, fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", cursor: "pointer" }}><input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} style={{ marginTop: 2 }} /><span>{children}</span></label>;
// key numbers in a line: [name, value, tooltip, warn (amber: over a limit)]
export const Chips = ({ items }) => <div style={{ display: "flex", flexWrap: "wrap", gap: 5, fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }}>{items.filter(Boolean).map(([name, value, title, warn]) => <span key={name} className="ge-stat" title={title} style={{ padding: "2px 8px", ...(warn ? { color: "var(--color-warn-text)", borderColor: "var(--color-warn-border)" } : null) }}>{name} <b><bdi dir="ltr">{value}</bdi></b></span>)}</div>;
// a choice in a pane's "⋯": it closes the menu, then acts
export const menuItem = (act) => (e) => { const menu = e?.currentTarget?.closest("details"); if (menu) menu.open = false; act(e); };
export const num = (v) => <bdi dir="ltr">{v}</bdi>;

// the surfaces of a run (lib/paneSteps.js runResult): its heading and its figures
export const onlySurface = (surfaces, r) => (r?.names.length === 1 && surfaces.find((s) => s.params?.runId === r.runId)) || null; // #5853: what the squares act on, when a run made one
export const runTitle = (r) => (r.names.length > 1 ? `${r.names[0]} +${r.names.length - 1}` : r.names[0]);
export function RunFigures({ r }) {
  const m = (x) => (x == null ? "—" : num(`${x} m`));
  return <PanelFigures tiles={[
    [tr("Typical miss"), m(r.typicalMissM), null, null, tr("How far the surfaces pass from the logged contacts")],
    [tr("Worst miss"), m(r.worstMissM)],
    [tr("Surfaces"), r.n.toLocaleString(), null, null, r.names.join(", ")],
    r.left > 0 && [tr("Contacts left out"), num(`${r.left.toLocaleString()} / ${r.of.toLocaleString()}`), null, "some"],
  ]} />;
}
