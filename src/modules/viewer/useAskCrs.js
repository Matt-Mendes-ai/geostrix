// TASKS.csv #6051 — the project's CRS question for a pane's import button. const asking = useAskCrs(project); when files are picked, const ask = asking(); then, before anything is
// stored: if (await ask(file name, points) === undefined) return; (another project is shown). The EPSG code chosen, or null: nothing to ask, or put off (once for the files of a pick).
import { useRef } from "react";
import { useStore } from "../../lib/store.jsx";
import { askCrsOfPoints } from "./importPipelineCrs.js";
import { takeFileCrs } from "../../lib/geophysFileCrs.js"; // #6060

export function useAskCrs(project) {
  const { startBatch } = useStore() || {}, now = useRef(project); now.current = project;
  return () => { const gone = startBatch?.() || null, pick = {}; return (file, points, more = {}) => askCrsOfPoints(() => now.current, { gone, pick, file, points, ...more }); };
}
// TASKS.csv #6060 — the CRS a file names, given to a project that has none: const took = await giveCrs({ src, points, fileName }); its code, null, or undefined (another project is shown)
export function useFileCrs() {
  const store = useStore() || {}, now = useRef(store); now.current = store;
  return async (file) => { const s = now.current, took = await takeFileCrs({ project: s.project, data: () => now.current, gone: s.startBatch?.() || null, ...file }); if (took) s.setEpsg(took); return took; };
}
// the project once `epsg` was chosen for it, for what is said before it renders again
export const withCrs = (project, epsg) => (epsg ? { ...project, epsg, crsSet: true } : project);
