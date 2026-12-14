// What a recovery copy becomes when it is restored. In the on-demand chunk (lib/saveLazy.js), which has read the copy before any of this runs,
// so it is not startup JavaScript (#476).

// The recovered project (and its background tabs) as workspace tabs, marked unsaved. newer: the copy is from a newer GeoStrix, so every
// tab of it asks before saving (#686, and by either route, background tabs too: #4746)
export function recoveredTabs(data, newer, newerTabs) {
  const { version: _v, activeDirty, backgroundTabs, autosavedAt: _t, activeFilePath, ...payload } = data; // activeFilePath: #3638
  const stamp = Date.now();
  const tabs = [
    { id: `tab_${stamp}_rec`, name: `Recovered: ${data.project?.name || "Untitled project"}`, payload, dirty: activeDirty !== false, ...(activeFilePath ? { filePath: activeFilePath, recovered: true } : {}) }, // filePath / recovered: #3638; a copy that says saved stays saved (#4684)
    ...(backgroundTabs || []).filter((t) => t && t.payload).map((t, i) => ({ id: `tab_${stamp}_r${i}`, name: t.name || "Recovered project", payload: t.payload, dirty: true, ...(t.filePath ? { filePath: t.filePath, recovered: true } : {}) })),
  ];
  if (newer) tabs.forEach((t) => newerTabs.add(t.id));
  return tabs;
}

// The banner's Restore. `store`: what it needs of the store, as it is now. -> { intoNewTab }
export function restoreRecovered(data, newer, store) {
  const { hasWork, activeId, newerTabs, load, replaced, setTabs, setDirty, clearUndo } = store;
  // TASKS.csv #465 — never replace a project the user has opened or started since launch: the recovered
  // work comes back as new tab(s) beside it (marked unsaved) instead.
  if (hasWork) {
    const tabs = recoveredTabs(data, newer, newerTabs);
    setTabs((prev) => [...prev, ...tabs]);
    return { intoNewTab: true };
  }
  load(data);
  replaced(activeId); // #4640
  // TASKS.csv #340 — unsaved background tabs come back as tabs, still marked unsaved. (The open tab is marked here too: #686)
  const [, ...bg] = recoveredTabs(data, newer, newerTabs);
  if (newer) newerTabs.add(activeId);
  if (bg.length) setTabs((prev) => [...prev, ...bg]);
  setDirty(data.activeDirty !== false);
  // TASKS.csv #3638 — the open tab takes the file the recovered work was on, so Save knows where it goes (and asks before writing over it)
  if (data.activeFilePath) setTabs((prev) => prev.map((t) => (t.id === activeId ? { ...t, filePath: data.activeFilePath, recovered: true } : t)));
  clearUndo();
  return { intoNewTab: false };
}
