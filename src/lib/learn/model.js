// TASKS.csv #5215 B2 — path 2, "geological model", taught on WA lode gold: the Model guide's own seven steps (step names = the guide's titles, so no new words), each opening the
// tool that step uses. "Done" is the guide's own reading of the project (guideStatus), so the lesson and the guide never disagree; steps the guide skips for this data count as done.
// Help pages carry when / needs / result; the tutorials are the manual's (build-a-model, set-up-rock-layers, sections-and-layout).
import { READ } from "./read.js";

const rows = (a) => Number(a?.length) || 0;
// the guide's state for one step, read from the project (the guide's saved place rides in store.modelGuide)
const state = (store, id) => READ.guide?.(store, id); // installed by lazy.js with the Tasks / Find host; paths.js lists this file, so it imports nothing heavy
const read = (id) => (store) => { const s = state(store, id); return s === "done" || s === "skipped"; };
export default {
  id: "model",
  title: "Geological model",
  task: ["model"],
  sample: { id: "wa_gold" },
  none: "No logs", // the ask says what is missing: the lesson needs rock logs, not just holes
  needs: (s) => rows(s.layers?.litho) === 0,
  steps: [
    { id: "data", label: "Your data", done: read("data"), act: { tool: ["modelling", "Guide"] }, help: "guided-model", tutorial: "build-a-model" },
    { id: "area", label: "Area and detail", done: read("area"), act: { tool: ["modelling", "Model settings"] }, help: "model-settings", tutorial: "build-a-model" },
    { id: "rocks", label: "Rocks and order", done: read("rocks"), act: { tool: ["modelling", "Strat. stack"] }, help: "stratigraphic-stack", tutorial: "set-up-rock-layers" },
    { id: "build", label: "Compute or draw", done: read("build"), act: { tool: ["modelling", "Implicit surface"] }, help: "implicit-surface", tutorial: "set-up-rock-layers" },
    { id: "faults", label: "Faults and veins", done: read("faults"), act: { tool: ["modelling", "Faults"] }, help: "faults", tutorial: "build-a-model" },
    { id: "grade", label: "Volumes and grade", done: read("grade"), act: { tool: ["modelling", "Grade shell"] }, help: "grade-shell", tutorial: "build-a-model" },
    { id: "check", label: "Check it", done: null, act: [["menu", "section-guide"]], help: "section-window", tutorial: "sections-and-layout" },
  ],
};
