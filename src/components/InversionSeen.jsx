// TASKS.csv #5877 — the body a magnetic or gravity model counts as seen for, as one sentence with its size and contrast in boxes: before a run (Fine-tune: size
// empty = chosen from the result), beside its result and on the model's card. Changing it needs no new run (lib/seenBody.js). The sentence is about the cells that do
// not count, under the name the card shows them by; a model from before names the rule it keeps.
import React from "react";
import NumberInput from "./NumberInput.jsx";
import { greyAfter, greyWord } from "../lib/unmeasuredText.js";
import { seenPatch, seenShare, SEEN_LEAST } from "../lib/seenBody.js";
import { t as tr } from "../lib/i18n.js";

const small = { fontSize: "var(--font-size-xs)", color: "var(--color-text-secondary)" }, A = "\u0001", B = "\u0002", box = { width: 52, padding: "1px 4px", textAlign: "center" };
export function SeenSentence({ side, contrast, method, onChange, auto = false, state = tr("Hatched") }) {
  const unit = method === "grav" ? "g/cm³" : "SI", boxes = {
    [A]: <NumberInput key="side" allowEmpty={auto} placeholder={auto ? tr("auto") : undefined} min={1} step={50} value={side ?? ""} onChange={(v) => onChange({ side: v, contrast })} style={box} aria-label={tr("Size (m)")} />,
    [B]: <NumberInput key="contrast" min={0.0001} step={0.01} value={contrast} onChange={(v) => onChange({ side, contrast: v })} style={box} aria-label={tr("Contrast")} />,
  };
  return (
    <div data-seen-body="" style={{ ...small, lineHeight: 2 }}>
      {tr("{state}: a {side} m cube of {contrast} {unit} would be lost in the noise here.", { state, side: A, contrast: B, unit }).split(/([\u0001\u0002])/).map((s) => boxes[s] || s)}
    </div>
  );
}
export default function SeenBody({ model, onUpdate }) {
  if (!model?.seenBody) return model?.supportCutoff > 0 && /^(mag|grav)$/.test(model.method) ? <div data-seen-old="" style={small}>{tr("Older rule: hidden under {p} % of the best-seen cell.", { p: +(100 * model.supportCutoff).toPrecision(3) })}</div> : null;
  const { reference, ...body } = model.seenBody;
  const change = (next) => { const p = seenPatch(model, next, reference); onUpdate(model.id, greyAfter({ ...model, ...p }, p)); };
  return (<>
    <SeenSentence {...body} method={model.method} onChange={change} state={model.unmeasured === "hide" ? tr("Hidden") : model.unmeasured === "colour" ? tr("Extrapolated ground") : greyWord(model)} />
    {seenShare(model.cells, body, reference) < SEEN_LEAST && <div data-seen-little="" style={{ ...small, color: "var(--color-warn-text)" }}>{tr("This shows under 2 % of the model.")}</div>}
  </>);
}
