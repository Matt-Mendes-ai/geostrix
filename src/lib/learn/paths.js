// TASKS.csv #5215 (usability phase 4) — guided learning: the frame. A learning path is PLAIN DATA, one file per workflow in this folder (so branches never touch the same
// file), listed in LEARN_PATHS below. Loaded only with the Tasks / Find host (a lazy chunk); nothing here is eager. The bar that draws a step is components/LearnBar.jsx.
//
//   path = { id,                      // "first"; the Guide me request carries it ("learn:first")
//            title,                   // English key of the path's name (translated where drawn)
//            task: [task ids],        // the Tasks goals (startChecklistTasks.js TASKS) whose chip offers "Guide me" for this path
//            sample: { id },          // the bundled sample it is taught on (a SAMPLE_RANK id); its credit line, word for word, is in lazy.js (never a BC sample: the manual rule)
//            steps: [step] }
//   step = { id,
//            label,                   // English key, 1 to 3 words; reuse a tool's own label so no new words are paid
//            done: (store) => bool | null,   // read from the project each time; null: no check is possible, the step counts as done once passed (Next / Open)
//            act: [route steps] | { tool: [tab, "Ribbon button", "control in its pane"?] } | null,   // what Open does: runSteps' routes (startChecklistTasks.js) or the tool's own ribbon button (Find's route); null: Help only
//            help,                    // the Help page id (src/help/pages): its summary is the purpose; when / needs / result are folded on it (one page per step, five parts)
//            tutorial }               // the manual tutorial id (scripts/manual/tutorials.js)
// Words: the app carries only the step's label and the frame's few words; every sentence (what it does, when to use it, what it needs, what you should see) is the Help page and the manual.
import first from "./first.js";
import geochem from "./geochem.js";
import model from "./model.js";
import map from "./map.js";
import grade from "./grade.js";
import geophys from "./geophys.js";
import { requestModuleAction } from "../menuRequests.js";

export const LEARN_PATHS = [first, geochem, model, map, grade, geophys];
export { READ } from "./read.js";
export const GUIDE_ME = "Guide me"; // the key (translated where drawn): one place, so the button is the same word everywhere
export const learnPath = (id) => LEARN_PATHS.find((p) => p.id === id) || null;
export const pathForTask = (taskId) => LEARN_PATHS.find((p) => p.task.includes(taskId)) || null;

// -> { steps: [{ ...step, state: "done" | "next" | "waiting" }], at: index of the step to show (the first not done; the last when all are), allDone }
export function learnStatus(path, store = {}, seen = new Set()) {
  const done = path.steps.map((s) => (s.done ? !!s.done(store) : false) || seen.has(s.id));
  const at = done.indexOf(false);
  return { steps: path.steps.map((s, i) => ({ ...s, state: done[i] ? "done" : i === at ? "next" : "waiting" })), at: at < 0 ? path.steps.length - 1 : at, allDone: at < 0 };
}

// an empty project: nothing a lesson could be shown on (no holes, no assays, no surface samples). The path then asks before it opens its sample.
export const needsSample = (s = {}, path = null) => (path?.needs ? !!path.needs(s) : !(Number(s.collars?.length) || Number(s.assayElements?.length) || Number(s.surfaceSamples?.length))); // a path may say what it needs instead (path.needs: the model lesson needs rock logs)

// TASKS.csv #5217 — a guide belongs to its project, with one exception: the new tab its own "Try it with the example" opens (a project with work is never
// loaded over, store requestSampleProject). That tab arrives empty; any other switch ends the guide.
export const guideSurvives = (asked, store, path) => !!asked && !!path && needsSample(store, path);

// Guide me: the path rides on a module action (consumed by LearnHost the moment it mounts); the Tasks host (loaded by the "tasks" menu action, App.jsx unchanged) sees the
// flag, stays closed and mounts LearnHost. Nothing eager: App.jsx knows nothing of learning paths.
let wanted = false;
export const learnWanted = () => wanted; // peeked at mount (never consumed there: a double render must see the same answer), cleared once the host has acted
export const learnDone = () => { wanted = false; };
export function startLearn(id) {
  wanted = true;
  requestModuleAction("learn-start", { id });
  try { window.dispatchEvent(new CustomEvent("geostrix-menu-gesture", { detail: "tasks" })); } catch { /* no window */ }
}
