// TASKS.csv #5253 (Main's OK, 2026-12-19) — a new run of a Strat. stack shows its own surfaces and hides (never deletes) the ones an earlier run
// of the same stack left showing. A stack run's surfaces carry params.stack (`stack:` + its sorted unit names, the key of #5202 and #5251) and
// share params.runId (#1101); a surface it hides keeps hiddenByRun = that run's id (saved), so the notice's Undo and Ctrl+Z can bring it back.
// Pure: lists of surface entries in, new lists out.

// The surfaces to hide after run `runId` of stack `key` (its surface names: `names`): an earlier run's, still visible, of the same key. A
// project saved before the key: an earlier run counts as this stack only when its surfaces have exactly these names.
export function stackRerunHide(surfaces, { key, runId, names }) {
  const list = surfaces || [], want = new Set(names || []), groups = new Map();
  for (const s of list) { const r = s?.params?.runId; if (r && r !== runId) groups.set(r, [...(groups.get(r) || []), s]); }
  const ids = [];
  for (const g of groups.values()) {
    const keyed = g.some((s) => s.params.stack);
    const same = keyed ? g.every((s) => s.params.stack === key) : g.length === want.size && new Set(g.map((s) => s.name)).size === want.size && g.every((s) => want.has(s.name));
    if (same) for (const s of g) if (s.visible !== false) ids.push(s.id);
  }
  return ids;
}

export function hideForRun(surfaces, ids, runId) {
  const k = new Set(ids);
  return k.size ? surfaces.map((s) => (k.has(s.id) ? { ...s, visible: false, hiddenByRun: runId } : s)) : surfaces;
}

// The hidden surfaces that runs `runIds` hid, shown again (clear: drop the mark, the notice's Undo; kept for Ctrl+Z so a Redo hides them
// again). -> { list, ids } (the same list when there is nothing to show)
export function showHiddenBy(surfaces, runIds, { clear = false } = {}) {
  const r = new Set(runIds), ids = [];
  const list = surfaces.map((s) => {
    if (!s.hiddenByRun || !r.has(s.hiddenByRun) || s.visible !== false) return s;
    ids.push(s.id);
    const n = { ...s, visible: true };
    if (clear) delete n.hiddenByRun;
    return n;
  });
  return { list: ids.length ? list : surfaces, ids };
}

// Redo of runs `runIds`: what they had hidden (and Ctrl+Z showed) is hidden again
export function hideAgainFor(surfaces, runIds) {
  const r = new Set(runIds), ids = [];
  const list = surfaces.map((s) => {
    if (!s.hiddenByRun || !r.has(s.hiddenByRun) || s.visible === false) return s;
    ids.push(s.id);
    return { ...s, visible: false };
  });
  return { list: ids.length ? list : surfaces, ids };
}

// An Undo / Redo of Strat. stack runs `away` (taken away) / `again` (brought back) touches what they hid only when a surface carries hiddenByRun
// of one of them
export const needsRerun = (surfaces, away, again) => {
  if (!away.length && !again.length) return false;
  const r = new Set([...away, ...again]);
  return (surfaces || []).some((s) => s?.hiddenByRun && r.has(s.hiddenByRun));
};
// surfaceUndo.js's Undo / Redo (cur: the surfaces before it, gone: the ids it took away, back: the grave items it brought back): taking a run away
// shows what it hid, bringing it back hides that again
export function followUndo({ cur, gone, back, setImplicitSurfaces, meshesRef }) {
  const runsOf = (list) => [...new Set(list.map((s) => s?.params?.runId).filter(Boolean))];
  const away = runsOf(cur.filter((s) => gone.has(s.id))), again = runsOf(back.map((g) => g?.entry));
  if (!needsRerun(cur, away, again)) return false;
  const meshShow = (ids, v) => { for (const id of ids) if (meshesRef?.current?.[id]) meshesRef.current[id].visible = v; };
  setImplicitSurfaces((p) => {
    let list = p;
    if (away.length) { const r = showHiddenBy(list, away); meshShow(r.ids, true); list = r.list; }
    if (again.length) { const r = hideAgainFor(list, again); meshShow(r.ids, false); list = r.list; }
    return list;
  });
  return true;
}
