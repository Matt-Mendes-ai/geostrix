// TASKS.csv #3681 (Fireweed rehearsal round 3) — a single hole renamed or deleted from its own row in the Holes list (a core shack's typo, an abandoned hole):
// the hole id changed, or the hole removed, in EVERY table that keys rows by it — collars, survey, the interval and point layers, assays, the custom layers,
// and the intercept ids that carry it — as one step (the store applies these in one handler, so one Undo restores all). Pure: rows in, rows out; a table
// with no row for the hole comes back as the same object (no copy, no change).
import { rowsOf } from "./rowTable.js";
import { bytesToB64, b64ToBytes } from "./base64.js";
import { parseInterceptKey, escapeHoleId } from "./interceptKey.js"; // TASKS.csv #5177

const rowsArray = (x) => (Array.isArray(x) ? x : rowsOf(x));

// the rows with hole_id `from` re-keyed to `to`; the same input when none is
export function renameInRows(rows, from, to) {
  const list = rowsArray(rows);
  if (!Array.isArray(list) || !list.some((r) => r && r.hole_id === from)) return rows;
  return list.map((r) => (r && r.hole_id === from ? { ...r, hole_id: to } : r));
}
// the rows without the hole's; the same input when it has none
export function deleteInRows(rows, id) {
  const list = rowsArray(rows);
  if (!Array.isArray(list) || !list.some((r) => r && r.hole_id === id)) return rows;
  return list.filter((r) => !(r && r.hole_id === id));
}
// TASKS.csv #5634 — the spectra (lib/spectra/sets.js: parallel lists a set, the values base64 of 2 n bytes a reading); the same object when the hole has no reading
const decode = (s) => (Uint8Array.fromBase64 ? Uint8Array.fromBase64(s) : b64ToBytes(s)); // native in the app: these are megabytes
const encode = (b) => (b.toBase64 ? b.toBase64() : bytesToB64(b));
export function renameInSpectra(spectra, from, to) {
  if (!spectra?.sets.some((s) => s.hole.includes(from))) return spectra;
  return { sets: spectra.sets.map((s) => (s.hole.includes(from) ? { ...s, hole: s.hole.map((h) => (h === from ? to : h)) } : s)) };
}
export function deleteInSpectra(spectra, id) {
  if (!spectra?.sets.some((s) => s.hole.includes(id))) return spectra;
  return { sets: spectra.sets.map((s) => {
    if (!s.hole.includes(id)) return s;
    const bytes = decode(s.data), size = 2 * s.n, keep = [];
    s.hole.forEach((h, i) => { if (h !== id) keep.push(i); });
    const data = new Uint8Array(keep.length * size);
    keep.forEach((i, k) => data.set(bytes.subarray(i * size, (i + 1) * size), k * size));
    return { ...s, hole: keep.map((i) => s.hole[i]), at: keep.map((i) => s.at[i]), to: keep.map((i) => s.to[i]), data: encode(data) };
  }).filter((s) => s.hole.length) };
}
// an object of tables (the layers): each value that is a table of rows is edited, the rest (point surveys, flags) kept
export function mapLayers(layers, fn) {
  let changed = false;
  const out = {};
  for (const [k, v] of Object.entries(layers || {})) {
    const nv = k === "geophys_pts" || !v || typeof v !== "object" ? v : fn(v);
    if (nv !== v) changed = true;
    out[k] = nv;
  }
  return changed ? out : layers;
}
// the custom layers ({ id, name, rows }): each one's rows edited
export function mapCustomLayers(list, fn) {
  let changed = false;
  const out = (list || []).map((l) => { const rows = fn(l.rows); if (rows === l.rows) return l; changed = true; return { ...l, rows }; });
  return changed ? out : list;
}
// an intercept id is `${layerKey}:${hole_id}:${from}:${value}` (viewer/modelHelpers.js interceptId), the hole part escaped (#5177: interceptKey.js reads it back whole)
const idHole = (id) => parseInterceptKey(id)?.hole;
export function renameInInterceptIds(ids, from, to) {
  if (!Array.isArray(ids) || !ids.some((id) => idHole(id) === from)) return ids;
  return ids.map((id) => { const p = parseInterceptKey(id); return p && p.hole === from ? id.slice(0, p.start) + escapeHoleId(to) + id.slice(p.end) : id; });
}
export function deleteInInterceptIds(ids, id) {
  if (!Array.isArray(ids) || !ids.some((x) => idHole(x) === id)) return ids;
  return ids.filter((x) => idHole(x) !== id);
}
export function renameInInterceptSets(sets, from, to) {
  let changed = false;
  const out = (sets || []).map((s) => { const ids = renameInInterceptIds(s.ids, from, to); if (ids === s.ids) return s; changed = true; return { ...s, ids }; });
  return changed ? out : sets;
}
export function deleteInInterceptSets(sets, id) {
  let changed = false;
  const out = (sets || []).map((s) => { const ids = deleteInInterceptIds(s.ids, id); if (ids === s.ids) return s; changed = true; return { ...s, ids }; });
  return changed ? out : sets;
}

// what a rename to `to` would clash with: "" (fine), "empty", "same" or "exists"
export function renameProblem(collars, from, to) {
  const next = String(to ?? "").trim();
  if (!next) return "empty";
  if (next === from) return "same";
  if ((collars || []).some((c) => c.hole_id === next)) return "exists";
  return "";
}
// TASKS.csv #5176 (Codex audit 42, GS-511) — the rows an id ALREADY has in the survey, the interval layers, the assays and the custom layers (rows kept without a collar count): a rename to
// that id would merge them into one hole. -> holeRowCounts' shape and the total of the other tables
export function renameConflicts(f, to) {
  const c = holeRowCounts({ collars: [], survey: f?.survey, layers: f?.layers, assays: f?.assays, customLayers: f?.customLayers }, String(to ?? "").trim());
  return { ...c, total: c.survey + c.intervals + c.assays + c.custom };
}
// how many rows a hole has in each table (for the delete question): { collars, survey, intervals, assays, custom }
export function holeRowCounts(f, id) {
  const n = (rows) => { const list = rowsArray(rows); return Array.isArray(list) ? list.reduce((a, r) => a + (r && r.hole_id === id ? 1 : 0), 0) : 0; };
  let intervals = 0;
  for (const [k, v] of Object.entries(f.layers || {})) if (k !== "geophys_pts" && v && typeof v === "object") intervals += n(v);
  return { collars: n(f.collars), survey: n(f.survey), intervals, assays: n(f.assays), custom: (f.customLayers || []).reduce((a, l) => a + n(l.rows), 0) };
}

// TASKS.csv #3705 (follow-up of #3681) — what names the hole in text: a section's name ('Section through TU009 (az 46°)') and the hole it was asked for, a planned hole's name
// ('TU009-target'), and the Layout pages' text, titles, captions and hole filters. The id is replaced as a whole word: not inside a longer id ('TU0091'), and not a longer one that
// continues with a dash and a digit ('JS77-023-1'). Deleting a hole leaves the text as it is (it can't know what the words meant); a section drops the hole it was asked for.
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// TASKS.csv #5182 / #5183 (Codex audit 42, GS-517, GS-518) — the id is not rewritten inside a longer id on EITHER side ('BH-1-S', 'N-BH-1' stay when BH-1 is renamed;
// known: the project's other hole ids, so a longer id the text names stays whole), and an id that is only digits ('1') is rewritten only after a word that says it is a hole
// ('Hole 1', 'Section through 1'), never in a scale, a depth or a page number ('Section 1:1000, Page 1').
const HOLE_WORD = /(?:\b(?:holes?|drillholes?|boreholes?|ddh|dh|through))\s+#?$/i;
export function renameInText(text, from, to, { known = null } = {}) {
  if (typeof text !== "string" || !text.includes(from)) return text;
  const numeric = /^\d+$/.test(from);
  return text.replace(new RegExp(`(?<![A-Za-z0-9_])(?<![A-Za-z0-9_]-)${escapeRe(from)}(?![A-Za-z0-9_]|-\\d)`, "g"), (m, offset) => {
    if (numeric && !HOLE_WORD.test(text.slice(Math.max(0, offset - 16), offset))) return m;
    if (known?.size) {
      let l = offset, r = offset + m.length;
      while (l > 0 && /[A-Za-z0-9_.-]/.test(text[l - 1])) l--;
      while (r < text.length && /[A-Za-z0-9_.-]/.test(text[r])) r++;
      const token = text.slice(l, r).replace(/[.-]+$/, "");
      if (token !== from && known.has(token)) return m;
    }
    return to;
  });
}
// a hole filter ('H, BH-1 prospect=North'): terms split on commas and spaces; a term that IS the id is renamed, nothing else: 'H-S' (a filter on the longer id, or a part of ids) and a
// field term ('prospect=H') are not the hole
export function renameInFilter(filter, from, to) {
  if (typeof filter !== "string" || !filter.includes(from)) return filter;
  const out = filter.split(/([,\s]+)/).map((t, i) => (i % 2 === 0 && t === from ? to : t)).join("");
  return out === filter ? filter : out;
}
const mapObjStrings = (o, keys, from, to, opts) => {
  let out = o;
  for (const k of keys) { if (typeof o?.[k] !== "string") continue; const v = renameInText(o[k], from, to, opts); if (v !== o[k]) out = out === o ? { ...o, [k]: v } : { ...out, [k]: v }; }
  return out;
};
// TASKS.csv #5693 — what was dragged on a section is kept in labels.offsets under keys naming the hole ('box:<hole>|<from>' a Report result box,
// '<hole>|collar' and '|end' its name): they follow a rename, or the dragged thing went back to its automatic place
function renameInOffsets(s, from, to) {
  const offsets = s?.labels?.offsets, next = {};
  let hit = false;
  for (const [k, v] of Object.entries(offsets || {})) {
    const m = k.startsWith("plan:") ? null : /^(box:)?(.*)(\|[^|]*)$/.exec(k);
    if (m && m[2] === String(from)) hit = true;
    next[m && m[2] === String(from) ? `${m[1] || ""}${to}${m[3]}` : k] = v;
  }
  return hit ? { ...s, labels: { ...s.labels, offsets: next } } : s;
}
export function renameInSections(sections, from, to, opts) {
  let changed = false;
  const out = (sections || []).map((s) => {
    let n = renameInOffsets(mapObjStrings(s, ["name"], from, to, opts), from, to);
    if (n.holeAsked === from) n = { ...n, holeAsked: to };
    if (n !== s) changed = true;
    return n;
  });
  return changed ? out : sections;
}
export function deleteInSections(sections, id) {
  if (!(sections || []).some((s) => s?.holeAsked === id)) return sections;
  return sections.map((s) => { if (s?.holeAsked !== id) return s; const { holeAsked: _h, ...rest } = s; return rest; });
}
// TASKS.csv #5174 (Codex audit 42, GS-509) — a planned hole is linked to the drilled hole it became by its id (asDrilledHoleId, and actual.hole once the comparison ran): a rename of the
// collar moves the exact links with it (they stayed at the old id, so the comparison searched the old name and a reused id would have picked up another hole)
const sameId = (a, b) => a != null && b != null && String(a) === String(b);
export function renameInPlanned(planned, from, to, opts) {
  let changed = false;
  const out = (planned || []).map((p) => {
    let n = mapObjStrings(p, ["name"], from, to, opts);
    if (sameId(n.asDrilledHoleId, from)) n = n === p ? { ...p, asDrilledHoleId: to } : { ...n, asDrilledHoleId: to };
    if (sameId(n.actual?.hole, from)) n = { ...n, actual: { ...n.actual, hole: to } };
    if (n !== p) changed = true;
    return n;
  });
  return changed ? out : planned;
}
// TASKS.csv #5175 (GS-510) — a deleted collar leaves its plan counted as drilled (a link to a hole that is gone, so the program found nothing left to drill there and the prediction stayed
// kept). The live link is cleared and a plan marked 'drilled' is open again ('proposed'); the comparison already made stays as a record (actual.hole) and `unlinkedFrom` says which hole it
// was linked to. The same store step: one Undo gives the link back.
export function deleteInPlanned(planned, id) {
  if (!(planned || []).some((p) => sameId(p?.asDrilledHoleId, id))) return planned;
  return planned.map((p) => {
    if (!sameId(p?.asDrilledHoleId, id)) return p;
    const { asDrilledHoleId: _l, ...rest } = p;
    return { ...rest, asDrilledHoleId: null, unlinkedFrom: String(id), ...(p.status === "drilled" ? { status: "proposed" } : {}) };
  });
}
const LAYOUT_TEXT_KEYS = ["text", "title", "caption", "label", "name"];
export function renameInLayoutPages(pages, from, to, opts) {
  let changed = false;
  const out = (pages || []).map((pg) => {
    let pe = false;
    const elements = (pg?.elements || []).map((el) => {
      let n = mapObjStrings(el, LAYOUT_TEXT_KEYS, from, to, opts);
      const f = renameInFilter(el?.holeFilter, from, to); // #5182 — a filter is read term by term
      if (f !== el?.holeFilter) n = n === el ? { ...el, holeFilter: f } : { ...n, holeFilter: f };
      // TASKS.csv #5181 (GS-516) — an atlas page's map marks its hole by id beside the collar (viewport.markHole); a strip log picture keeps the id it was drawn with
      if (sameId(n.markHole?.id, from)) n = { ...n, markHole: { ...n.markHole, id: to } };
      if (n.type === "image" && n !== el && n.label !== el.label && /^strip log\b/i.test(String(el.label || ""))) n = { ...n, renamedFrom: el.renamedFrom ?? from };
      if (n !== el) pe = true;
      return n;
    });
    // the page's own name: an atlas page (its map marks this hole) is named for the hole; any other name takes the bounded text rule
    const atlas = (pg?.elements || []).some((el) => sameId(el?.markHole?.id, from));
    const name = typeof pg?.name === "string" ? (atlas && pg.name === from ? to : renameInText(pg.name, from, to, opts)) : pg?.name;
    if (!pe && name === pg?.name) return pg;
    changed = true;
    return { ...pg, ...(name !== pg.name ? { name } : {}), elements: pe ? elements : pg.elements };
  });
  return changed ? out : pages;
}
