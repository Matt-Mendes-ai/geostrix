// TASKS.csv #2471 (review #2325, WA uranium) — a legend bound to a viewport kept "U (ppm)" and U's classes after its viewport
// was refreshed onto Th, with no word on the sheet. A refreshed viewport carries capturedAt (store.jsx); a legend loaded from it
// remembers which capture (loadedCapturedAt) and the rows it got (loadedItems). After a refresh, a legend whose rows are still
// the loaded ones reloads by itself; one edited by hand is flagged instead, so the edit is never thrown away.

const itemKey = (it) => JSON.stringify(it ?? null); // a row is [label, colour, options?] (legendGroupsToItems)
export const sameLegendItems = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length && a.every((it, i) => itemKey(it) === itemKey(b[i]));

// "current": in step with its viewport; "reload": the viewport was re-captured and the rows were not edited, so it can reload;
// "stale": the viewport was re-captured and the rows differ from what was loaded (edited by hand, or loaded before #2471);
// null: not bound to a captured viewport (nothing to compare)
export function legendSyncState(legend, vp) {
  if (!legend || legend.type !== "legend" || !legend.boundViewportId || !vp || vp.type !== "viewport" || vp.refreshing) return null;
  if (!vp.capturedAt) return null; // captured before #2471: nothing to compare with
  if (legend.loadedCapturedAt === vp.capturedAt) return "current";
  if (!legend.loadedCapturedAt) return legend.items?.length ? "stale" : null; // never loaded from a capture
  return sameLegendItems(legend.items, legend.loadedItems) ? "reload" : "stale";
}

// every bound legend out of step with its viewport, across pages: [{ legend, vp, page }]
export function staleBoundLegends(pages) {
  const out = [];
  for (const p of pages || []) {
    const els = p?.elements || [];
    const byId = new Map(els.map((e) => [e.id, e]));
    for (const e of els) {
      const vp = e.type === "legend" ? byId.get(e.boundViewportId) : null;
      if (legendSyncState(e, vp) === "stale") out.push({ legend: e, vp, page: p });
    }
  }
  return out;
}

// TASKS.csv #5778 — was this legend made with the colours or the range of the frame's holes alone, the fault up to v0.2.43? before / now: the groups that way gives today,
// and the view's own, for the layers whose colours come from the data (custom layers, numeric logs, Mineralization by a number). A row counts when it is as the fault gave it
// and the view gives something else. A legend that differs from both was edited, or its data has changed since: its picture is as old as it is, so nothing is said of it.
const plainLabel = (s) => String(s).replace(/ \([\d,]+\)$/, ""); // "method: CALC (9)": the count is not compared
const rowsOf = (g) => new Map((g?.items || []).map(([k, c]) => [plainLabel(k), String(c).toLowerCase()]));
export function legendMiscoloured(items, before, now) {
  const heads = new Map(), ramps = new Map(), first = []; let rows = first;
  for (const [label, colour, opt] of items || []) {
    if (opt?.heading) heads.set(String(label), (rows = []));
    else if (opt?.ramp) { ramps.set(String(label), opt.ramp); rows = []; }
    else if (colour) rows.push([plainLabel(label), String(colour).toLowerCase()]);
  }
  const same = (a, b) => !!a && !!b && a.minLabel === b.minLabel && a.maxLabel === b.maxLabel;
  return (before || []).some((was) => {
    const is = (now || []).find((g) => g.key === was.key);
    if (!is) return false;
    if (was.ramp) return same(ramps.get(was.label), was.ramp) && !same(was.ramp, is.ramp);
    const a = rowsOf(was), b = rowsOf(is);
    return (heads.get(was.label) || (heads.size ? [] : first)).some(([k, c]) => a.get(k) === c && b.get(k) !== c); // a legend of one group has no heading
  });
}
