// TASKS.csv #5394 — what an edit of a data table cell stores. `was`: what the cell held before the edit began (not at the last key: "-" on the way to
// "-60" would turn a number cell into a text one). A number cell stays numeric so a hand-edited coordinate or grade does not become text, and reads a
// decimal comma as the number boxes do; what cannot be read as a number is kept as typed rather than dropped; only spaces is a blank (Number("  ") is 0).
import { parseDecimal } from "./parseDecimal.js";

// what the rest of a column holds, for an edited cell that does not say by itself (empty, or left with text that was no number)
export function columnKind(rows, rowIdx, col) {
  let n = 0;
  for (let i = 0; i < rows.length; i++) {
    const v = i === rowIdx ? null : rows[i][col];
    if (v != null && v !== "") n += typeof v === "number" ? 1 : -1;
  }
  return n > 0 ? "number" : n < 0 ? "text" : null;
}

export function cellValue(was, text, column = null) {
  if (typeof was !== "number" && (column === "text" || (column === null && was != null))) return text;
  if (!text.trim()) return null;
  const read = parseDecimal(text);
  return read.ok ? read.value : text;
}
