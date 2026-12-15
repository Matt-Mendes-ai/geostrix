// TASKS.csv #5177 (Codex audit 42, GS-512) — the id of an intercept (a logged interval kept or left out of a model, or put in a saved set): `${layerKey}:${hole}:${from}:${value}`
// (viewer/modelHelpers.js interceptId). The hole id check accepts a colon ("H:2"), and the hole was read as the text up to the next colon, so "l:H:2:10:Au" read as hole "H":
// a rename of H:2 missed its flags and a delete of H removed them. The hole part is escaped now (":" and "\"), so it reads back whole; ids of a colon-free hole (nearly all)
// are the same text as before. Pure, no imports.
export const escapeHoleId = (h) => String(h).replace(/[\\:]/g, "\\$&");
export const interceptKey = (layerKey, hole, from, value) => `${layerKey}:${escapeHoleId(hole)}:${from}:${value}`;

// -> { layerKey, hole (read back), start, end (the hole part's place in the id) } | null
export function parseInterceptKey(id) {
  if (typeof id !== "string") return null;
  let colons = 0, cur = "", layerKey = "", start = -1;
  for (let i = 0; i < id.length; i++) {
    const ch = id[i];
    if (ch === "\\" && i + 1 < id.length) { cur += id[++i]; continue; }
    if (ch === ":") {
      if (colons === 0) { layerKey = cur; cur = ""; start = i + 1; colons = 1; continue; }
      return { layerKey, hole: cur, start, end: i };
    }
    cur += ch;
  }
  return null;
}

const FROM = /^[-+]?\d+(\.\d+)?([eE][-+]?\d+)?:/; // a depth, then the value
// A saved project's ids made before the escape: an id of a hole with a colon is rewritten when the known holes say whose it is (the hole that, with a depth after it, spells
// the id). An id two known holes could own ("l:H:2:10:Au": hole H from 2, or hole H:2 from 10) is left as it was. The same array when nothing moves.
export function migrateInterceptIds(ids, knownHoles) {
  if (!Array.isArray(ids) || !ids.length) return ids;
  const known = new Set((knownHoles || []).map(String));
  const colonHoles = [...known].filter((h) => /[\\:]/.test(h));
  if (!colonHoles.length) return ids;
  let changed = false;
  const out = ids.map((id) => {
    const p = parseInterceptKey(id);
    if (!p) return id;
    const prefix = id.slice(0, p.start);
    const raw = id.slice(p.start); // the text after `layerKey:` as it stands
    const cands = new Set();
    if (known.has(p.hole) && FROM.test(id.slice(p.end + 1))) cands.add(id); // read as written
    for (const h of colonHoles) {
      if (raw.startsWith(h + ":") && FROM.test(raw.slice(h.length + 1))) cands.add(prefix + escapeHoleId(h) + raw.slice(h.length)); // the hole spelled raw (a legacy id)
      else if (id === prefix + escapeHoleId(h) + id.slice(p.end) && p.hole === h) cands.add(id); // already escaped
    }
    if (cands.size !== 1) return id;
    const next = [...cands][0];
    if (next !== id) changed = true;
    return next;
  });
  return changed ? out : ids;
}
export function migrateInterceptSets(sets, knownHoles) {
  if (!Array.isArray(sets) || !sets.length) return sets;
  let changed = false;
  const out = sets.map((s) => { const ids = migrateInterceptIds(s?.ids, knownHoles); if (ids === s?.ids) return s; changed = true; return { ...s, ids }; });
  return changed ? out : sets;
}
