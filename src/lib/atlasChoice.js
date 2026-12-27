// TASKS.csv #5779 (group 18) — what the atlas window holds, on one screen: holes or sections, which are ticked, and the strip log's tracks. Pure: no DOM, no React, no text.
// Matt's yes of 2026-12-26: everything is ticked when it opens, and the button says how many pages it makes.
export const TRACK_LIMITS = { assay: 5, custom: 2 }; // the page's own limits: five assays (#3024), two custom layers (#2477)

// shown: the elements the 3D View shows; the first of them the project has is the first track (else the project's first), as the strip-log window opens (#3710)
export function openAtlas({ holeIds = [], sectionIds = [], symbols = [], shown = [] } = {}) {
  const first = shown.find((s) => symbols.includes(s)) || symbols[0];
  return { mode: "hole", ticked: { hole: new Set(holeIds), section: new Set(sectionIds) }, tracks: { assay: first ? [first] : [], custom: [] } };
}
// Holes and Sections each keep their own ticks: going to the other and back loses nothing
export const withMode = (st, mode) => (mode === st.mode ? st : { ...st, mode });
const withTicks = (st, set) => ({ ...st, ticked: { ...st.ticked, [st.mode]: set } });
export function toggleTick(st, id) {
  const next = new Set(st.ticked[st.mode]);
  if (!next.delete(id)) next.add(id);
  return withTicks(st, next);
}
// listed: the ids the filter leaves in the list. Pages are made for those that are listed and ticked (as before): the filter 'Drill_Code=DD' makes the DD holes' pages
export const tickedOf = (st, listed) => listed.filter((id) => st.ticked[st.mode].has(id));
// how many are ticked but hidden by the filter: they get no page, and the window says so
export const hiddenTicks = (st, listed) => st.ticked[st.mode].size - tickedOf(st, listed).length;
export const allTicked = (st, listed) => listed.length > 0 && listed.every((id) => st.ticked[st.mode].has(id));
// the one button: None when all of the list is ticked, All otherwise. What the filter hides keeps its ticks
export function toggleAll(st, listed) {
  const off = allTicked(st, listed), next = new Set(st.ticked[st.mode]);
  for (const id of listed) if (off) next.delete(id); else next.add(id);
  return withTicks(st, next);
}
// kind: 'assay' | 'custom'. A track is there once, and never past the limit
export const canAddTrack = (st, kind) => st.tracks[kind].length < TRACK_LIMITS[kind];
export const addTrack = (st, kind, id) => (!id || !canAddTrack(st, kind) || st.tracks[kind].includes(id) ? st : { ...st, tracks: { ...st.tracks, [kind]: [...st.tracks[kind], id] } });
export const removeTrack = (st, kind, id) => (st.tracks[kind].includes(id) ? { ...st, tracks: { ...st.tracks, [kind]: st.tracks[kind].filter((t) => t !== id) } } : st);

// What the window says above its button, every warning of the three steps it had. -> [{ key, n? }], in the order they are read
//  untraced         n collars with no depth have no page (#2136)          templateLog  the template's own strip log is left off (#2136)
//  sectionNameOnly  a section page takes the name, no drawing (#3862)      noToken      section pages with no {name} differ only by name
//  noLogs           n of the pages would have no strip log (#3710)         time         n minutes, for a run of half a minute or more (#2607)
export function atlasNotes(st, { ids = [], untraced = 0, includeStripLog = true, templateHasLog = false, hasTokens = false, holesWithLogs = null, msPerPage = null } = {}) {
  const out = [], hole = st.mode === "hole";
  if (hole && untraced > 0) out.push({ key: "untraced", n: untraced });
  if (hole && includeStripLog && templateHasLog) out.push({ key: "templateLog" });
  if (!hole) out.push({ key: "sectionNameOnly" });
  if (!hole && !hasTokens) out.push({ key: "noToken" });
  if (hole && includeStripLog && holesWithLogs && !st.tracks.assay.length && !st.tracks.custom.length) {
    const n = ids.reduce((s, id) => s + (holesWithLogs.has(id) ? 0 : 1), 0);
    if (n) out.push({ key: "noLogs", n });
  }
  const ms = msPerPage > 0 ? msPerPage * ids.length : 0;
  if (ms >= 30000) out.push({ key: "time", n: Math.max(1, Math.round(ms / 60000)) });
  return out;
}
