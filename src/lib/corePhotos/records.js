// TASKS.csv #5296 (core and RC chip-tray photos along holes) — from a folder listing (and a pattern, or a table) to the records a project keeps. Pure.
// A record is { hole_id, from, to, root, rel, kind, label, size, mtime }: about 150 bytes, the picture itself stays on disk (project.corePhotos.items).
// Every file gets a status and nothing is dropped silently: the preview counts them all (names that fit, holes not in the project, depths that do not make an interval,
// names that fit no pattern, picture types GeoStrix does not read yet).
import { FEET } from "../localGrid.js";
import { metres6 } from "../depthKey.js";
import { applyTemplates, holeMatch, normHole, parseNumber, PICTURE_EXT } from "./names.js";

const CONVERT = /\.(heic|heif|tiff?)$/i; // phone and scanner pictures: counted, told to convert to JPEG or PNG
const OTHER_PIC = /\.(bmp|gif|webp|cr2|cr3|nef|arw|dng|raw|orf|rw2)$/i;

// listing: [{ rel, size, mtime }] (the folder's files, "/" in rel) -> { photos, convert, other, notPictures, files }
export function classifyFiles(listing) {
  const photos = []; let convert = 0, other = 0, notPictures = 0;
  for (const f of listing || []) {
    if (PICTURE_EXT.test(f.rel)) photos.push(f);
    else if (CONVERT.test(f.rel)) convert++;
    else if (OTHER_PIC.test(f.rel)) other++;
    else notPictures++;
  }
  return { photos, convert, other, notPictures, files: photos.length + convert + other + notPictures };
}

const TALLY = ["ok", "unknownHole", "badDepth", "noMatch", "noFile", "fileAmbiguous", "boxNotInTable", "boxAmbiguous", "needsDepths"];
function report(rows, cls) {
  const r = { files: cls?.files ?? rows.length, supported: cls?.photos.length ?? rows.length, convert: cls?.convert ?? 0, other: cls?.other ?? 0, notPictures: cls?.notPictures ?? 0, unchecked: 0 };
  for (const k of TALLY) r[k] = 0;
  for (const row of rows) { r[row.status] = (r[row.status] || 0) + 1; if (row.unchecked) r.unchecked++; }
  return r;
}

// the hole of a name or table row, as a status: ok / unknownHole (with the suggestion) ; with no collars the name is kept as written and marked unchecked
function placeHole(raw, holeIds, aliases) {
  const text = String(raw ?? "").trim();
  if (!text) return { status: "noMatch", hole_id: null };
  if (aliases && aliases[text]) return { status: "ok", hole_id: aliases[text], how: "alias" };
  if (!holeIds || !holeIds.length) return { status: "ok", hole_id: text, unchecked: true };
  const m = holeMatch(text, holeIds);
  return m.id ? { status: "ok", hole_id: m.id, how: m.how } : { status: "unknownHole", hole_id: null, suggest: m.suggest ?? null, ...(m.choices ? { choices: m.choices } : {}) };
}
const interval = (from, to) => Number.isFinite(from) && Number.isFinite(to) && from >= 0 && to > from;

export function buildFromTemplates(cls, templates, { holeIds = [], aliases = null, holeFromFolder = false, fixedHole = "" } = {}) {
  const rows = [], knownHoles = new Set((holeIds || []).map(normHole));
  for (const f of cls.photos) {
    const base = { rel: f.rel, size: f.size ?? null, mtime: f.mtime ?? null, hole_id: null, rawHole: "", from: null, to: null, box: "", label: "" };
    const p = applyTemplates(templates, f.rel, { holeFromFolder, fixedHole, knownHoles });
    if (!p) { rows.push({ ...base, status: "noMatch" }); continue; }
    const row = { ...base, rawHole: p.hole, from: p.from, to: p.to, box: p.box, label: p.label, tpl: p.tpl };
    if (p.from == null && p.to == null) { // a box number and no depths: a table gives them (joinBoxTable); the hole may be named here or in the table
      const h = p.hole ? placeHole(p.hole, holeIds, aliases) : { status: "ok", hole_id: null };
      rows.push({ ...row, ...h, status: h.status === "ok" ? "needsDepths" : h.status }); continue;
    }
    const h = placeHole(p.hole, holeIds, aliases);
    if (h.status !== "ok") { rows.push({ ...row, ...h }); continue; }
    rows.push({ ...row, ...h, status: interval(p.from, p.to) ? "ok" : "badDepth" });
  }
  return { rows, report: report(rows, cls) };
}

// ---- tables
const HEAD = {
  hole: /^(hole|hole.?id|holeid|bhid|bh|drill.?hole|dh|collar)\b/i,
  from: /(^|[_\s])(depth.?from|from|start|top)([_\s(]|$)/i,
  to: /(^|[_\s])(depth.?to|to|end|bottom)([_\s(]|$)/i,
  file: /(file.?name|filename|file|photo|image|picture|path)/i,
  box: /(box|tray)/i,
  label: /(label|type|kind|condition|dry|wet)/i,
};
export function guessTableMapping(headers) {
  const out = { hole: -1, from: -1, to: -1, file: -1, box: -1, label: -1 }, used = new Set();
  const order = ["hole", "from", "to", "box", "file", "label"];
  for (const k of order) {
    const i = (headers || []).findIndex((h, ix) => !used.has(ix) && HEAD[k].test(String(h ?? "").trim()));
    if (i >= 0) { out[k] = i; used.add(i); }
  }
  return out;
}
// the rows of a parsed table as { hole, from, to, file, box, label } objects, by a mapping of column positions
export function tableObjects(headers, rows, mapping) {
  const cell = (r, k) => (mapping[k] >= 0 ? r[mapping[k]] ?? "" : "");
  return (rows || []).map((r) => ({ hole: cell(r, "hole"), from: cell(r, "from"), to: cell(r, "to"), file: cell(r, "file"), box: cell(r, "box"), label: cell(r, "label") }));
}

// a table with a file column: one photo a row, the file found in the listing by its path, or by its name when only one file has it
export function rowsFromTable(table, cls, { holeIds = [], aliases = null, fixedHole = "" } = {}) {
  const byRel = new Map(cls.photos.map((f) => [f.rel.toLowerCase(), f])), byName = new Map();
  for (const f of cls.photos) { const k = f.rel.slice(f.rel.lastIndexOf("/") + 1).toLowerCase(); (byName.get(k) || byName.set(k, []).get(k)).push(f); }
  const rows = [];
  for (const t of table) {
    const want = String(t.file ?? "").trim().replace(/\\/g, "/").replace(/^\.?\//, ""), key = want.toLowerCase();
    const base = { rel: want, size: null, mtime: null, hole_id: null, rawHole: String(t.hole ?? ""), from: parseNumber(t.from), to: parseNumber(t.to), box: String(t.box ?? ""), label: String(t.label ?? "") };
    let f = byRel.get(key), status = null;
    if (!f) { const hits = byName.get(key.slice(key.lastIndexOf("/") + 1)) || []; const ends = hits.filter((h) => h.rel.toLowerCase().endsWith(`/${key}`) || h.rel.toLowerCase() === key); if (ends.length === 1) f = ends[0]; else if (hits.length === 1 && !key.includes("/")) f = hits[0]; else status = hits.length > 1 ? "fileAmbiguous" : "noFile"; }
    if (!f) { rows.push({ ...base, status: status || "noFile" }); continue; }
    const row = { ...base, rel: f.rel, size: f.size ?? null, mtime: f.mtime ?? null };
    const h = placeHole(t.hole || fixedHole, holeIds, aliases);
    if (h.status !== "ok") { rows.push({ ...row, ...h }); continue; }
    rows.push({ ...row, ...h, status: interval(row.from, row.to) ? "ok" : "badDepth" });
  }
  return { rows, report: report(rows, cls) };
}

// photos named by box (a pattern with {box}) and a table with box, from, to (and the hole when box numbers restart in each hole)
export function joinBoxTable(photoRows, table, { holeIds = [], aliases = null } = {}) {
  const boxKey = (v) => { const n = parseNumber(String(v ?? "").trim()); return n == null ? String(v ?? "").trim().toLowerCase() : String(n); };
  const byBox = new Map();
  for (const t of table) { const k = boxKey(t.box); (byBox.get(k) || byBox.set(k, []).get(k)).push(t); }
  const rows = photoRows.map((r) => {
    if (r.status !== "needsDepths") return r;
    const hits = byBox.get(boxKey(r.box)) || [];
    const mine = r.hole_id ? hits.filter((t) => { const m = placeHole(t.hole, holeIds, aliases); return m.hole_id != null && normHole(m.hole_id) === normHole(r.hole_id); }) : hits;
    if (!mine.length) return { ...r, status: hits.length && r.hole_id ? "boxNotInTable" : "boxNotInTable" };
    if (mine.length > 1) return { ...r, status: "boxAmbiguous" };
    const t = mine[0], h = r.hole_id ? { status: "ok", hole_id: r.hole_id, how: r.how, unchecked: r.unchecked } : placeHole(t.hole, holeIds, aliases);
    if (h.status !== "ok") return { ...r, ...h };
    const from = parseNumber(t.from), to = parseNumber(t.to);
    return { ...r, ...h, from, to, label: r.label || String(t.label ?? ""), status: interval(from, to) ? "ok" : "badDepth" };
  });
  return { rows, report: report(rows, null) };
}

// TASKS.csv #5746 — a preview ({ rows, report }) whose depths are in feet, in metres
export const metresOf = (v, feet) => (feet && v != null ? metres6(v * FEET) : v);
export const inMetres = (out, feet) => (feet ? { ...out, rows: out.rows.map((r) => ({ ...r, from: metresOf(r.from, true), to: metresOf(r.to, true) })) } : out);
// how many of the photos to add start past the end of their hole
export const pastEnd = (rows, collars) => { const end = new Map((collars || []).map((c) => [c.hole_id, Number(c.length)])); return rows.filter((r) => r.status === "ok" && end.get(r.hole_id) > 0 && r.from >= end.get(r.hole_id)).length; };

// ---- what the preview warns about: per hole and label, intervals that overlap and gaps over a limit (a dry and a wet photo of one interval are two labels)
export function analyseIntervals(rows, { gapOver = 0.5 } = {}) {
  const groups = new Map();
  for (const r of rows) { if (r.status !== "ok") continue; const k = `${r.hole_id}\u0000${r.label || ""}`; (groups.get(k) || groups.set(k, []).get(k)).push(r); }
  const overlaps = [], gaps = [];
  for (const g of groups.values()) {
    g.sort((a, b) => a.from - b.from || a.to - b.to);
    let end = g[0].to;
    for (let i = 1; i < g.length; i++) {
      const r = g[i];
      if (r.from < end - 0.01) overlaps.push({ hole_id: r.hole_id, label: r.label || "", from: r.from, to: Math.min(end, r.to) });
      else if (r.from - end > gapOver) gaps.push({ hole_id: r.hole_id, label: r.label || "", from: end, to: r.from });
      end = Math.max(end, r.to);
    }
  }
  return { overlaps, gaps };
}

// ---- the project's records
export function itemsOf(rows, rootId, { kind = "core", label = "" } = {}) {
  return rows.filter((r) => r.status === "ok").map((r) => ({ hole_id: r.hole_id, from: r.from, to: r.to, root: rootId, rel: r.rel, kind, label: r.label || label || "", size: r.size ?? null, mtime: r.mtime ?? null }));
}
// the same file is one photo: re-adding it replaces its depths
export function mergeItems(existing, incoming) {
  const key = (i) => `${i.root}\u0000${i.rel}`, at = new Map(), out = [];
  for (const i of existing || []) { at.set(key(i), out.length); out.push(i); }
  for (const i of incoming || []) { const k = key(i); if (at.has(k)) out[at.get(k)] = i; else { at.set(k, out.length); out.push(i); } }
  return out;
}
export const photosOfHole = (items, holeId, root = null) => (items || []).filter((i) => i.hole_id === holeId && (!root || i.root === root)).sort((a, b) => a.from - b.from || a.to - b.to);
