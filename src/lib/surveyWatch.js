// TASKS.csv #5232 phase 5 — the renderer side of the survey folder watch (the watcher itself is electron/folderWatch.js, started from the main process; read-only).
// Loaded only when the As-drilled tab's watch control is used. A file the watcher hands on goes into the 3D view's own drop path as if the person had dropped it: the same
// column detection and mapping as the survey import, a hole of the file replacing its earlier stations, and the import dialog only when the file is not certain.
// The folder is remembered per project name on this computer (a folder path means nothing on another machine, so it is not saved in the project file).
const api = () => (typeof window !== "undefined" ? window.desktop : null);
const KEY = "geostrix.surveyWatch";
let state = { running: false, name: "", file: "", problem: null, at: 0, n: 0 };
const subs = new Set();
let off = [];
const set = (patch) => { state = { ...state, ...patch }; subs.forEach((f) => f(state)); };

export const available = () => !!api()?.watchChoose;
export const getState = () => state;
export const subscribe = (f) => { subs.add(f); return () => subs.delete(f); };

export function remembered(project) { try { return JSON.parse(localStorage.getItem(KEY) || "{}")[project || ""] || ""; } catch (_) { return ""; } }
export function remember(project, dir) {
  try { const all = JSON.parse(localStorage.getItem(KEY) || "{}"); if (dir) all[project || ""] = dir; else delete all[project || ""]; localStorage.setItem(KEY, JSON.stringify(all)); } catch (_) { /* no storage: not remembered */ }
}

// the watched file as a drop on the 3D view; false when the view is not there
export function dropOnView(name, data, mtimeMs) {
  const body = document.querySelector(".ge-body canvas")?.closest(".ge-body"); // the 3D view's own (App wraps every module in another .ge-body)
  if (!body) return false;
  const file = new File([data], name, { type: "text/csv", lastModified: mtimeMs || Date.now() });
  const dt = new DataTransfer(); dt.items.add(file);
  (window.gsWatched ||= new Set()).add(name);
  body.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
  return true;
}

function attach() {
  if (off.length) return;
  off = [
    api().onWatchFile((f) => { const ok = dropOnView(f.name, f.data, f.mtimeMs); set({ file: f.name, at: Date.now(), n: state.n + 1, problem: ok ? null : "view" }); }),
    api().onWatchState((s) => set({ running: s.running, name: s.name || state.name, problem: s.problem || null, ...(s.problem && s.file ? { file: s.file } : {}) })),
  ];
}
function detach() { off.forEach((f) => f()); off = []; }

async function started(r, project) {
  if (!r?.ok) { if (r?.error) set({ problem: "refused", error: r.error }); return false; }
  attach(); set({ running: true, name: r.name, problem: null, file: "", n: 0, error: "" }); remember(project, r.dir); return true;
}
export async function choose(project) { return started(await api().watchChoose(), project); }
export async function resume(project) { const dir = remembered(project); return dir ? started(await api().watchResume(dir), project) : false; }
export async function stop() { await api().watchStop(); detach(); set({ running: false, problem: null }); }
export function forget(project) { remember(project, ""); set({ name: "" }); }
