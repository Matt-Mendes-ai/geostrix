// TASKS.csv #5215 B4 — path 4, "grade estimation exercise", on WA lode gold: composite, read the statistics (the top cut), measure a variogram, then the estimation dialog's own Search, Blocks and Run.
// An EXERCISE, never a resource: the last step carries the fixed end card, and the choices (composite length, top cut, variogram, search radius, block size, method) are on one Help page as
// default / suggested (with the reason) / yours. Labels are tools' own labels; no new tutorial (a tutorial needs screenshots and four manual translations): they point to the manual's grade-shell and anomaly ones.
const n = (a) => Number(a?.length) || 0;
export default {
  id: "grade",
  title: "Grade estimation exercise",
  task: ["grade"],
  sample: { id: "wa_gold" },
  needs: (s) => !n(s.assayElements) && !n(s.assays), // an exercise needs assays
  none: "No assays",
  endCard: "An exercise, not a resource",
  endNote: "Resource estimates need a qualified person and a reporting standard.",
  endHelp: "grade-exercise", // the page with every choice as default / suggested / yours
  steps: [
    { id: "composite", label: "Compositing", done: null, act: { tool: ["geochem", "Compositing"] }, help: "downhole-compositing", tutorial: "find-anomalies" },
    { id: "stats", label: "Grade stats", done: null, act: { tool: ["geochem", "Grade stats"] }, help: "grade-statistics", tutorial: "find-anomalies" },
    { id: "variogram", label: "Variogram", done: null, act: { tool: ["modelling", "Variogram"] }, help: "variogram", tutorial: "build-a-model" },
    { id: "search", label: "Search", done: null, act: { tool: ["modelling", "Estimation"] }, help: "grade-estimation", tutorial: "build-a-model" },
    { id: "blocks", label: "Blocks", done: null, act: { tool: ["modelling", "Estimation"] }, help: "grade-estimation", tutorial: "build-a-model" },
    { id: "run", label: "Run", done: (s) => (s.voxelModels || []).some((m) => String(m?.source || "").startsWith("estimate-")), act: { tool: ["modelling", "Estimation"] }, help: "grade-estimation", tutorial: "build-a-model" },
  ],
};
