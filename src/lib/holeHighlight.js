// TASKS.csv #4319 — highlighted drill holes (Matt: "in projects with thousands of drill holes it gets hard to find the ones I want").
// The pure part: a pasted list of hole ids read against the project's holes, and the highlight list changed by a toggle.
// The 3D overlay and the dimming are in modules/viewer/holeHighlightScene.js (loaded on first use).

// text: ids separated by commas, semicolons, tabs, spaces or lines (a column pasted from a spreadsheet); knownIds: the project's hole
// ids. Each token matches a hole exactly, case aside. -> { found: the holes' own ids, in the order pasted, once each; missing: the
// tokens that match no hole }
export function parseHoleIds(text, knownIds) {
  const byKey = new Map();
  for (const id of knownIds || []) { const k = String(id).trim().toLowerCase(); if (k && !byKey.has(k)) byKey.set(k, String(id)); }
  const found = [], missing = [], seen = new Set();
  for (const raw of String(text || "").split(/[\s,;]+/)) {
    const tok = raw.replace(/^["']+|["']+$/g, "").trim();
    if (!tok) continue;
    const id = byKey.get(tok.toLowerCase());
    if (id == null) { if (!missing.includes(tok)) missing.push(tok); continue; }
    if (!seen.has(id)) { seen.add(id); found.push(id); }
  }
  return { found, missing };
}

// list: the highlighted ids; ids: those to add (on true), remove (on false) or flip (on undefined, by the first id's state)
export function withHighlight(list, ids, on) {
  const cur = Array.isArray(list) ? list : [];
  const add = (Array.isArray(ids) ? ids : [ids]).map(String).filter(Boolean);
  if (!add.length) return cur;
  const has = new Set(cur);
  const turnOn = on ?? !has.has(add[0]);
  if (turnOn) { const extra = add.filter((id) => !has.has(id) && (has.add(id), true)); return extra.length ? [...cur, ...extra] : cur; }
  const drop = new Set(add);
  const next = cur.filter((id) => !drop.has(id));
  return next.length === cur.length ? cur : next;
}

// a saved list back from a project file: strings, once each
export function savedHighlight(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((x) => x != null && x !== "").map(String))];
}
