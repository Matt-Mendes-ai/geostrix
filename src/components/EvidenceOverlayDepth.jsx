// TASKS.csv #6006 — the line under each place of the Evidence overlay: its elevation, how many of the cards back the place (a dot each, in the cards' order), and a list to choose whose depth to
// use, or to see it. The rules are lib/evidenceDepth.js's; drawn for Matt and approved 2026-12-28.
import React, { useId } from "react";
import { Check, ChevronDown, ChevronUp } from "./icons.js";
import { t as tr } from "../lib/i18n.js";

const n0 = (v) => Math.round(v).toLocaleString();
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const rlText = (z) => tr("RL {z} m", { z: n0(z) });
export const depthText = (d) => (d.state === "ask" ? tr("RL {a}–{b} m", { a: n0(d.lo), b: n0(d.hi) }) : d.state === "none" ? capital(tr("no depth")) : d.state === "level" ? `${rlText(d.z)} · ${tr("Level")}` : rlText(d.z));

// what a card says of the place, on hover: its whole name, its value here, how its depth was read (#2579, #3422, #3822), and whether it is one of several equal samples (#6010); with no card, the place's state
function Told({ as: Tag, d, r, about, inLevel, fmt, ...rest }) {
  const at = r?.at, z = n0(at ? at.z : d.z), a = r && about(r.id), near = at && { z, r: Math.round(at.within), d: Math.round(at.dist ?? 0), n: at.n };
  return <Tag {...rest} title={!r ? (d.state === "ask" ? tr("Choose a depth first") : d.state === "level" ? tr("RL {z} m: the middle of the Level (no grade point in this cell)", { z }) : tr("The score has no depth: type the target elevation there. A block model card gives one.")) : [
    Number.isFinite(r.value) ? `${a.full}: ${fmt(r.value)} ${a.unit}`.trim() : a.full,
    at?.from === "point" ? (inLevel ? tr("RL {z} m: its most favourable value within {r} m and the Level ({d} m away in plan)", near) : tr("RL {z} m: its most favourable value within {r} m ({d} m away in plan)", near))
      : at?.from === "mean" ? (inLevel ? tr("RL {z} m: no grade / numeric point under this cell, so the distance-weighted mean elevation of {n} points within {r} m and the Level", near) : tr("RL {z} m: no grade / numeric point under this cell, so the distance-weighted mean elevation of {n} points within {r} m", near)) : "",
    at?.from === "column" ? tr("RL {z} m: {what} under this cell in {name} ({v})", { z, what: at.how === "min" ? tr("the centre of the lowest block") : at.how === "mean" ? tr("the mean elevation of the blocks") : tr("the centre of the highest block"), name: at.name, v: fmt(at.value, 3) }) : "",
    r.weak ? tr("{n} samples with equal values: could be RL {a} to {b} m", { n: at.same.n.toLocaleString(), a: n0(at.same.lo), b: n0(at.same.hi) }) : "",
  ].filter(Boolean).join("\n")} />;
}

// Matt, 2026-12-29 (wording B): an elevation that is one of several equal samples far apart says where else it could be, after the one Plan uses
const Range = ({ r }) => <span><bdi>{tr("({a} to {b})", { a: n0(r.at.same.lo), b: n0(r.at.same.hi) })}</bdi></span>;
const Picked = () => <span className="tl-picked" role="img" title={tr("Picked by hand")}><Check size={13} strokeWidth={2.6} /></span>;

const NO = { "": () => tr("no depth"), none: () => tr("no value"), high: () => tr("not high"), low: () => tr("not low") };

// d: placeDepth's answer; about(id): { short, full, unit } of a card; onChoose(card, all): this place, or every place the card gives a depth
export default function DepthLine({ d, open, onOpen, onChoose, ...told }) {
  const group = useId(), Chevron = open ? ChevronUp : ChevronDown, { about } = told;
  return (<>
    <div className="tl-depth">
      <Told as="button" type="button" data-btn-own="" data-state={d.state} aria-expanded={open} onClick={onOpen} d={d} r={d.by} {...told}><bdi>{depthText(d)}</bdi><span>{d.by?.weak && <Range r={d.by} />}{d.state === "chosen" && <Picked />}{(d.state !== "none" || open) && <Chevron size={12} />}</span></Told>
      <span data-few={(d.backs === 1 && d.order.length > 2) || undefined} title={d.order.filter((r) => r.backs).map((r) => about(r.id).full).join("\n")}><span aria-hidden="true">{d.order.map((r, i) => <i key={i} data-on={r.backs || undefined} />)}</span>{tr("{k} of {n}", { k: d.backs, n: d.order.length })}</span>
    </div>
    {open && <div className="tl-depths" role="radiogroup" aria-label={tr("Depth")}>
      {d.cards.map((r, i) => <Told as="label" key={i} data-no={r.at ? undefined : ""} d={d} r={r} {...told}>
        {r.at ? <input type="radio" name={group} checked={d.by === r} onChange={() => onChoose(r.id, false)} /> : <span />}
        <span style={{ minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{about(r.id).short}</span><span><bdi>{r.at ? rlText(r.at.z) : NO[r.why]()}</bdi> {r.weak && <Range r={r} />}</span>
      </Told>)}
      {d.state === "chosen" && <button type="button" data-btn-own="" onClick={() => onChoose(d.by.id, true)}>{tr("{card} for all places", { card: about(d.by.id).short })}</button>}
    </div>}
  </>);
}
