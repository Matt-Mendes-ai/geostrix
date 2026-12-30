# Interpretations: keep, compare, and drill to decide (TASKS.csv #5301-#5303)

Status: design for Main's and Matt's review (2026-12-21, side 5). Nothing is built yet. Examples are synthetic.

The request (Adnan Afa, via LinkedIn): when two interpretations fit the same sparse holes, save both, compare them side by side, and find
where the next hole would best tell them apart.

Running example used below: a three-unit layer cake (SST over LST over MDST) from 8 synthetic holes. Interpretation A has fault F2 (normal,
20 m throw); B has no F2 and B's LST thins instead. Both honour every logged contact.

## 1. What exists today

| Piece | Where | Saved? |
|---|---|---|
| Strat. stack: units, unconformity marks, relation (Conformable / Erode), faults that offset it, what each offsets | `stratStack` (lib/stratStack.js, #4025 / #4030) | yes, undo-tracked |
| Model surfaces (meshes, world coordinates, `params` provenance) | `generatedSurfaces` (#52, compact #483) | yes, not in undo |
| Unit block model (cells as objects, about 210 bytes per cell in memory) | a `voxelModels` entry (#356, Add as block model) | yes, not in undo |
| The last solved unit block (`lastLithBlock`: grid ids + labels) | ViewerModule state | **no**, session only (#4036) |
| Run settings: resolution, surface detail, range multiplier, thin picks, search ellipsoid | ViewerModule `useState` | **no**, session only |
| Model box | `viewerUiState.modelArea` (#2535) | yes |
| Structural trend per model | `structuralTrends.use` (#650) | yes |
| Where the geology is uncertain: P(unit) and entropy per cell, ONE interpretation | lib/ensembleProbability.js (#757) | its block model, yes |
| Drill program: pads, candidate holes (azimuth steps x dips), cost per hole, rules hit / metal / learn / balanced | lib/drillPlanner/program.js (#3962) | program inputs, yes |

So most of an interpretation is already saved, but the settings and the solved block are not. Both are needed to switch and to compare.

## 2. What an interpretation holds

One new project field, `interpretations` (project version 35):

```
{ active: "i2",
  list: [{ id, name,                       // "With F2"
           stack,                          // a full stratStack: units, breaks, relation, faults, faultOffsets
           settings,                       // resolution, surfaceDetail, rangeMultiplier, thinPicks, searchEllipsoid, trendId, modelArea
           outputs: { surfaces: [ids], blocks: [ids], domains: [ids] },
           block,                          // the solved unit block, compact: grid + labels + ids (Uint8, run-length, base64)
           builtFrom }] }                  // the logs' stamp at the last run (layerStamp, #4036), to say "built from older logs"
```

**Shared by every interpretation** (never copied): collars, survey, logs, assays, modelling codes, picks and explicit surfaces, sections,
terrain, rasters, maps, fault surfaces themselves. A fault is a surface in `generatedSurfaces`; an interpretation only chooses whether it
offsets the stack (`stack.faults`). "With F2" / "Without F2" is therefore two stacks over one fault library, not two copies of F2.

**A project without interpretations is unchanged.** The field stays empty until the first Duplicate. At that moment the current state becomes
"Interpretation 1" and the copy "Interpretation 2". Older files open as today.

The live `stratStack` field stays the active interpretation's stack, so every existing reader (Stack pane, runs, AI tools) keeps working
without knowing interpretations exist.

## 3. Switching without rebuilding

Switch = one undo step, no GemPy run:

1. write the live stack and settings into the outgoing record;
2. load the incoming record's stack and settings into the live state;
3. hide the outgoing outputs and show the incoming ones (their meshes and blocks are already in `generatedSurfaces` / `voxelModels`;
   only the three.js objects are built or disposed).

Hidden is not lost: an inactive output stays in the file. Delete asks first and removes only that interpretation's outputs (never a shared
fault). Rename and duplicate are small edits of the list. Duplicate copies the stack and settings, not the outputs: the copy has no model
until it is run, which is honest (its stack will usually be changed next).

**Outputs used elsewhere.** A Grade estimation restricted to a solid, a section or a Layout snapshot may name a surface of an inactive
interpretation. They keep working (the surface still exists). Pickers list the active interpretation's outputs plus shared ones.

## 4. Memory on modest hardware

Measured from today's code paths (8 GB laptop as the target):

| Per interpretation | Size |
|---|---|
| Stack + settings | under 2 kB |
| Model surfaces (a contact is 500-3,000 vertices) | about 0.1-1 MB in the file, a few MB as meshes |
| Compact unit block at the default resolution 36 (36³, about 47,000 cells) | about 47 kB (1 byte per cell before run-length) |
| The same at the slider's maximum, 96 (about 885,000 cells) | about 0.9 MB |
| A block as a block model (cell objects) | about 10 MB at 36; about 186 MB at 96 |

Rules that follow:
- only the **active** interpretation's outputs are built as three.js meshes; inactive ones keep only their stored arrays;
- comparison reads the **compact blocks**, never two block models as cell objects;
- a block model stays an opt-in output (Add as block model), as today.

With these, five interpretations of a typical project add a few MB to the file and well under 50 MB of memory.

## 5. Comparing two (#5302)

**Common grid.** The two blocks are resampled to one grid: the ground both model boxes cover, at the finer of the two cell sizes, with cells
above the terrain left out (as #1029 does for the ensemble). Which places differ is one rule for Compare and the Deciding hole
(`lib/unitStates.js`). What only one model covers or names is no difference in the geology: its volume stands under the table, only when there is
any (#6104). Units are matched **by name**, not by block id, so two strat orders over the same units
compare correctly. A unit present in only one is its own row.

**Difference measure.** Per cell: same unit or not. Summed:
- a volume table: rows = unit in A, columns = unit in B, each entry in m³ (a confusion matrix). The diagonal agrees; the rest is where they
  differ, e.g. "LST in A, SST in B: 1.2 Mm³";
- per unit: volume in A, volume in B, and the difference;
- one number: the share of the box where they differ.

**Display (minimal text).**
- The 3D view's canvas splits into two side-by-side viewports, one renderer with a scissor rectangle and one camera, so they are linked by
  construction. Holes, terrain and shared layers are drawn once and shown in both. Each side shows only its interpretation's outputs. Two
  labels (the names, as dropdowns) and a **Difference** toggle; no other text in the view.
- **Difference** shows only the cells where the two differ, coloured by A's unit, outlined by B's (or a single colour; Matt's choice,
  Q5). The volume table sits in the pane, not over the view.
- Sections: the Section window draws the same line twice, A above B, with the same cut of each interpretation's surfaces.

## 6. The deciding hole (#5303)

**Score: disagreement along the trace, per metre drilled.** For a candidate hole, sample both blocks every 2 m down the trace (as the
probable-grade prediction steps, holePrediction.js). At each step take the total variation distance between the two interpretations' unit
distributions:

    d(s) = 1/2 * sum over units k of |P_A(k, s) - P_B(k, s)|

With one solved model per interpretation, P is 1 for its unit and 0 otherwise, so d is 1 where they disagree and 0 where they agree. When
each interpretation has its own sensitivity ensemble (#757), d is the real chance that a log at that depth tells them apart.
- Count only disagreeing runs at least 2 cells or 10 m long, whichever is longer. Shorter slivers are contact shifts that logging precision
  would not settle.
- **Ground with no name** (#6105, src/lib/unitStates.js). Inside its box a model can say "none of my own units": the ground above its topmost contact, or below the
  base in an overburden run. That differs from any unit the model has, and from nothing else: "above X" and "above Y" can be the same rock, and "above X" can be a
  unit only the other model names. Outside the box, in a cell cut at the ground and in air a model says nothing.
- **score = sum of d * step / hole length** (per metre drilled), or per dollar when the program's drilling rates are set (holeCost).
- Also report the **depth where the hole decides**: the end of the first counted run. The hole can stop a little past it.

**Why not a full value of information.** VOI needs a payoff per interpretation (what each would change in a resource or a decision) and a
prior on each. Matt would have to invent both, and the ranking then reflects those guesses. With equal priors and no payoff,
expected disagreement per metre is the decision-free core of VOI: the hole that most often tells A from B per metre drilled.

**One interpretation.** The same loop scores the ensemble's entropy H along the trace (per metre): drill where the geology is most uncertain.
That is the existing planner's "learn" rule applied to the geology instead of grade.

**Candidates** come from the planner unchanged. Pads are the drilled collars grouped within 10 m (padsFromCollars) plus pads the user
clicks. From each pad, candidateHoles gives every azimuth step and dip up to the rig's longest hole. The collar sits on the terrain
(collarGround). Spacing checks are the planner's (planChecks). Only the scorer is new, and it runs in the planner's worker
(drillPlanner.worker.js).

**Result.** The top holes, each with a one-line prediction column per interpretation:

    DH-PLAN-3  az 045 / dip -65 / 210 m: decides by 135 m
      A: SST 0-118, LST 118-174, MDST 174-210
      B: SST 0-131, MDST 131-210

**Send to Targeting > Planned holes** adds it with that text in its notes (project data stays English). The drill program's adaptive loop
(#3962 P3) later compares the drilled hole's logs with each column and says which interpretation it supports.

## 7. Loading lazily (startup budget 1,840 kB, not raised)

- Startup gains only the field line in projectFields.js and one menu entry (target +0.3 kB or less, offset if needed as #5298 did).
- lib/interpretations.js (switch, duplicate, delete, compact block) loads on the first open of the Interpretations menu.
- Compare (resample, confusion volumes, split view) is its own chunk, loaded by **Compare**.
- The deciding-hole scorer joins the drill planner's worker chunk.
- ViewerModule gets hooks only (show / hide output ids, a second viewport rectangle). The code lives in src/modules/viewer/ and src/lib/,
  keeping ViewerModule under its size cap.

## 8. Build plan

| Row | Content | Rough size | Depends on |
|---|---|---|---|
| #5301a | `interpretations` field (v35), save / load / undo, duplicate / rename / delete / switch, settings persisted per interpretation | 450 lines + tests | - |
| #5301b | Compact unit block per interpretation (saved at each run), "built from older logs" note | 200 lines + tests | 5301a |
| #5302a | Common grid, unit matching by name, confusion volumes, Difference display | 350 lines + tests | 5301b |
| #5302b | Split view (one renderer, two viewports, linked camera), Section window A / B | 400 lines; live checks | 5302a |
| #5303a | Disagreement scorer in the planner worker, decides-by depth, prediction columns, Send to Planned holes | 350 lines + tests | 5301b |
| #5303b | One-interpretation variant from the ensemble's entropy; per-interpretation ensembles feeding d(s) | 200 lines + tests | 5303a |

#5302 and #5303 are independent once #5301b lands, so two sessions can build them at once.

## 9. Risks

- **Stale models.** Logs edited after a run: each interpretation keeps its `builtFrom` stamp and says so; switching never re-runs silently.
- **Unit names differ** between interpretations (a unit renamed or split): compare shows the unmatched rows rather than guessing.
- **Undo.** Meshes and blocks are not in the undo snapshot (by design, #52). Undo of a switch restores the stack and settings and the
  visibility; it never brings back a deleted output. Delete therefore asks first.
- **File size** grows with each interpretation's surfaces. Mitigated by duplicate copying no outputs, and by the existing compact meshes.
- **ViewerModule size and startup.** The split view is the one piece that must touch the render loop; it is kept to a hook.
- **Over-trusting the score.** A high score means the two models differ there, not that either is right. The decides-by text says what each
  predicts; the geologist judges.
- **AI apps** (the geostrix MCP tools) see the active interpretation only, until a later row adds a parameter.

## 10. Questions for Matt

1. **Picks, modelling codes and explicit surfaces: shared or per interpretation?** Recommend shared. An interpretation is a stack, its
   faults, its settings and its outputs. Per-interpretation picks can come later if a real case needs them.
2. **Faults: one shared library, each interpretation choosing which offset the stack?** Recommend yes, so "with F2 / without F2" is one tick.
3. **Compare two at a time, or more?** Recommend two. More can be ranked by pairs, and the deciding hole needs exactly two (or one ensemble).
4. **Deciding-hole score: disagreement per metre drilled, per dollar when drilling rates are set, equal priors?** Recommend yes. No payoff
   or prior inputs.
5. **Difference colour: A's unit, or one colour for "they differ"?** Recommend one colour by default with A's unit on hover. It reads at a
   glance and keeps the legend to one line.
6. **Should Duplicate copy the outputs too?** Recommend no: the copy is about to change, and copies double the file. "Run" builds it.
