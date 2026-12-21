# Learning paths (#5215): how to add one

A learning path is a short guided lesson on a real workflow: a bar over the tab that walks the real tools, one step at a time. A path is **plain data**, one file per workflow in `src/lib/learn/`, listed in `LEARN_PATHS` (`src/lib/learn/paths.js`). Everything is lazy (the Tasks / Find host chunk); `App.jsx` only counts an ask ("learn").

## The format

```js
export default {
  id: "first",                       // the Guide me request carries it: startLearn("first")
  title: "First drilling project",   // English key, a locale key in es / pt / fr / ar
  task: ["import", "view", "sections"],  // Tasks goals (startChecklistTasks.js TASKS) whose chip offers "Guide me"
  sample: { id: "yk_macpass" },      // a SAMPLE_RANK id the lesson is taught on. Never a BC sample. Its credit line, word for word, goes in lazy.js (CREDITS)
  needs: (store) => bool,            // optional: when true the bar asks before opening the sample (default: no holes, assays or surface samples; the model lesson asks when there are no rock logs)
  none: "No logs",                   // optional: the ask's one line (default "No data yet.")
  endCard: "An exercise, not a resource", endNote: "…", endHelp: "grade-exercise", // optional: the card shown on the LAST step (a fixed statement, translated keys) with a Help button to the page that backs it (path 4)
  steps: [
    { id: "add",
      label: "Add data",            // English key, 1 to 3 words: reuse a tool's own label (no new words)
      done: (store) => n(store.collars) > 0,   // read from the project each time; null: counts as done once passed (Next / Open)
      act: [["module", "open-start-dialog"]],  // what Open does: runSteps routes (startChecklistTasks.js), or { tool: ["viewer", "Data QC"] } (the tool's own ribbon button, Find's route), or null (Help only)
      help: "first-project",        // Help page id: summary = purpose; when / needs / result are its three folded fields
      tutorial: "open-a-sample" },  // manual tutorial id (scripts/manual/tutorials.js)
  ],
};
```

`learnStatus(path, store, seen)` gives each step `done` / `next` / `waiting` (the first not done is next); `needsSample(store, path)` is true for a project with no holes, assays or surface samples, and the bar then asks before opening the sample.

## Rules

- **The app carries only step names and the frame's few words.** Sentences (what it does, when to use it, what it needs, what you should see) go in the step's Help page: `summary` is the purpose, `fields` the parameter effects, and the page fields `when`, `needs`, `result` (English, folded behind More, searched, in the manual). A test fails if a path's Help page lacks any.
- **Step labels are English keys** translated through `tr(key)` (no new counted call sites); a new label is a key in all four locale files.
- **Done is read from the project**, never stored. Only path, step and dismissal live in memory; a project switch ends the guide.
- **Open only opens.** A step never changes data, the Basic / All tools mode or a setting; it runs the same route as the ribbon button or menu item.
- **Sample and credit.** One story: Macpass (path 1), then WA lode gold (paths 2 to 4), then Rouyn-Noranda (path 5). Bundled, open or permitted samples only; the credit shows with the sample; no BC sample in any lesson, tutorial or figure.
- **Resource estimation is an exercise.** Its path ends with the fixed card "An exercise, not a resource", and every choice is shown as default, suggested (with the reason) or yours.
- **Figures** come from one geometry in `src/lib` and `figureStyle` tokens, shared by Help, the app and the manual (`MANUAL_FIGURES`, new ones at the end); Atlas by default, Block Diagram where depth or orientation matters.
- **Tests per path:** the labels and ids exist, the Help page and tutorial exist, the Help page has when / needs / result, `learnStatus` on an empty and a filled project, and the bar draws (see `test/learnPaths5215.test.mjs`).

## Startup rule (B2)

`paths.js` and every path file are listed by Find and the Tasks chip, so they load early: **a path file imports nothing heavy** (no guide, no credit text). What a path needs from the project it reads through `READ` (`read.js`), which `lazy.js` fills when the lazy host loads (path 2 reads the Model guide's own status that way, so the lesson and the guide never disagree); credit lines live in `lazy.js` (`CREDITS`). A test fails if a path file imports `guide` or `sampleCredits`. Credit text that only the manual needs goes in a file of its own (`credits.js`): a lazy chunk that imports from a startup module keeps all of that module's exports in startup.
