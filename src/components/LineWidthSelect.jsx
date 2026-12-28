// TASKS.csv #5230 — one control for the width of a line layer, on a boundary / contour card and on a map-layer card alike.
import { LINE_WIDTHS, lineWidthChoice } from "../lib/lineWidth.js";
import { t as tr } from "../lib/i18n.js";
import { PickBox } from "./tileParts.jsx";

export default function LineWidthSelect({ value, onChange, style, tile = false /* #5948: a side panel's box */ }) {
  const label = { thin: tr("Thin"), normal: tr("Normal"), thick: tr("Thick"), heavier: tr("Heavier") };
  if (tile) return <PickBox label={tr("Width")} value={lineWidthChoice({ lineWidth: value })} onChange={(k) => onChange(LINE_WIDTHS.find((w) => w[0] === k)[1])} options={LINE_WIDTHS.map(([k]) => [k, label[k]])} />;
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 5, ...style }}>
      <span style={{ color: "var(--color-text-faint)", width: 46, flexShrink: 0 }}>{tr("Width")}</span>
      <select value={lineWidthChoice({ lineWidth: value })} aria-label={tr("Width")} onChange={(e) => onChange(LINE_WIDTHS.find((w) => w[0] === e.target.value)[1])}
        style={{ background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4, fontSize: "var(--font-size-sm)", color: "var(--color-text)", padding: "2px 4px" }}>
        {LINE_WIDTHS.map(([k]) => <option key={k} value={k}>{label[k]}</option>)}
      </select>
    </div>
  );
}
