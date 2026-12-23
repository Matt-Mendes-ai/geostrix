// TASKS.csv #1351 (from the #1345 sweep) — survey files too big to read whole: Poplar's airborne magnetic CSV is 1.31 GB (2.6 million
// readings x 38 columns, a reading every ~1.5 m along the lines), the radiometrics 1.12 GB. GeoStrix refused anything over 150 MB as a
// point survey, because reading it whole (text + a row object per reading) would freeze or exhaust a modest laptop. Here the file is
// STREAMED: its header and first rows are read to choose the columns and estimate the reading count, then the whole file is read in
// chunks, keeping every n-th data row and only the columns asked for, so neither the whole text nor 2.6 million row objects exist.
// Pure apart from the Blob it is handed (File.stream() / Blob.slice, available in the renderer and in Node 18+).
import { parseClock } from "./diurnal.js"; // the XYZ reader reads clock times as geosoft.js parseXYZ does
import { xyzTokens } from "./geosoft.js"; // TASKS.csv #1351 — comma-separated XYZ lines, as parseXYZ splits them
import { budgetPause, nextTask } from "./compactTable.js"; // TASKS.csv #5439
import { isIdentifierHeader } from "./idHeader.js"; // TASKS.csv #4675 — id columns stay text, as in the ordinary reader

const DELIMS = [",", "\t", ";", "|"];

// split one line, honouring "quoted, fields" ("" inside quotes = a quote). TASKS.csv #4676 — a quote opens a quoted cell only at the
// start of the cell, as the ordinary reader (Papa) reads it: 5" core is text, not the start of a quoted cell running to the line end.
export function splitLine(line, d) {
  if (line.indexOf('"') < 0) return line.split(d);
  const out = []; let cur = "", q = false, start = true;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (q) { if (ch === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"' && start) { q = true; start = false; }
    else if (ch === d) { out.push(cur); cur = ""; start = true; }
    else { cur += ch; start = false; }
  }
  out.push(cur);
  return out;
}
// TASKS.csv #4676 — is a quoted cell still open at the end of this line (inQ: it was open at its start)? Then the record goes on past the
// line end: a quoted note holding a line break is one record, not two.
export function quoteOpen(line, d, inQ = false) {
  const dc = d.charCodeAt(0);
  let start = !inQ;
  for (let i = 0; i < line.length; i++) {
    const c = line.charCodeAt(i);
    if (inQ) { if (c === 34) { if (line.charCodeAt(i + 1) === 34) i++; else inQ = false; } }
    else if (c === 34 && start) { inQ = true; start = false; }
    else start = c === dc;
  }
  return inQ;
}
// lines -> records, a record running on while a quoted cell is open (#4676)
function joinRecords(lines, d) {
  const out = []; let pend = null;
  for (const l of lines) {
    if (pend !== null) { pend += "\n" + l; if (!quoteOpen(l, d, true)) { out.push(pend); pend = null; } continue; }
    if (l.indexOf('"') >= 0 && quoteOpen(l, d)) { pend = l; continue; }
    out.push(l);
  }
  return out; // a record still open at the end was cut with the sample: left out
}
// TASKS.csv #4675 — after the header, a line starting with "/" or "#" is a note only when it is narrower than the header (the ordinary
// reader's rule for "#", #720): a hole id "#2" or "/7" on a full-width line is a reading
const isNoteLine = (line, d, width) => { const c = line.charCodeAt(0); return (c === 47 || c === 35) && splitLine(line, d).length < width; };

// The header and first rows of a table from the start of the file. Lines before the header that are comments ("/" or "#", as a
// Geosoft export writes) are skipped. -> { headers, delimiter, sample: [{ header: value }], headerLine, dataStart (char offset of the
// first data line), avgRowChars } ; null when no header with two or more columns is found.
export function sniffTable(text, { maxSample = 2000 } = {}) {
  const lines = String(text).split(/\r?\n/);
  let hi = 0;
  while (hi < lines.length && (/^\s*$/.test(lines[hi]) || /^\s*[\/#]/.test(lines[hi]))) hi++;
  const head = lines[hi];
  if (head == null) return null;
  const delimiter = DELIMS.map((d) => [d, splitLine(head, d).length]).sort((a, b) => b[1] - a[1])[0];
  if (delimiter[1] < 2) return null;
  const d = delimiter[0], headers = splitLine(head, d).map((h) => h.trim());
  let dataStart = 0;
  for (let i = 0; i <= hi; i++) dataStart += lines[i].length + 1;
  // the last line of the chunk may be cut: leave it out of the sample and the length estimate. #4676 — records, not lines; #4675 — a
  // full-width line starting with "/" or "#" is a reading
  const body = joinRecords(lines.slice(hi + 1, -1), d).filter((l) => l.trim() && !isNoteLine(l, d, headers.length));
  const sample = body.slice(0, maxSample).map((l) => { const f = splitLine(l, d), r = {}; headers.forEach((h, j) => { r[h] = f[j] === undefined ? "" : f[j].trim(); }); return r; });
  const chars = body.reduce((a, l) => a + l.length + 1, 0);
  return { headers, delimiter: d, sample, headerLine: hi, dataStart, avgRowChars: body.length ? chars / body.length : NaN };
}

// rows about the file holds, from the sample's mean line length (bytes ~ chars for these ASCII files)
export const estimateRows = (fileBytes, sniff) => (sniff && sniff.avgRowChars > 0 ? Math.max(0, Math.round((fileBytes - sniff.dataStart) / sniff.avgRowChars)) : 0);

// TASKS.csv #5439 — a part's complete lines, one after another, with a pause for the window whenever a few ms are used and a look at the signal after
// it: a 4 MB part of quoted text was one block of 0.6-0.8 s. -> the text after the last line break (the next part's start)
const stopIfAborted = (signal) => { if (signal?.aborted) throw new DOMException("Aborted", "AbortError"); };
export async function takeLines(text, take, pause, signal = null) {
  let s = 0, e, n = 0;
  while ((e = text.indexOf("\n", s)) >= 0) {
    take(text.slice(s, e)); s = e + 1;
    if (++n % 32 === 0) { const p = pause(); if (p) { await p; stopIfAborted(signal); } }
  }
  return text.slice(s);
}

// Stream a Blob's rows. keep: the header names to keep (the others are not even split out of the kept lines' fields); every: keep data
// row 0, every, 2*every ... ; skipLines: header / comment lines before the data (sniffTable's headerLine + 1). Blank lines and note lines
// ("/" or "#" and narrower than the header, #4675) inside the data are not data rows. onProgress(fraction) about every 4 MB. signal: an
// AbortSignal. text (TASKS.csv #4675): header names read as text whatever they hold (the import's line and label columns); id
// columns (isIdentifierHeader) always are. A quoted cell may hold line breaks (#4676): its record runs on, across chunks.
// -> { rows: [{ name: number | string }], seen (data rows read), kept }
// A kept value is a NUMBER when the field is one, else a fresh copy of its text (interned: line names repeat): a substring of the
// chunk would keep the whole 4 MB chunk string alive, and a kept reading in every chunk then held the entire file's text (measured:
// a 2.7 GB heap peak reading Poplar's 1.37 GB CSV, freed only after the import).
const NUMERIC = /^[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?$/;
export async function streamTableRows(blob, { delimiter, headers, keep = headers, every = 1, skipLines = 1, onProgress = null, signal = null, chunkBytes = 4 << 20, text: textCols = [], pause = budgetPause(12, nextTask) } = {}) {
  const idx = keep.map((k) => headers.indexOf(k)).filter((i) => i >= 0), names = idx.map((i) => headers[i]);
  const asText = names.map((h) => textCols.includes(h) || isIdentifierHeader(h)); // #4675 — "001" and "1" stay two ids
  const maxIdx = idx.length ? Math.max(...idx) : -1;
  const decoder = new TextDecoder("utf-8");
  const rows = [], interned = new Map();
  const copy = (v) => { let s = interned.get(v); if (s === undefined) { s = Array.from(v).join(""); if (interned.size < 100000) interned.set(s, s); } return s; };
  const own = (v) => (v === "" ? "" : NUMERIC.test(v) ? +v : copy(v));
  const width = headers.length;
  let seen = 0, lineNo = 0, rest = "", read = 0, pend = null;
  const takeLine = (line) => {
    if (!line || !line.trim() || isNoteLine(line, delimiter, width)) return; // #4675 — "#2" on a full-width line is a reading
    if (seen++ % every !== 0) return;
    let f;
    if (line.indexOf('"') >= 0) f = splitLine(line, delimiter);
    else { f = []; let start = 0; for (let j = 0; j <= maxIdx; j++) { const e = line.indexOf(delimiter, start); if (e < 0) { f.push(line.slice(start)); start = line.length + 1; for (j++; j <= maxIdx; j++) f.push(""); break; } f.push(line.slice(start, e)); start = e + 1; } }
    const r = {};
    for (let j = 0; j < idx.length; j++) { const v = f[idx[j]]; r[names[j]] = v === undefined ? "" : asText[j] ? (v.trim() === "" ? "" : copy(v.trim())) : own(v.trim()); }
    rows.push(r);
  };
  const noCR = (l) => (l.charCodeAt(l.length - 1) === 13 ? l.slice(0, -1) : l);
  // one physical line (its \r kept): the lines before the data are skipped (#4675: only they are comments by position); a line that
  // leaves a quoted cell open waits for the rest of its record (#4676), which keeps its own line breaks
  const takeRaw = (raw) => {
    if (pend !== null) { pend += "\n" + raw; if (!quoteOpen(raw, delimiter, true)) { const rec = pend; pend = null; takeLine(noCR(rec)); } return; }
    if (lineNo < skipLines) { lineNo++; return; }
    if (raw.indexOf('"') >= 0 && quoteOpen(raw, delimiter)) { pend = raw; return; }
    takeLine(noCR(raw));
  };
  for (let pos = 0; pos < blob.size; pos += chunkBytes) {
    stopIfAborted(signal);
    const buf = await blob.slice(pos, Math.min(blob.size, pos + chunkBytes)).arrayBuffer();
    rest = await takeLines(rest + decoder.decode(buf, { stream: pos + chunkBytes < blob.size }), takeRaw, pause, signal);
    read = Math.min(blob.size, pos + chunkBytes);
    onProgress?.(read / blob.size);
  }
  if (rest) takeRaw(rest);
  if (pend !== null) { const rec = pend; pend = null; takeLine(noCR(rec)); } // a quote never closed: the rest of the file is its record, as Papa reads it
  return { rows, seen, kept: rows.length };
}

// TASKS.csv #1351 — a Geosoft .xyz too big to read whole (Poplar 706 MB, Aeroquest 256 MB), streamed by the same rules as
// geosoft.js parseXYZ: "/" lines are headers / comments ("//" plain comments), "Line N" (or "Tie N") opens a flight line (kept as
// _line), data tokens split on white space, "*" = no value, a clock time ("16:51:55.20") = seconds of the day, else a float.
// columns: the header parseXYZ found on the file's first part; keep: the column names to keep (_line is always kept).
// -> { rows: [{ _line, column: number | null }], seen, kept }
export async function streamXyzRows(blob, { columns, keep = columns, every = 1, onProgress = null, signal = null, chunkBytes = 4 << 20, pause = budgetPause(12, nextTask) } = {}) {
  const idx = keep.map((k) => columns.indexOf(k)).filter((i) => i >= 0), names = idx.map((i) => columns[i]);
  const decoder = new TextDecoder("utf-8");
  const rows = [], lineNames = new Map();
  let seen = 0, current = null, rest = "";
  const takeLine = (raw) => {
    const t = raw.trim();
    if (!t || t.charCodeAt(0) === 47 /* / */) return;
    const lm = /^(Line|Tie)\s+(\S+)/i.exec(t);
    // TASKS.csv #4237 — a tie line keeps its type, as parseXYZ does (#4158 (9)): 'Tie 10040' is not traverse 10040
    if (lm) { const id = /^tie$/i.test(lm[1]) ? `Tie ${lm[2]}` : lm[2]; let n = lineNames.get(id); if (n === undefined) { n = Array.from(id).join(""); lineNames.set(n, n); } current = n; return; }
    const toks = xyzTokens(t); // #1351
    // TASKS.csv #2828 (GSC geophysics review, 2026-11-12) — a plain line that IS the column header parseXYZ found (a Geosoft export whose "/" lines only
    // describe the file) is the header, not a reading
    if (!seen && toks.length === columns.length && toks.every((x, k) => x === columns[k])) return;
    if (seen++ % every !== 0) return;
    const r = { _line: current };
    for (let j = 0; j < idx.length; j++) {
      const tok = toks[idx[j]];
      if (tok === undefined || tok === "*" || tok === "") { r[names[j]] = null; continue; }
      const v = tok.indexOf(":") >= 0 ? parseClock(tok) : parseFloat(tok);
      r[names[j]] = Number.isFinite(v) ? v : null;
    }
    rows.push(r);
  };
  for (let pos = 0; pos < blob.size; pos += chunkBytes) {
    stopIfAborted(signal);
    const buf = await blob.slice(pos, Math.min(blob.size, pos + chunkBytes)).arrayBuffer();
    rest = await takeLines(rest + decoder.decode(buf, { stream: pos + chunkBytes < blob.size }), takeLine, pause, signal);
    onProgress?.(Math.min(blob.size, pos + chunkBytes) / blob.size);
  }
  if (rest) takeLine(rest);
  return { rows, seen, kept: rows.length };
}

// the first part of a file, cut after its last complete line, for a header and a sample
export async function headText(blob, bytes = 512 * 1024) {
  const t = await blob.slice(0, Math.min(blob.size, bytes)).text();
  if (blob.size <= bytes) return t;
  const cut = t.lastIndexOf("\n");
  return cut > 0 ? t.slice(0, cut + 1) : t;
}
