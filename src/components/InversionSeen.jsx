// TASKS.csv #5877 — the body a magnetic or gravity model counts as seen for, as one sentence with its size and contrast in boxes: before a run (Fine-tune: size
// empty = chosen from the result), beside its result and on the model's card. Changing it needs no new run (lib/seenBody.js).
import React from "react";
import NumberInput from "./NumberInput.jsx";
import { greyAfter } from "../lib/unmeasuredText.js";
import { seenPatch } from "../lib/seenBody.js";
import { t as tr } from "../lib/i18n.js";

const A = "\u0001", B = "\u0002", box = { width: 52, padding: "1px 4px", textAlign: "center" };
export function SeenSentence({ side, contrast, method, onChange, auto = false }) {
  const unit = method === "grav" ? "g/cm³" : "SI", boxes = {
    [A]: <NumberInput key="side" allowEmpty={auto} placeholder={auto ? tr("auto") : undefined} min={1} step={50} value={side ?? ""} onChange={(v) => onChange({ side: v, contrast })} style={box} aria-label={tr("Size (m)")} />,
    [B]: <NumberInput key="contrast" min={0.0001} step={0.01} value={contrast} onChange={(v) => onChange({ side, contrast: v })} style={box} aria-label={tr("Contrast")} />,
  };
  return (
    <div data-seen-body="" style={{ fontSize: "var(--font-size-xs)", lineHeight: 2, color: "var(--color-text-secondary)" }}>
      {tr("Seen: a {side} m cube of {contrast} {unit} would stand out of the noise.", { side: A, contrast: B, unit }).split(/([\u0001\u0002])/).map((s) => boxes[s] || s)}
    </div>
  );
}
export default function SeenBody({ model, onUpdate }) {
  if (!model?.seenBody) return null;
  const { reference, ...body } = model.seenBody;
  const change = (next) => { const p = seenPatch(model, next, reference); onUpdate(model.id, greyAfter({ ...model, ...p }, p)); };
  return <SeenSentence {...body} method={model.method} onChange={change} />;
}
