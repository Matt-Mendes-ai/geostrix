// TASKS.csv #5779, group 10 — what the Targeting panels share: a list of places, each a number, its figure with a bar, where it is, and a round button that plans a hole to it; and their
// small pictures (drawn here: icons.js loads at startup). The figures are lib/targetingRows.js's. Imported only by lazy panels.
import React from "react";
import { Target } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5362

const draw = (d) => function Mark({ size = 20, strokeWidth = 1.8 }) { return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>; };
export const DetailsIcon = draw(<path d="M4 6h.01M4 12h.01M4 18h.01M9 6h11M9 12h11M9 18h11" />);
export const FindIcon = draw(<><path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3" /><circle cx="12" cy="12" r="3.5" /><path d="m17 17-2.4-2.4" /></>);

export const AboveIcon = draw(<path d="M12 11V3M8 7h8M4 15h2M10 15h4M18 15h2M4 20h.01M20 20h.01" />);
export const WandIcon = draw(<path d="m4 20 11-11M13 7l4 4M18 3v3M16.5 4.5h3M7 4v3M5.5 5.5h3M19 14v3M17.5 15.5h3" />);
export const SpreadIcon = draw(<path d="M3 19c5 0 5-13 9-13s4 13 9 13M12 6v13M7 21h10" />);

// TASKS.csv #5881 (Matt, 2026-12-27: "Grey them all out") — what every button that hands a target to Planned holes takes: grey, with the form's own reason, where the form cannot aim
// (metresBlock, the one check). aria-disabled, as the ribbon's (#566): the keyboard still reaches it, and its card says why
export function planProps(onClick, title) {
  const no = metresBlock(); // TASKS.csv #5362
  return { type: "button", title: no || title, "aria-disabled": no ? true : undefined, onClick: no ? undefined : onClick };
}
// the round button of a row: plan a hole to that place
// wait: #6006 — grey until something is chosen, and a click goes there
export function PlanButton({ n, onClick, title, wait = null }) {
  const name = tr("Plan a hole to here"), props = planProps(onClick, `${name}. ${title}`);
  return <button data-btn-own="" {...props} {...(wait && !props["aria-disabled"] ? { "aria-disabled": true, onClick: wait } : {})} aria-label={`${name}: ${n}`}><Target size={16} /></button>;
}

// rows: [{ n, figure, bar (0 to 1), place, tip, to }]; action(row, i): its PlanButton; wide: the figure and the place on one line, the bar under them (else the bar beside the figure); below: what stands under the bar (#6006)
export default function PlaceRows({ rows, action = null, label, wide = false }) {
  return (
    <div role="list" aria-label={label} className="tl-places">
      {rows.map((r, i) => {
        const bar = <div className="tl-bar" aria-hidden="true"><i style={{ width: `${Math.max(1, Math.round(100 * r.bar))}%` }} /></div>;
        return (
          <div key={r.n} role="listitem" title={r.tip} data-open={r.open || undefined}><i>{r.n}</i>
            <div>{wide ? <><div className="tl-line"><b><bdi>{r.figure}</bdi></b><small><bdi>{r.place}</bdi></small></div>{bar}{r.below}</> : <><div className="tl-place-top"><b><bdi>{r.figure}</bdi></b>{bar}</div><small><bdi>{r.place}</bdi></small></>}</div>
            {action?.(r, i)}
          </div>
        );
      })}
    </div>
  );
}
