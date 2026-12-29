// TASKS.csv #5863 — a 3D DC / IP model holds the whole block, with the ground no reading reaches marked: how that ground shows (grey as it opens, hidden, or
// in colour), and how far the data reach beside the survey's lines. On the model's cards, in Geophysics and in the 3D view.
import React from "react";
import { greyClash } from "../lib/layers.js";
import { t as tr } from "../lib/i18n.js";
import { groundIncluded, greyWord } from "../lib/unmeasuredText.js"; // TASKS.csv #5863
import { Segmented } from "./toolParts.jsx";

const LINE_FROM = 0.05; // the share of the area from which the line is said: below it there is next to nothing unmeasured between the lines
const to5 = (v) => (5 * Math.round(v / 5)).toLocaleString();
// "Lines 800 m apart. Data reach about 225 m to each side and 220 m down." A range where the lines are not evenly spaced; the share of the area where they
// cross, or where there are none (an array). Nothing while the readings leave next to no ground unmeasured
export function reachText(model) {
  const r = model?.reach;
  if (!r || !(r.share >= LINE_FROM)) return "";
  if (r.side == null) return tr("{p} % of the area is extrapolated.", { p: Math.round(100 * r.share) });
  const [a, b] = r.apart || [], near = tr("Data reach about {s} m to each side and {d} m down.", { s: to5(r.side), d: to5(r.down) });
  return r.apart ? `${tr("Lines {a} m apart.", { a: b > 1.25 * a ? `${to5(a)}–${to5(b)}` : to5((a + b) / 2) })} ${near}` : near;
}
const small = { fontSize: "var(--font-size-xs)", lineHeight: 1.4, marginTop: 4 };
export const ReachLine = ({ model }) => { const text = reachText(model); return text ? <div data-reach="" style={{ ...small, color: "var(--color-text-muted)" }}>{text}</div> : null; };

export default function UnmeasuredChoice({ model, onUpdate }) {
  if (!model.unmeasured) return null;
  const clash = greyClash(model); // a grey in the model's own colours: the unmeasured ground could not be told from it
  return (
    <div style={{ marginTop: 7 }}>
      {/* again: #5911 — Hidden, lit because these colours hold a grey (greyOff), is chosen by pressing it: it then stays when the colours change */}
      <Segmented fill again={!!model.greyOff} label={tr("Extrapolated ground")} value={model.unmeasured} onChange={(v) => onUpdate(model.id, { unmeasured: v, greyOff: undefined })}
        options={[!clash && ["grey", greyWord(model)], ["hide", tr("Hidden")], ["colour", tr("In colour")]].filter(Boolean)} />
      {clash && <div style={{ ...small, color: "var(--color-text-muted)" }}>{model.greyOff ? tr("Hidden while the colours hold a grey.") : tr("No grey: these colours hold one.")}</div>}
      {model.unmeasured === "colour" && <div style={{ ...small, color: "var(--color-warn-text)" }}>{groundIncluded()}</div>}
      <ReachLine model={model} />
    </div>
  );
}
