// What a recovery copy becomes when it is restored. In the on-demand chunk (lib/saveLazy.js), which has read the copy before any of this runs,
// so it is not startup JavaScript (#476).

import { PROJECT_VERSION } from "./projectFields.js";
import { UNTITLED } from "./projectTitle.js";
import { numberTabs } from "./tabLabel.js"; // TASKS.csv #5935

// TASKS.csv #4752 — two tabs on one file save over each other: a recovered tab takes its file only if no tab has it. Without it the work is
// saved nowhere, so the tab is marked unsaved and its first Save asks where.
function claimFiles(tabs, open) {
  const key = (p) => p.replace(/\//g, "\\").toLowerCase(); // as the store's tabOfFile: Windows paths
  const taken = new Set(open.filter((t) => t.filePath).map((t) => key(t.filePath)));
  return tabs.map((tab) => {
    if (!tab.filePath) return tab;
    const file = key(tab.filePath);
    if (!taken.has(file)) { taken.add(file); return tab; }
    const { filePath: _f, recovered: _r, ...rest } = tab;
    return { ...rest, dirty: true };
  });
}

// TASKS.csv #6057 — a tab that came back with parts left out (reduced), here or at an earlier recovery (reducedFrom), is not what its file holds: it is unsaved, holds no file, so its first Save
// asks where, and remembers which file that was. The other tabs keep theirs
const detached = (tab, reduced, from) => {
  if (!reduced) return from ? { ...tab, reducedFrom: from, ...(tab.filePath ? {} : { dirty: true }) } : tab; // saved to a file of its own since: it keeps that one
  const { filePath, recovered: _r, ...rest } = tab;
  return { ...rest, dirty: true, reducedFrom: filePath || from || true };
};
// The recovered project (and its background tabs) as workspace tabs, marked unsaved. newer: the copy was written by a newer GeoStrix, so
// every tab of it asks before saving (#686, and by either route, background tabs too: #4746). Otherwise each tab whose work came from a
// newer file does, by its own newerFormat (#4804). open: the tabs already there (#4752)
export function recoveredTabs(data, newer, newerTabs, open) {
  // TASKS.csv #5546 — version stays on each payload: without it a later open drops the fields this version does not know
  const { activeDirty, backgroundTabs, autosavedAt: _t, activeFilePath, activeReduced, activeReducedFrom, newerFormat, tabNo, ...payload } = data; // activeFilePath: #3638
  const versioned = (p) => (data.version != null && p.version == null ? { version: data.version, ...p } : p);
  const stamp = Date.now(), others = (backgroundTabs || []).filter((t) => t && t.payload);
  const tabs = numberTabs(claimFiles([
    detached({ id: `tab_${stamp}_rec`, no: tabNo, name: `Recovered: ${data.project?.name || UNTITLED}`, payload, dirty: activeDirty !== false, ...(activeFilePath ? { filePath: activeFilePath, recovered: true } : {}) }, activeReduced, activeReducedFrom), // filePath / recovered: #3638; a copy that says saved stays saved (#4684)
    ...others.map((t, i) => detached({ id: `tab_${stamp}_r${i}`, no: t.no, name: t.name || "Recovered project", payload: versioned(t.payload), dirty: true, ...(t.filePath ? { filePath: t.filePath, recovered: true } : {}) }, t.reduced, t.reducedFrom)),
  ], open), open);
  [newerFormat, ...others.map((t) => t.newerFormat)].forEach((v, i) => {
    const from = newer || (v > PROJECT_VERSION ? v : 0); // once GeoStrix reads that format, nothing is left to ask about
    if (from) newerTabs.set(tabs[i].id, from);
  });
  return tabs;
}

// The banner's Restore. `store`: what it needs of the store, as it is now. -> { intoNewTab }
export function restoreRecovered(data, newer, store) {
  const { hasWork, activeId, open, newerTabs, load, replaced, setTabs, setDirty, clearUndo } = store;
  // TASKS.csv #465 — never replace a project the user has opened or started since launch: the recovered
  // work comes back as new tab(s) beside it (marked unsaved) instead.
  if (hasWork) {
    const tabs = recoveredTabs(data, newer, newerTabs, open);
    setTabs((prev) => [...prev, ...tabs]);
    return { intoNewTab: true };
  }
  load(data);
  replaced(activeId); // #4640
  // TASKS.csv #340 — unsaved background tabs come back as tabs, still marked unsaved. (The open tab is marked here too: #686)
  const [first, ...bg] = recoveredTabs(data, newer, newerTabs, open.filter((t) => t.id !== activeId));
  const from = newerTabs.get(first.id);
  if (from) newerTabs.set(activeId, from); else newerTabs.delete(activeId);
  if (bg.length) setTabs((prev) => [...prev, ...bg]);
  setTabs((prev) => prev.map((t) => (t.id === activeId ? { ...t, no: first.no } : t))); // #5935
  setDirty(first.dirty);
  // TASKS.csv #3638 — the open tab takes the file the recovered work was on, so Save knows where it goes (and asks before writing over it)
  if (first.filePath) setTabs((prev) => prev.map((t) => (t.id === activeId ? { ...t, filePath: first.filePath, recovered: true } : t)));
  if (first.reducedFrom) setTabs((prev) => prev.map((t) => (t.id === activeId ? { ...t, filePath: first.filePath || null, reducedFrom: first.reducedFrom } : t))); // #6057
  clearUndo();
  return { intoNewTab: false };
}
