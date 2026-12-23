// TASKS.csv #5369 — accents and Arabic in DXF. GeoStrix writes R12, whose text readers (GDAL / QGIS, AutoCAD) take as the Windows code page that
// $DWGCODEPAGE names (1252 when none): UTF-8 came out as "BÃ salt". A file with a letter outside plain ASCII is written in one code page, named in
// its header; a plain file is left byte for byte. GDAL does not read the \U+XXXX escape, so it is only for letters the chosen page lacks.
import { pacedSteps, runSteps } from "./compactTable.js"; // TASKS.csv #5450
const PAGES = [1252, 1256, 1250, 1251]; // western European, Arabic, central European, Cyrillic: the first of those that lack the fewest letters
const STEP = 1 << 20;
// GDAL (QGIS) reads ANSI_1252 as Latin-1, so what 1252 keeps at 0x80-0x9F (the dash of "file \u2014 layer", curly quotes, the euro sign) would come out
// as control characters there, and it shows an escape as typed: such a mark is written as the ASCII it looks like
const LOOKS = new Map([["\u2010\u2011\u2012\u2013\u2014\u2015\u2212", "-"], ["\u2018\u2019\u201a\u201b", "'"], ["\u201c\u201d\u201e\u201f", '"'], ["\u2026", "..."],
  ["\u2022", "*"], ["\u20ac", "EUR"], ["\u2122", "TM"], ["\u2030", "o/oo"], ["\u2039", "<"], ["\u203a", ">"], ["\u0152", "OE"], ["\u0153", "oe"], ["\u0160", "S"],
  ["\u0161", "s"], ["\u017d", "Z"], ["\u017e", "z"], ["\u0178", "Y"], ["\u0192", "f"]].flatMap(([marks, as]) => [...marks].map((m) => [m.codePointAt(0), as])));

// the text in pieces: a mesh file is too long to hold twice
function* pieces(content) {
  if (typeof content === "string") {
    for (let i = 0; i < content.length; ) {
      let j = Math.min(content.length, i + STEP);
      if (j < content.length && (content.charCodeAt(j - 1) & 0xfc00) === 0xd800) j--; // not between the halves of a pair
      yield content.slice(i, j);
      i = j;
    }
    return;
  }
  const dec = new TextDecoder();
  for (let i = 0; i < content.length; i += STEP) yield dec.decode(content.subarray(i, i + STEP), { stream: true });
  const tail = dec.decode();
  if (tail) yield tail;
}

// code point -> byte, for the upper half of a Windows code page
function pageMap(page) {
  const dec = new TextDecoder(`windows-${page}`), map = new Map();
  for (let b = 128; b < 256; b++) { const ch = dec.decode(Uint8Array.of(b)); if (ch !== "\ufffd") map.set(ch.codePointAt(0), b); }
  return map;
}

// a plain loop: .every() took 1.4 s over an 86 MB mesh
function* plainBytes(u8) {
  for (let i = 0; i < u8.length; i++) { if (u8[i] > 127) return false; if ((i & 1048575) === 1048575) yield; }
  return true;
}

// what to write to disk for a DXF: the content as it is (a string or UTF-8 bytes) when it is plain ASCII, else bytes in a code page
export const dxfFileContent = (content) => runSteps(contentSteps(content));
// the same with pauses (TASKS.csv #5450): 3 s for a million triangles, and every surface's header has a dash
export const dxfFileContentPaced = (content) => pacedSteps(contentSteps(content));
function* contentSteps(content) {
  const src = content instanceof ArrayBuffer ? new Uint8Array(content) : content;
  if (typeof src === "string" ? !/[^\x00-\x7f]/.test(src) : yield* plainBytes(src)) return content;
  const count = new Map();
  for (const text of pieces(src)) {
    const re = /[^\x00-\x7f]/gu;
    for (let m; (m = re.exec(text)); ) { const c = m[0].codePointAt(0); count.set(c, (count.get(c) || 0) + 1); }
    yield;
  }
  let best = null;
  for (const page of PAGES) {
    const map = pageMap(page);
    let lacks = 0;
    for (const [c, n] of count) if (!map.has(c)) lacks += n;
    if (!best || lacks < best.lacks) best = { page, map, lacks };
    if (!lacks) break;
  }
  const out = [], enc = new TextEncoder();
  let total = 0, first = true;
  for (let text of pieces(src)) {
    if (first) { text = text.replace(/9\r?\n\$ACADVER\r?\n1\r?\nAC\d+\r?\n/, (m) => `${m}9\n$DWGCODEPAGE\n3\nANSI_${best.page}\n`); first = false; }
    if (!/[^\x00-\x7f]/.test(text)) { const b = enc.encode(text); out.push(b); total += b.length; yield; continue; } // #5450 — plain: nothing to look up
    const buf = new Uint8Array(text.length * 7); // "\U+XXXX" is the longest a letter gets
    let len = 0;
    for (let i = 0; i < text.length; i++) {
      let c = text.charCodeAt(i);
      if (c < 128) { buf[len++] = c; continue; }
      if (c >= 0xd800 && c < 0xe000) { c = text.codePointAt(i); if (c > 0xffff) i++; }
      const byte = best.map.get(c), as = byte == null || (best.page === 1252 && byte < 160) ? LOOKS.get(c) : null;
      if (as) for (const ch of as) buf[len++] = ch.charCodeAt(0);
      else if (byte != null) buf[len++] = byte;
      else if (c > 0xffff) buf[len++] = 95; // past what the escape holds: "_"
      else for (const ch of `\\U+${c.toString(16).toUpperCase().padStart(4, "0")}`) buf[len++] = ch.charCodeAt(0);
    }
    out.push(buf.slice(0, len));
    total += len;
    yield;
  }
  const bytes = new Uint8Array(total);
  let at = 0;
  for (const part of out) { bytes.set(part, at); at += part.length; yield; }
  return bytes;
}

// Reading (Main's rules): AutoCAD 2007 (AC1021) and later is always UTF-8, though it still names a code page. Older: UTF-8 when the bytes are that
// (every earlier GeoStrix export, and programs that write it under an old header), else the code page the header names, else Windows-1252.
const PAGE_NAMES = { 874: "windows-874", 932: "shift_jis", 936: "gbk", 949: "euc-kr", 950: "big5", ...Object.fromEntries([0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => [1250 + i, `windows-125${i}`])) };

// what a file's header says, from its first bytes
export function dxfHeader(head) {
  const text = new TextDecoder("latin1").decode(head.subarray(0, 1 << 16));
  const version = Number(/\$ACADVER\s+1\s+AC(\d{4})/.exec(text)?.[1]), page = PAGE_NAMES[/\$DWGCODEPAGE\s+3\s+ANSI_(\d+)/i.exec(text)?.[1]];
  return { utf8Only: version >= 1021, page: page || "windows-1252" };
}

// a whole DXF's bytes as text: one decode, except that an old file that is not UTF-8 is read again in its code page
export function dxfText(bytes) {
  const u8 = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const { utf8Only, page } = dxfHeader(u8);
  if (!utf8Only) {
    try { return new TextDecoder("utf-8", { fatal: true }).decode(u8); } catch (err) { if (err.name !== "TypeError") throw err; }
  }
  return new TextDecoder(utf8Only ? "utf-8" : page).decode(u8);
}

// every reader of a whole DXF file takes its text from here
export const readDXF = async (file) => dxfText(await file.arrayBuffer());

// "\U+00E9" back to the letter: AutoCAD's escape, in names and text
export const dxfUnescape = (s) => (s.includes("\\U+") ? s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16))) : s);
