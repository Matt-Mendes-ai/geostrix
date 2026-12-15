// TASKS.csv #5134 (GS-471) and #5135 (GS-472) — the composites and fitted grade model the Probable grade panel keeps for the session. Pure.
// The cache holds the WORK (composites, fit); whether to go on with a weak fit is a decision, asked every time it has not been made for
// this model: preparing for a comparison without asking, then for a prediction, still asks. The key is everything the work depends on: the
// source and its model settings, the unit, the composite length and the desurvey method, so changing any of them without replacing the
// input arrays does not reuse a stale model.

// source: estimateSources / freshSource's object -> a string of everything that shapes the composites and the fit
export function prepareKey(source, unit, step, method = null) {
  const s = source || {};
  return JSON.stringify([s.id, s.element, unit || "", step, method || "", s.compositeLengthM, s.composited, s.minCoverage, s.capValue, s.searchRadiusM, s.vgModel, s.searchTrend || null]);
}

// cache: a { current } holder; refs: the arrays the work was read from [assays, collars, survey]; build(): the work -> { model, ... } | null
// (it said why); confirmWeak(model) -> true to go on. -> the work, or null
export async function prepareWithCache(cache, { key, refs, build, ask = true, confirmWeak }) {
  let hit = cache.current;
  if (!(hit && hit.key === key && hit.refs.length === refs.length && hit.refs.every((r, i) => r === refs[i]))) {
    const value = await build();
    if (!value) return null;
    hit = cache.current = { key, refs, value, acknowledged: false };
  }
  if (ask && hit.value.model?.fit?.weak && !hit.acknowledged) {
    if (!(await confirmWeak(hit.value.model))) return null;
    hit.acknowledged = true;
  }
  return hit.value;
}
