# Converting an error or a dialog to the standard shape (#5214 step 3)

Two shared pieces, one pattern each. Convert a flow when you touch it; there is no need for a sweep in one change.

## An error: `describeError`
`src/lib/describeError.js` (its own file so it stays out of startup: import it from a lazy module).

```js
import { describeError } from "../lib/describeError.js";
setNotices((p) => [...p, describeError({
  what: tr("Couldn't read {name}.", { name: file.name }),   // what happened (and, if it helps, `affected`: what it touched)
  next: tr("Check the file and try again."),                // how to go on, one short sentence
  details: { file: file.name, rows: badRows, ids: badSampleIds, message: err.message }, // all optional; behind More
})]);
```
- The text is `what affected next` as one line; keep each part one sentence, from translated pieces (never glue half sentences).
- `details` labels (File, Rows, Samples, Message) are translated for you; a list over 10 is cut to "1, 2, 3 … +N". Put row numbers, sample ids, file names and the raw `err.message` here, not in the line.
- It is an error notice whatever the wording (level "error"). Use `errorNotice(text)` only when there is nothing to add.
- Never clear what the user typed on an error: keep the dialog's state and show the error under it (`StepDialog` `error`, below).
- Words: a new line costs words. Replace the old string (delete it and its 4 locale entries) and shorten a neighbour if the word ratchet moves. Add the new keys to es/pt/fr/ar.

## A dialog: StepDialog slots, in this order
`src/components/StepDialog.jsx`. Each step may carry, and StepDialog draws in this order: **purpose**, the **inputs** (`render`), **advanced**, **preview**, the **hint / error**, the named primary.

```js
{ key: "rules", label: tr("Rules"),
  purpose: tr("Composite the assays to one length."),            // one line, optional
  render: () => <div>…the choices that matter…</div>,
  advanced: (<AdvancedFold changes={changedOf([["Min coverage (%)", minCoverage, 0.5], …])}>…the choices most people leave alone…</AdvancedFold>), // [English label key, value, usual]
  preview: { node: <Chart/>, stale: recomputing, onCancel: cancelJob },  // drawn under "Approximate"; Cancel only while stale
  hint: tr("Pick an element."), primary: { label: tr("Export composites (CSV)") } }
```
- **Advanced** (`AdvancedFold`, `changedOf` from `components/AdvancedFold.jsx`; pass the English key of each label, `changedOf` translates it, so no words are added): closed, it reads "Advanced · 2 changed: Weight, Short end piece", so a choice that changes the result is never hidden. Replace the dialog's own "Fine-tune…" / More fold with it. The usual values come from the state's defaults (pass them as the third item).
- **Preview**: only where a preview is real (section width, thresholds, block size, ramps, contours, ellipsoids). It is always tagged "Approximate" (it is a quick estimate, not the run). Set `stale` while a recompute is pending and give `onCancel` so the job stops.
- The primary is named for what it does ("Export composites (CSV)", "Run"), never "OK".
- A step with no slots draws as before, so converting is opt-in per step. Pin it in the dialog's test: the slot text is in the step's own source (see `test/compositingSteps4073.test.mjs`), and the order is pinned once in `test/dialogPieces5214.test.mjs`.

## Done in #5214 as the pattern
- Error: the assay-table read errors in `GeochemModule.jsx` (couldn't read, no rows).
- Dialog: `CompositingModal.jsx` (Advanced slot with the changed count).

## A pane's Fine-tune fold (StepPane panes)
Keep the "Fine-tune…" fold; add `changes` so the closed fold says what differs from the usual (`Fine-tune… · 2 changed: A, B`):
```jsx
<MoreFold summary={tr("Fine-tune…")} data-fine-tune="dcip" changes={changedOf([["Support cut-off", cutoff, 0.02], ["3D voxels", `${a}|${b}`, "true|false"]])}>
```
`changedOf` pairs are `[English label key, current value, usual value]`; compare as strings or numbers, and combine a few related fields into one pair.
