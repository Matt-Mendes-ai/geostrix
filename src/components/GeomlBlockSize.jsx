// TASKS.csv #4054 — the geoML panel's "Block size": one number for rock units and one for grade (metres), starting at the Quality's size (halved for
// closed solids) and saying so; what is typed wins; Reset goes back. The blocks the add-on will make and the extra time after training are a chip over the Model
// button, with a warning over a block count a modest computer handles badly, and a note when the add-on's own cap grows the block (#5779: they were under the box).
// The size rules are lib/geomlBlockSize.js.
import React, { useEffect, useState } from "react";
import { t as tr } from "../lib/i18n.js";
import { BLOCK_MIN_M, BLOCK_MAX_M, BLOCK_WARN, BLOCK_CAP } from "../lib/geomlBlockSize.js";
import { splitUnit } from "./tileParts.jsx";
import { amber } from "../modules/viewer/panes/paneParts.jsx";

const cellOf = (plan) => +Number(plan.cell).toFixed(1);
// what a size makes, in one sentence; extra: the time text for the finer blocks
const planText = (plan, extra) => (!plan ? "" : plan.more > 0
  ? tr("{c} m blocks, about {n}: {t} more after training.", { c: cellOf(plan), n: plan.blocks.toLocaleString(), t: extra }) /* #4125: "(about N, not M)" was unclear */
  : tr("{c} m blocks, about {n}.", { c: cellOf(plan), n: plan.blocks.toLocaleString() }));

// size: resolveBlockM's answer; plan: blockSizePlan's (or null with no holes); typed: the value set by the person (null: none)
// the box commits on leaving it or Enter, so "25" is not read as 2 and held to the minimum on the way
export default function GeomlBlockSize({ size, plan, typed, onChange, extra }) {
  const [text, setText] = useState(typed == null ? "" : String(typed));
  useEffect(() => setText(typed == null ? "" : String(typed)), [typed]); // a fix fills it, Reset clears it
  const commit = () => { if (text !== (typed == null ? "" : String(typed))) onChange(text.trim() === "" ? null : text); };
  const [name, unit] = splitUnit(tr("Block size (m)"));
  const from = size.source === "user" ? tr("Yours; the default is {m} m.", { m: size.defaultM }) : size.source === "halved" ? tr("Default: {m} m, half the quality's {q} m (closed solids).", { m: size.defaultM, q: size.qualityM }) : tr("Default: {m} m, from the quality.", { m: size.defaultM });
  return (
    <div className="tl-field" title={[from, planText(plan, extra)].filter(Boolean).join(" ")}>
      <span style={{ display: "flex", flexWrap: "wrap", columnGap: 6 }}>{name}
        {typed != null && <button type="button" data-btn-own="" className="sp-link" style={{ fontSize: "inherit" }} onClick={() => onChange(null)}>{tr("Reset")}</button>}
      </span>
      <div className="tl-box" dir="ltr">
        <input type="number" min={BLOCK_MIN_M} max={BLOCK_MAX_M} step={5} value={text} placeholder={String(size.defaultM)} aria-label={tr("Block size (m)")}
          onChange={(e) => setText(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") commit(); }} />{unit && <i>{unit}</i>}
      </div>
    </div>
  );
}

// the run's blocks as a chip (paneParts Chips): how many, and what they add after training
export const blocksChip = (plan, extra) => plan && [tr("Blocks"), `${plan.blocks.toLocaleString()}${plan.more > 0 ? ` · ${extra}` : ""}`, planText(plan, extra), plan.over || plan.capped];

export const BlockWarnings = ({ plan }) => (<>
  {plan?.over && <div role="status" style={amber}>{tr("Over {w} blocks: slow on a modest computer.", { w: BLOCK_WARN.toLocaleString() })}</div>}
  {plan?.capped && <div role="status" style={amber}>{tr("The add-on keeps at most {max} blocks, so it grows them to {c} m.", { max: BLOCK_CAP.toLocaleString(), c: cellOf(plan) })}</div>}
</>);
