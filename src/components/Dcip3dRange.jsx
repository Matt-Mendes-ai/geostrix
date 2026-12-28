// TASKS.csv #5984 — the ends of a 3D DC / IP model's colours, under its picture: typed, its own, or the same as another model's so that two can be compared; and how many blocks lie beyond them
import React from "react";
import { readableValues } from "../lib/layers.js";
import { greyAfter } from "../lib/unmeasuredText.js";
import { beyondRange } from "../lib/dcip3dReadings.js";
import { backToOwn, rangeLike, rangeNow, rangeSources, withRange } from "../lib/dcip3dShow.js";
import { modelListName } from "../lib/modelListName.js";
import { t as tr } from "../lib/i18n.js";
import StopValueInput from "./StopValueInput.jsx";
import { RowPick, splitUnit } from "./tileParts.jsx";

export default function Dcip3dRange({ model, models, onUpdate }) {
  const sources = rangeSources(model, models), now = rangeNow(model, sources), [min, max] = readableValues([model.min, model.max], 3), n = beyondRange(model), unit = splitUnit(model.property || "")[1];
  const title = tr("Colour range"), put = (patch) => patch && onUpdate(model.id, greyAfter(model, patch));
  const stops = model.stops || [], log = /^dc/.test(model.method || "") && model.min > 0, at = (v) => 100 * (log ? Math.log(v / model.min) / Math.log(model.max / model.min) : (v - model.min) / (model.max - model.min));
  const bar = stops.length > 1 && model.max > model.min ? `linear-gradient(90deg, ${stops.map((s) => `${s.color} ${at(s.value).toFixed(1)}%`).join(", ")})` : undefined;
  return (
    <div className="tl-card d3-range">
      <div className="d3-range-row"><b>{title}</b>
        <div className="d3-range-ends" dir="ltr"><div className="tl-box"><StopValueInput value={model.min} shown={min} onCommit={(v) => put(withRange(model, v, model.max))} ariaLabel={`${title}: ${tr("Min")}`} /></div>
          <span className="d3-bar-colours" style={{ background: bar }} /><div className="tl-box"><StopValueInput value={model.max} shown={max} onCommit={(v) => put(withRange(model, model.min, v))} ariaLabel={`${title}: ${tr("Max")}`} /></div>{unit && <i>{unit}</i>}</div>
        <RowPick value={now} aria-label={title} onChange={(e) => { const v = e.target.value, other = sources.find((m) => String(m.id) === v); put(other ? rangeLike(model, other) : v === "own" ? backToOwn(model) : null); }}>
          <option value="own">{tr("This model's own")}</option>
          {now === "typed" && <option value="typed">{tr("As typed")}</option>}
          {sources.map((m) => <option key={m.id} value={m.id}>{tr("Same as {model}", { model: modelListName(m, models) })}</option>)}
        </RowPick>
      </div>
      <small>{tr("{a} blocks below, {b} above, of {n} inside the sensitivity limit.", { a: n.below.toLocaleString(), b: n.above.toLocaleString(), n: n.inside.toLocaleString() })}</small>
    </div>
  );
}
