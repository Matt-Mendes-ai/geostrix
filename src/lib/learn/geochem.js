// TASKS.csv #5215 B3 — path 3, "geochemical analysis", taught on the bundled WA lode gold sample (14,664 gold assays, CC BY 4.0). Six steps, each named by a tool's own label
// (no new words): Import assays (the Geochem import), QAQC, Distribution and Cut-offs (two steps of the Grade stats window), Best intercepts, then the holes coloured by the
// element in the 3D View. Done is read from the project (assays held); the rest count once passed. The tutorials are the manual's (import-your-files, check-your-data, find-anomalies).
import { WA_CREDIT } from "./credits.js";

export default {
  id: "geochem",
  title: "Geochemical analysis",
  task: ["geochem"],
  sample: { id: "wa_gold", credit: WA_CREDIT },
  steps: [
    { id: "import", label: "Import assays", done: (s) => (Number(s.assayElements?.length) || 0) > 0, act: [["menu", "import-assays"]], help: "import-assays", tutorial: "import-your-files" },
    { id: "qaqc", label: "QAQC", done: null, act: { tool: ["geochem", "QAQC"] }, help: "qaqc", tutorial: "check-your-data" },
    { id: "distribution", label: "Distribution", done: null, act: { tool: ["geochem", "Grade stats"] }, help: "grade-statistics", tutorial: "find-anomalies" },
    { id: "cutoffs", label: "Cut-offs", done: null, act: { tool: ["geochem", "Grade stats"] }, help: "grade-statistics", tutorial: "find-anomalies" },
    { id: "intercepts", label: "Best intercepts", done: null, act: { tool: ["geochem", "Best intercepts"] }, help: "best-intercepts", tutorial: "find-anomalies" },
    { id: "look", label: "Look in 3D", done: null, act: [["menu", "module-viewer"]], help: "colour-filter-holes", tutorial: "view-and-logs" },
  ],
};
