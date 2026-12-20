// TASKS.csv #5215 B1 — path 1, "first drilling project": First steps' six screens as six steps, each with a real action and a way to know it is done (read from the project).
// The labels ARE the screens' titles (help/guide.js), so no new words; the tutorials are the manual's (open-a-sample, import-your-files, view-and-logs, sections-and-layout, send-it-on).
import { FIRST_STEPS } from "../../help/guide.js";
import { MACPASS_CREDIT } from "../sampleCredits.js";

const n = (a) => Number(a?.length) || 0;
const L = FIRST_STEPS.map((s) => s.title); // Add data, Check it, Look in 3D, Sections and logs, Lay out a page, Export
export default {
  id: "first",
  title: "First drilling project",
  task: ["import", "view", "sections"],
  sample: { id: "yk_macpass", credit: MACPASS_CREDIT },
  steps: [
    { id: "add", label: L[0], done: (s) => n(s.collars) > 0, act: [["module", "open-start-dialog"]], help: "first-project", tutorial: "open-a-sample" },
    { id: "check", label: L[1], done: null, act: { tool: ["viewer", "Data QC"] }, help: "data-qc", tutorial: "import-your-files" },
    { id: "look", label: L[2], done: null, act: [["menu", "module-viewer"]], help: "view-basics", tutorial: "view-and-logs" },
    { id: "section", label: L[3], done: (s) => n(s.sections) > 0, act: [["menu", "section-guide"]], help: "section-window", tutorial: "sections-and-layout" },
    { id: "layout", label: L[4], done: null, act: [["menu", "module-layout"]], help: "layout", tutorial: "sections-and-layout" },
    { id: "export", label: L[5], done: null, act: null, help: "export-formats", tutorial: "send-it-on" },
  ],
};
