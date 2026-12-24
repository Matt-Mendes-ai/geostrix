// TASKS.csv #2894 (WA iron review) — the undo history held every big table the project had dropped. Each undo step is a reference to the
// fields of its moment (store.jsx undoSnapshot), so 'Remove all assays' and each re-import left the old 147,891-row assay table reachable
// for up to UNDO_MAX (60) steps (heap 554 -> 751 -> 948 MB over three rounds), and a removed 480,000-row log layer (with its THREE.Group)
// stayed too (1.75 GB after three). #2806 capped big map layers the same way; this does it for the two other big kinds:
// - custom layers, a list: a layer is known by its `rows` array (a rename or a style edit makes a new object that shares it). At most
//   KEEP_REMOVED big ones no longer in the project (nor in the redo steps) stay; an older one is dropped from every undo step that holds it,
//   so an Undo that far back restores the custom layers without it (the others of that step as they were).
// - the assay table, one value: at most KEEP_ASSAY_TABLES big replaced tables stay. An older step's table becomes the oldest kept one
//   (the table of the next step still held), so an Undo that far back restores everything else of that step and leaves the assays as they
//   were at that later point, never an empty table. The element definitions go with the table (TASKS.csv #4744: never Cu values under Au's);
//   only when both have the same elements in the same units does the step keep its own (its thresholds stay undoable).
// TASKS.csv #5641 — tables under BIG_ROWS had no limit at all (about 71 MB for five 15-element assay tables), so the replaced ones are also held to
// TABLE_BYTES, estimated: rows x fields, less the rows a table shares with the next newer one (an edited cell copies the list, not the rows).
// Kept whatever their size: the current data, the tables of the latest LATEST_STEPS steps and any under SMALL_BYTES.
// Small tables are never dropped. Dropping is said once, in one notice (store.jsx). Pure.
import { t as tr } from "./i18n.js";
import { lengthOf, isTable, rowsBuilt, rowsOf } from "./rowTable.js"; // TASKS.csv #3424

export const KEEP_REMOVED = 3; // big removed custom layers the history keeps (the newest)
export const KEEP_ASSAY_TABLES = 1; // big replaced assay tables the history keeps (the newest)
export const BIG_ROWS = 100000; // a table this long or longer counts; smaller ones are kept whatever their number

const len = (a) => lengthOf(a); // TASKS.csv #3424 — a Table counts its rows (it counted 0)

export const TABLE_BYTES = 48e6, SMALL_BYTES = 1e6, LATEST_STEPS = 2; // #5641
const SAMPLES = 64;
const builtRows = (t) => (isTable(t) ? (rowsBuilt(t) ? rowsOf(t) : null) : t);

// what keeping `t` costs beyond `newer` (the next newer table of its kind, already held): the list, and the rows not shared with it. Read from a
// sample: a row is shared when it sits at the same place in the newer list, or the same place counted from the end (rows added or removed)
export function tableBytes(t, newer) {
  const n = len(t);
  if (!n) return 0;
  const rows = builtRows(t), next = newer && builtRows(newer), first = rows?.[0];
  const fields = first ? Object.keys(first).length + Object.keys(first.values || {}).length : (t.keys?.length || 0) + (t.nested?.keys.length || 0);
  let shared = 0;
  if (rows && next) {
    const k = Math.min(SAMPLES, n), off = next.length - n;
    for (let s = 0; s < k; s++) { const i = Math.floor(((s + 0.5) * n) / k); if (rows[i] && typeof rows[i] === "object" && (rows[i] === next[i] || rows[i] === next[i + off])) shared++; }
    shared /= k;
  }
  return n * (8 + (1 - shared) * (24 + 8 * fields));
}

const unitsKey = (els) => JSON.stringify((els || []).map((e) => [e.symbol, e.unit ?? ""]).sort((a, b) => (a[0] < b[0] ? -1 : 1)));
// `step` with the table of `from`, and definitions that describe it (#4744)
const withTableOf = (step, from) => ({ ...step, assays: from?.assays ?? [], ...(unitsKey(step.assayElements) === unitsKey(from?.assayElements) ? {} : { assayElements: from?.assayElements ?? [] }) });

// steps: the undo steps, oldest first ({ customLayers, assays, ... }); held: the snapshots that must stay whole (the project now, the redo
// steps). -> { steps (the same array when nothing changed), layers (names of the custom layers dropped), assayRows (rows of each assay
// table dropped) }
export function capUndoTables(steps, held, { keep = KEEP_REMOVED, keepAssays = KEEP_ASSAY_TABLES, big = BIG_ROWS, bytes = TABLE_BYTES } = {}) {
  const liveRows = new Set(), liveAssays = new Set();
  for (const s of held || []) {
    for (const l of s?.customLayers || []) if (l?.rows) liveRows.add(l.rows);
    if (s?.assays) liveAssays.add(s.assays);
  }
  const keptRows = new Set(), dropRows = new Set(), keptAssays = new Set(), dropAssays = new Set();
  for (let i = (steps || []).length - 1; i >= 0; i--) {
    for (const l of steps[i]?.customLayers || []) {
      const r = l?.rows;
      if (!r || liveRows.has(r) || keptRows.has(r) || dropRows.has(r) || len(r) < big) continue;
      (keptRows.size < keep ? keptRows : dropRows).add(r);
    }
    const a = steps[i]?.assays;
    if (a && !liveAssays.has(a) && !keptAssays.has(a) && !dropAssays.has(a) && len(a) >= big) (keptAssays.size < keepAssays ? keptAssays : dropAssays).add(a);
  }
  // #5641 — the same tables by their bytes, newest first
  const seen = new Set([...liveRows, ...liveAssays]), newer = new Map(), ASSAYS = Symbol("assays"); // newer: the next newer table held, by kind
  for (const l of held?.[0]?.customLayers || []) newer.set(l.id, l.rows);
  newer.set(ASSAYS, held?.[0]?.assays);
  let total = 0, byBytes = false;
  const weigh = (t, kind, latest, drop) => {
    if (!t || t.__inverse || seen.has(t) || drop.has(t)) return;
    seen.add(t);
    const b = tableBytes(t, newer.get(kind));
    if (!latest && b >= SMALL_BYTES && total + b > bytes) { drop.add(t); byBytes = true; return; }
    total += b; newer.set(kind, t);
  };
  for (let i = (steps || []).length - 1; i >= 0; i--) {
    const latest = i >= steps.length - LATEST_STEPS;
    weigh(steps[i]?.assays, ASSAYS, latest, dropAssays);
    for (const l of steps[i]?.customLayers || []) weigh(l?.rows, l?.id, latest, dropRows);
  }
  if (!dropRows.size && !dropAssays.size) return { steps, layers: [], assayRows: [] };
  const layers = [];
  for (const s of steps) for (const l of s?.customLayers || []) if (dropRows.has(l?.rows) && !layers.includes(l.name || l.id)) layers.push(l.name || l.id);
  const assayRows = [...dropAssays].map(len);
  // newest first, so a dropped table takes the table of the nearest newer step (itself kept, live or small)
  const out = steps.slice();
  let later = null;
  for (let i = out.length - 1; i >= 0; i--) {
    let s = out[i];
    if (s?.customLayers?.some((l) => dropRows.has(l?.rows))) s = { ...s, customLayers: s.customLayers.filter((l) => !dropRows.has(l?.rows)) };
    const dropped = !!s && dropAssays.has(s.assays);
    if (dropped) s = withTableOf(s, later ?? held?.[0]);
    out[i] = s;
    if (s && !dropped && s.assays && !s.assays.__inverse) later = s; // #3110 — never a calculated element's undo token
  }
  const kept = new Set(out.flatMap((s) => (s?.customLayers || []).map((l) => l?.rows).filter((r) => r && !liveRows.has(r) && len(r) >= big))).size;
  return { steps: out, layers, assayRows, ...(byBytes ? { keep: Math.max(kept, 1) } : {}) };
}

// the notice when big tables leave the older undo steps (said once: a dropped table is gone from every step, so it is not dropped again)
export function tableCapNotice({ layers = [], assayRows = [], keep: left } = {}, keep = left ?? KEEP_REMOVED) {
  const parts = [];
  if (layers.length === 1) parts.push(tr("The custom layer \"{name}\" is too large to keep in the older undo steps: undo can bring back the last {n} removed large layers.", { name: layers[0], n: keep }));
  else if (layers.length > 1) parts.push(tr("The custom layers {names} are too large to keep in the older undo steps: undo can bring back the last {n} removed large layers.", { names: layers.map((x) => `"${x}"`).join(", "), n: keep }));
  if (assayRows.length) parts.push(tr("An earlier assay table ({rows} rows) is too large to keep in the older undo steps: undoing that far leaves the assays as they were later.", { rows: assayRows.map((n) => n.toLocaleString()).join(" + ") }));
  return parts.join(" ");
}
