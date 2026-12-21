# Usability phase 6 (#5217): evidence review and plan

Phase 6 was meant to start from the #5211 study. The study is cancelled (no participants could be recruited, Matt, 2026-12-21), so this
note starts from the evidence already in TASKS.csv instead. No feature code yet.

## 1. Evidence

**Read.** TASKS.csv from #3500 on (read-only):
- **User-sourced:** 136 rows marked user-sourced since about #3800. The sources are email, WhatsApp, LinkedIn, the contact form and problem reports.
- **Manual review:** the 286 rows of the 2026-12-11 manual review.
- **Trial rehearsal:** findings #3525-#3627, on the bundled Macpass sample.
- **Complete review #4143:** its findings.
- **Earlier reviews:** the complete and specialist reviews before it, and the functional sweep (#4107).
- **Not used:** findings about wrong numbers. They are correctness work, not usability.

**State of the backlog.** Almost every confusion row is Done.
- Only 34 rows are open, and none of them is a confusion report.
- So phase 6 is not a list of known bugs. The reports were fixed one at a time, but the **kinds** of obstacle keep coming back in new places.
- The plan below goes after each kind in the modules where it has not been checked yet.

**Counting rule.** An obstacle counts when at least two independent sources hit it. Two independent sources means two users, or a user and a review, or two different reviews. Several rows from one review count as one source.

| # | Recurring obstacle | Sources (row ids) | Still open as a kind? |
|---|---|---|---|
| O1 | **The tool exists but can't be found** (it is inside a pane, has another name, or is hidden by Basic tools) | User #4042 (asked for stream-site planning, which exists under Plan survey). Review #4143: #4178, #4221. Manual #4335, #4350, #4370, #4377, #4404, #4441, #4449, #4504. Rehearsal: #3618 | **Yes.** Find indexes 138 ribbon tools but only 1 action inside a pane ("Measure a plane"). Stream sites, a fault from a section line and the drill program can still only be found by knowing the pane. |
| O2 | **An action does nothing, or changes data, and says nothing** | User #3998, #4040, #4097, #4107. Rehearsal: #3600, #3601, #3680. Review #4143: #4149, #4157, #4274, #4277. Review #3728 | **Yes.** Each was fixed where it was found. Nothing checks the rule across the tabs that were never swept (the #4107 sweep stopped at the main actions). |
| O3 | **Messages that don't help** (a wall of names, a pointer to notices that aren't there, a cut message, a dead end) | User #3986, #4024, #5205 (email). Review #3813. Rehearsal: #3530 and Data QC's noise (summary item 6) | **Partly.** Phase 3's `describeError` is in 22 places; 88 plain `errorNotice` calls remain. Of those, 44 are in `src/modules/viewer`, 14 in `GeochemModule.jsx` and 5 in `ViewerModule.jsx`. |
| O4 | **Layout breaks at Larger text, in narrow panes, or under a popover** | User #3984, #3993, #3969, #4016. Review #4143: #4187, #4222, #4251, #4273. Rehearsal: #3900 | **Yes.** Each case was fixed by hand. Nothing measures it across panes, and new panes keep arriving. |
| O5 | **Too much text; users get lost in it** | User #4071, #4070, #3952, #3956, plus the 2026-11-24 user remarks. Manual: 61 rows | **Guarded.** The word ratchet holds the totals, and phases 1-5 cut the busiest views. New panes are the risk: they count against the ratchet only by area. |
| O6 | **Typed or imported values read differently than meant** (decimal comma, the column guessed) | User #3944. Review #4143: #4186, #4223, #4225, #4289, #4148, #4233. Review #3805, #4128 | **Mostly closed.** 6 plain number fields are left in 5 files. The import wizards ask more than they did; no new report since #4289. |
| O7 | **Undo surprises** | Rehearsal: #3616. User #3960. Review #4744, #4748 | **Closed.** The Undo button names what it will undo (`undoTooltip`). A regression check is enough. |
| O8 | **Drawing a section, and what ±25 m means** | Users behind #5211 (email). User #3970, #3971, #3977, #4009, #4315, #4316. Rehearsal: #3680 | **Covered by phase 1.** Check for regressions only. |
| O9 | **The first minutes** (CRS question, the start dialog, the "Your data" section, the First steps figure) | User #3951, #5293, #5294 (WhatsApp), #3956. Rehearsal: #3887, #3622. Manual #4429, #4335 | **Covered by phases 1, 2 and 4.** Check for regressions only. |

## 2. Coverage after phases 1-5

| Piece | Reached | Not reached |
|---|---|---|
| **Tasks / Next** (#5213, #5216) | 8 goals: Import drilling, View holes, Make sections, Build a model, Analyse geochemistry, Estimate grade, Make maps, Export. Next checks for drilling, QC, hidden holes, sections, layout, model, geochem and grade. | **Geophysics** (12 tools), **Targeting** (8), **Geological Mapping** (8): no goal, no Next check |
| **Lessons** (#5215, `docs/learning-paths.md`) | 5 paths: First drilling project, Model, Geochemistry, Grade exercise, Publication map | Geophysics, Targeting, Geological Mapping |
| **Find** (#5214) | All 138 ribbon tools, the 8 goals, the 5 lessons, synonyms in 5 languages | Actions inside panes (one indexed). "Needs" covers holes and assays only, so a geophysics tool with no survey is not explained. |
| **Dialog anatomy** (#5214, `docs/convert-dialogs-and-errors.md`) | Every modal but 7 uses `StepDialog` / `StepPane` | 51 of 58 step dialogs have no purpose line or Advanced slot yet (converted when touched, as the doc says) |
| **Errors** | 22 `describeError` sites | 88 `errorNotice` sites (O3) |

The pattern is that **phases 1-5 covered the drilling journey and left out Geophysics, Targeting and Geological Mapping.**

## 3. Plan

**Ranking.** Each obstacle is scored as (users hit) x (how blocking) / (cost). The first three scores are 1-3; cost is in batch-days.

| Rank | Obstacle | Users | Blocking | Cost | Score |
|---|---|---|---|---|---|
| 1 | O2 silent outcomes | 3 | 3 (the user thinks it worked, or gives up) | 2 | 4.5 |
| 2 | O1 can't find a tool | 3 | 2 | 1.5 | 4.0 |
| 3 | O4 layout at Larger text | 3 | 2 | 1.5 | 4.0 |
| 4 | O3 messages | 2 | 2 | 2 | 2.0 |
| 5 | Coverage: Geophysics / Targeting / Mapping in Tasks and Next | 2 | 2 | 2.5 | 1.6 |
| - | O5, O6, O7, O8, O9 | | | | per-release checks only (section 4) |

**Batches.** Every batch is verified the same way, with no users:
1. A scripted walkthrough in a test Electron on a bundled sample (`scripts/drive-electron.mjs`).
2. Reproduce the obstacle first and save the script's output. Then fix it, and check that the same script now passes.
3. Each batch leaves its script under `test/` (pure parts) or `scripts/walkthroughs/` (live parts), so the per-release loop can run it again.

**B1. Every action leaves a trace (O2).** About 2 days, one side.
- **Rows:** B1a (StrixViewer, Maps), B1b (Geophysics, Geological Mapping), B1c (Targeting, Geochem, Layout).
- **Walkthrough:** extend the #4107 sweep to every ribbon tool and every pane's primary button. Use Macpass, WA lode gold, Rouyn-Noranda and Blake River.
- **Pass rule:** after the click, the project changed or a notice appeared within 5 s. A click that does neither is a finding.
- **Fix:** each finding gets a one-line notice, or the button is disabled with its reason (Find's `statusOf` wording).
- **Files:** the panes that fail, and `startChecklistFind.js` (shared reasons).
- **Cost:** no startup change; the notices come from lazy panes.

**B2. Find reaches inside panes (O1).** About 1.5 days.
- **Rows:** B2a (the index, plus about 30 pane actions: Stream sites, Fault from a section line, Drill program, Plan survey parts, Point survey parts, …), B2b (the needs and reasons for geophysics tools).
- **Data:** `ACTION_COMMANDS` grows. Each entry opens the pane and focuses the control, by the same route as the button. Synonyms go into the existing table.
- **Files:** `startChecklistFind.js`, `commandList.js`, each pane's open route.
- **Walkthrough:**
  - Search "stream sites", "fault from section" and "drill program" in all five languages and press Enter. The control must be focused.
  - Before the change all three find nothing, which is the reproduction.
- **Cost:** the index lives in the lazy Find chunk. Measure startup at +0.

**B3. Panes hold at Larger text (O4).** About 1.5 days.
- **Rows:** B3a (a measuring script), B3b (the fixes).
- **Measure:** a CDP script opens every pane of every tab at Normal and at Larger text, at 1366 px and 1920 px. It records each element whose `scrollWidth` is more than its `clientWidth` with a cut-off label, and each popover still open over a dialog.
- **Fix:** each finding (wrap, fold, or a narrower control). The script's JSON output is the before and after.
- **Files:** the panes found, and `app.css` if a shared rule fixes several.

**B4. Messages in the standard shape (O3).** About 2 days.
- **Rows:** B4a (`src/modules/viewer`, 44), B4b (Geochem, 14, and ViewerModule, 5), B4c (the rest, 25).
- **Conversion:** each `errorNotice(text)` that has a file, row, sample or hole to name becomes `describeError` with `next` and details. A plain one stays plain.
- **Words:** a new line replaces an old one, so it is word-neutral.
- **Walkthrough:** trigger 10 of the converted errors on synthetic bad files and check that each shows what happened, the next step and its details.

**B5. Geophysics, Targeting and Mapping in Tasks and Next (coverage).** About 2.5 days. It needs Matt's answer to question 1 first.
- **Goals:** two new Tasks goals, "Work with geophysics" and "Plan drilling".
- **Next checks:** a survey with no grid; a grid with no CRS; a target with no planned hole.
- **Lesson:** one lesson on Blake River (gravity).
- **Files:** `startChecklistTasks.js`, `startChecklistNext.js`, `src/lib/learn/geophys.js`, Help pages with when / needs / result.
- **Walkthrough:** the lesson end to end on Blake River, and Next on an empty project, after the survey import, and after gridding.
- **Cost:** the startup rule of `learning-paths.md` (a path file imports nothing heavy). Startup +0.

**Order:** B1, B2 and B3 can run on three sides at once (different files). B4 follows B1, which finds the worst messages first. B5 runs last.

## 4. The per-release loop (in place of the study)

Main runs this at each release, in about 30 minutes. It writes one line per item in the release's TASKS row.

1. **New user-sourced rows** since the last release: list them and group them under O1-O9 or a new O. A new kind with two independent sources becomes a batch.
2. **Replies owed:** every user-sourced row Done since the last release whose person has not been told. Draft the reply, and Matt sends it (no address goes in TASKS.csv).
3. **Regressions:** run the saved walkthroughs: the Draw-my-first-section route (O8), First steps (O9), B1's sweep, B2's search list and B3's overflow script. Any new finding becomes a row.
4. **Confusion still open:** rows tagged `confusion` (a new short word at the start of their notes, beside user-sourced) that are not Done, oldest first.
5. **Budgets:** startup JavaScript (1,840 kB), the word ratchet (Basic path), and B3's overflow count. None may rise without a row that says why.

## 5. Questions for Matt

1. **Should Geophysics and Targeting get Tasks goals and a lesson (B5)?** Phases 1-5 kept to the drilling journey. *Recommendation: yes, one goal each and one gravity lesson on Blake River, after B1 to B3. Most users start with drillholes, but these tabs have had no guided entry at all.*
2. **May reply drafts to users who reported a problem be part of each release (loop step 2)?** *Recommendation: yes. Drafts go to Matt only and are never sent by Claude. The reports have arrived through WhatsApp, LinkedIn and email, and closing the loop is how more come in.*
3. **What does a user-sourced report need to start work by itself?** *Recommendation: one user report starts work when it blocks a task, such as a silent failure or data read wrongly. Otherwise it waits for a second source, as the counting rule in section 1 says.*
