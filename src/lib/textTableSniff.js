// TASKS.csv #3737 (Scottie Gold review) — a survey table saved as .sur or .tx is refused by its extension ("Not imported from this drop") with nothing said of what it is.
// A small text table (three or more lines of three or more fields, mostly numbers, no binary bytes) is named as one, with the way in: rename it .csv.
// text: the first few KB of the file. -> true when it reads as a delimited text table
export function looksLikeTextTable(text) {
  const s = String(text ?? "");
  if (!s || s.includes("\u0000")) return false;
  const lines = s.split(/\r\n|\r|\n/).map((l) => l.trim()).filter(Boolean).slice(0, 12);
  if (lines.length < 3) return false;
  const delim = (l) => l.split(l.includes(",") ? "," : l.includes("\t") ? "\t" : l.includes(";") ? ";" : /\s+/).map((t) => t.trim()).filter((t) => t !== "");
  const rows = lines.map(delim).filter((t) => t.length >= 3);
  if (rows.length < 3 || rows.length < 0.6 * lines.length) return false;
  const numeric = rows.slice(1).flat().filter((t) => Number.isFinite(Number(t))).length, total = rows.slice(1).flat().length;
  return total > 0 && numeric / total >= 0.5;
}

// TASKS.csv #5999 — a .txt whose lines are a table: under a line of three or more names set apart by tabs, commas or semicolons (notes may stand above it), nearly
// every line has as many fields. Words count as well as numbers (a rock log), and an empty cell is a field. text: the first lines, whole
export function isDelimitedTable(text) {
  const s = String(text ?? "");
  if (!s || s.includes("\u0000")) return false;
  const lines = s.split(/\r\n|\r|\n/).filter((l) => l.trim() && !l.startsWith("#")).slice(0, 80);
  const width = (l, d) => { let n = 1, q = false; for (const c of l) { if (c === '"') q = !q; else if (c === d && !q) n++; } return n; };
  return ["\t", ",", ";"].some((d) => {
    const w = lines.map((l) => width(l, d)), h = w.findIndex((n, i) => n >= 3 && i + 1 < w.length && (w[i + 1] === n || w[i + 1] === n + 1));
    if (h < 0) return false;
    const under = w.slice(h + 1), names = lines[h].split(d).filter((c) => c.trim());
    return names.length >= 3 && names.every((c) => c.trim().length <= 60) && under.filter((n) => n === w[h] || n === w[h] + 1).length >= 0.8 * under.length;
  });
}
