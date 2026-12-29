// TASKS.csv #5487 — a writer taken from the store is the writer of the project that was shown when it was taken. A component
// that kept one across a project tab switch (an await, a timer, a [] callback) writes into whichever project is shown now. Every function of the
// store's value is such a writer unless it is named in APP_LEVEL, so a new one is covered without being listed. A stale one is recorded (console and
// globalThis.__staleWriters) and handed to the store, which puts the write where it belongs (lib/lateWrites.js).
//
// Identity: the same functions on every render while one project is shown, new ones when another is. No closure is made in the store itself,
// so an old writer keeps no render's data alive (#2769).

// act on the app, on every project, on the tab asked for, or on whatever is shown because the person just asked for it
export const APP_LEVEL = new Set([
  "requestSampleProject", "clearSampleRequest", "setDbConnections", "connectDb", "disconnectDb", "goToModule",
  "newProject", "saveProject", "saveCopy", "openProject", "switchToTab", "newWorkspaceTab", "closeWorkspaceTab", "saveAllForClose", "whenProjectLoaded",
  "checkAutosave", "restoreAutosave", "discardAutosave", "answerSaveChoice", "getProjectPayload",
  "isSameProject", "addVoxelModelToTab", "tabIdOfProjectKey", "dismissJobNote", "viewSynced", "runningJobs", "dropJobs",
  "undo", "redo", "peekUndo", "peekRedo", "undoCheckpoint",
  "setSectionDraft", // #5339: finds the project that has the section
  "setLastCamState", // session only: the camera on screen, kept when the view is taken down
  "requestViewportRender", "resolveViewportRender", "requestViewportBatch", "cancelViewportBatch", "setViewportBatchDone",
  "setPrintSrcs", "setLayoutSelectRequest", "requestStripLogRedraw", "clearStripLogRequest", "requestLayoutPrint",
]);

const seen = new Map(); // "name\nwhere" -> entry
export function reportStaleWriter(name) {
  const where = String(new Error().stack || "").split("\n").slice(3, 9).map((l) => l.trim()).join("\n");
  const id = `${name}\n${where}`, was = seen.get(id);
  if (was) { was.count++; return; }
  const entry = { name, where, count: 1 };
  seen.set(id, entry);
  (globalThis.__staleWriters ||= []).push(entry);
  console.warn(`[stale writer] ${name}: taken while another project was shown\n${where}`);
}

// keyRef.current: the shown project's key. -> bind(value, visit): replaces the writers on the store's value, in place (getters are left alone).
// stale(name, visit, fn, args) does what a stale writer's call is to do
export function createWriterBinding(keyRef, stale = (name, visit, fn, args) => fn(...args), report = reportStaleWriter) {
  const raw = {}; // the latest render's functions
  let key = null, bound = {};
  const make = (name, visit) => (...args) => {
    if (keyRef.current === visit.key) return raw[name](...args);
    report(name);
    return stale(name, visit, raw[name], args);
  };
  return (value, visit = { key: keyRef.current }) => {
    if (keyRef.current !== key) { key = keyRef.current; bound = {}; }
    for (const name in value) {
      if (APP_LEVEL.has(name)) continue;
      const d = Object.getOwnPropertyDescriptor(value, name);
      if (typeof d.value !== "function") continue; // data, or a getter (not read here: some do work)
      raw[name] = d.value;
      value[name] = bound[name] || (bound[name] = make(name, visit));
    }
    return value;
  };
}
