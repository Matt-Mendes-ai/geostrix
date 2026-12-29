// TASKS.csv #5705 — two looks of a one-click sheet's items, drawn by the lines and widths lib/layoutFramedSheets.js worked out, so that the page shows what its
// planner counted: a key whose swatches run on like words, and the intercept table with its dark heading and its note under it.
import React from "react";
import PatternSwatch from "./PatternSwatch.jsx";
import { flowFit, sheetTableFit } from "../lib/layoutFramedSheets.js";
import { measureTableText, isTailRow } from "../lib/collarTable.js";

const INK = "#1a2028", RTL = /[\u0590-\u08ff]/, dirOf = (text) => (RTL.test(String(text)) ? "rtl" : "ltr");

// #6046 — the box's words with Arabic among them: each line runs, and stands, the way its own words do (numbers keep their order: lib/ltrNumbers.js)
export const sheetLines = (el, text) => (!/^sheet/.test(el.id) || !RTL.test(text) ? text : text.split("\n").map((line, i) => <div key={i} dir={dirOf(line)} style={{ textAlign: el.align || "start" }}>{line || "\u00a0"}</div>));

export function FlowKey({ el, font, more }) {
  const { px, lines, left } = flowFit(el.items || [], { w: Number(el.w) || 200, h: Number(el.h) || 100, stack: !!el.stack, measure: measureTableText(font) }), size = px - 1;
  const swatch = ([, color, opt]) => {
    const box = { width: size, height: size, flexShrink: 0, display: "inline-block", boxSizing: "border-box" };
    return opt?.svg ? <span style={{ ...box, display: "inline-flex", alignItems: "center", justifyContent: "center" }} dangerouslySetInnerHTML={{ __html: opt.svg }} />
      : opt?.pattern != null ? <PatternSwatch code={opt.pattern} color={color} size={size} style={{ ...box, border: "0.5px solid #999" }} /> : <span style={{ ...box, background: color, border: "0.5px solid #999" }} />;
  };
  return (
    <div data-flow-key="" style={{ fontSize: px, color: INK, fontFamily: font, whiteSpace: "nowrap" }}>
      {lines.map((l, i) => {
        const text = l.head ?? l.note;
        return (
          <div key={i} dir={text != null ? dirOf(text) : undefined} style={{ height: l.h, display: "flex", alignItems: "flex-end", gap: 10, lineHeight: `${px + 4}px`, ...(l.head != null ? { fontWeight: 600 } : {}) }}>
            {text ?? l.cells.map((c, k) => <span key={k} dir={dirOf(c.text)} style={{ display: "inline-flex", alignItems: "center", gap: 4, ...(c.swatch ? {} : { paddingInlineStart: size + 4 }) }}>{c.swatch && swatch(el.items[c.item])}<span>{c.text}</span></span>)}
          </div>
        );
      })}
      {left > 0 && <div style={{ lineHeight: `${px + 4}px`, fontStyle: "italic" }}>{more?.(left)}</div>}
    </div>
  );
}

export function SheetTable({ el, font, border, note }) {
  const rows = el.rows || [], columns = el.columns || [], w = Number(el.w) || 520, f = sheetTableFit({ columns, need: el.need, fontPt: el.fontPt, widthPx: w - 2, measure: measureTableText(font) });
  const cell = (j) => ({ padding: `0 ${f.pad}px`, textAlign: el.align?.[j] === "right" ? "right" : "start", whiteSpace: "nowrap", overflow: "hidden" });
  return (
    <>
      <div style={{ border, background: "#fff", boxSizing: "border-box" }}>
        <table dir={dirOf(columns[0])} style={{ width: "100%", borderCollapse: "collapse", tableLayout: "fixed", fontSize: f.px, fontVariantNumeric: "tabular-nums", lineHeight: 1.2 }}>
          <colgroup>{f.widths.map((v, j) => <col key={j} style={{ width: v }} />)}</colgroup>
          <thead><tr style={{ height: f.headH, background: "#163747", color: "#fff" }}>{f.headLines.map((lines, j) => <th key={j} style={{ ...cell(j), fontWeight: 600, verticalAlign: "middle", lineHeight: 1.25 }}>{lines.map((l, k) => <div key={k}>{l}</div>)}</th>)}</tr></thead>
          <tbody>{rows.map((r, i) => (isTailRow(r)
            ? <tr key={i} style={{ height: f.rowH }}><td colSpan={columns.length} style={{ ...cell(0), fontStyle: "italic" }}>{r[0]}</td></tr>
            : <tr key={i} style={{ height: f.rowH, borderTop: i ? "1px solid #e3e7ec" : undefined }}>{columns.map((_, j) => <td key={j} style={{ ...cell(j), ...(j === el.bold ? { fontWeight: 700 } : {}) }}><bdi dir={dirOf(r[j])}>{r[j]}</bdi></td>)}</tr>))}</tbody>
        </table>
      </div>
      {note && <div dir={dirOf(note)} style={{ marginTop: 6, fontSize: 11, lineHeight: "15px", color: "#46586a", whiteSpace: "normal" }}>{note}</div>}
    </>
  );
}
