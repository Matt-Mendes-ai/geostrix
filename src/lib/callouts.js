// TASKS.csv #6063 (Matt: "we should be able to remove call outs and edits text") — the call-outs taken off a section's Report figure, and the wording
// typed over them and over the title block. Saved in the section's labels:
//   removed:   [{ hole, sym, from, to }]
//   texts:     [{ hole, sym, from, to, was, text }]    was: the result's values when it was written (resultSign)
//   blockText: { [paragraph]: { text, was, lang } }    was: the paragraph's own text then, in that language
// A result is known by its hole, element and interval, not by its start alone: another element's result can start at the same depth, and with new
// assays or another cut-off a result starts a little higher or lower and is still the same one.
const near = (a, b) => Math.abs(a - b) < 1e-6;
const whole = (v) => (Number.isFinite(v) ? +Number(v).toPrecision(6) : null);

export const resultSign = (r) => [r, ...(r.including || [])].map((q) => [q.from, q.to, q.grade].map(whole).join(":")).join("|");
export const resultId = (r) => ({ hole: r.hole_id, sym: r.sym, from: r.from, to: r.to });

// each entry's result among `rows` (one entry a result, one result an entry): the same interval, else the one it shares most
// metres with, at least `share` of the longer of the two (0: any metre). -> Map(result -> entry)
export function matchResults(entries, rows, share = 0) {
  const out = new Map(), left = new Set(entries || []);
  const take = (score) => {
    const pairs = [];
    for (const e of left) for (const r of rows) if (!out.has(r) && r.hole_id === e.hole && r.sym === e.sym) { const s = score(e, r); if (s > 0) pairs.push([s, e, r]); }
    for (const [, e, r] of pairs.sort((a, b) => b[0] - a[0])) if (left.has(e) && !out.has(r)) { out.set(r, e); left.delete(e); }
  };
  take((e, r) => (near(e.from, r.from) && near(e.to, r.to) ? 1 : 0));
  take((e, r) => { const s = Math.max(0, Math.min(e.to, r.to) - Math.max(e.from, r.from)) / Math.max(e.to - e.from, r.to - r.from); return s >= share ? s : 0; });
  return out;
}

// what the figure draws of them. rows: its results, each with its `key` -> { removed: Set(key), texts: Map(key -> { text, changed }) }
export function calloutEdits(edits, rows) {
  const removed = new Set([...matchResults(edits?.removed, rows, 0.5).keys()].map((r) => r.key));
  const texts = new Map([...matchResults(edits?.texts, rows)].map(([r, e]) => [r.key, { text: e.text, changed: e.was !== resultSign(r) }]));
  return { removed, texts };
}

const without = (list, r, rows, share) => { const mine = matchResults(list, rows, share).get(r); return (list || []).filter((e) => e !== mine); };
export const removeCallout = (edits, r, rows) => ({ removed: [...without(edits?.removed, r, rows, 0.5), resultId(r)] });
// the typed text of a result; its own text again (or none given) takes the edit away
export const editCallout = (edits, r, rows, text, own) => {
  const texts = without(edits?.texts, r, rows, 0);
  return { texts: text == null || text === own ? texts : [...texts, { ...resultId(r), was: resultSign(r), text }] };
};

export const editBlock = (edits, id, text, own, lang) => {
  const { [id]: _was, ...rest } = edits?.blockText || {};
  return { blockText: text == null || text === own ? rest : { ...rest, [id]: { text, was: own, lang } } };
};
// a title block paragraph as drawn; `changed`: what it was written over reads otherwise now (told only in the language it was written in)
export const blockText = (edits, id, own, lang) => {
  const e = edits?.blockText?.[id];
  return e ? { text: e.text, edited: true, changed: e.lang === lang && e.was !== own } : { text: own };
};

// the part a saved figure carries: only what is there, so a section with no edits is saved as before
export const savedEdits = (labels) => {
  const out = { ...(labels?.removed?.length ? { removed: labels.removed } : {}), ...(labels?.texts?.length ? { texts: labels.texts } : {}) };
  return Object.keys(out).length ? out : null;
};

// what Ctrl+Z takes back in the section window
export const LABEL_EDITS = ["offsets", "removed", "texts", "blockText"];
export const labelEdits = (labels) => ({ offsets: labels?.offsets || {}, removed: labels?.removed || [], texts: labels?.texts || [], blockText: labels?.blockText || {} });

// typed text has no direction marks: in a line that mixes Arabic with figures, each run of the other script is kept in its own order
const AR = "\\u0600-\\u06ff", RUN = new RegExp(`[${AR}]+(?:[\\s\\u060c]+[${AR}]+)*`, "g"), OTHER = new RegExp(`[^\\s${AR}](?:[^${AR}]*[^\\s${AR}])?`, "g");
export const plainText = (t) => String(t).replace(/[\u2066-\u2069]/g, "");
export function directed(line) {
  const first = line.match(new RegExp(`[A-Za-z\\u00c0-\\u024f${AR}]`))?.[0];
  if (!first || !new RegExp(`[${AR}]`).test(line)) return line;
  if (/[\u0600-\u06ff]/.test(first)) return `\u2067${line.replace(OTHER, (m) => (/[A-Za-z0-9\u00c0-\u024f]/.test(m) ? `\u2066${m}\u2069` : m))}\u2069`;
  return line.replace(RUN, (m) => `\u2067${m}\u2069`);
}
