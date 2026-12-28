// TASKS.csv #5949 — this session's geoML runs in the pane's result card (style A): the last run's fit to the logs as figures, its text, what to change and what it missed;
// the runs before it a fold each. The text beside the figures leaves out the sentences the figures say (PredictivePanel's `brief`); the notice of the run says all of them.
import { t as tr } from "../../lib/i18n.js";
import { WEAK_IN_UNIT } from "../../lib/geomlIntercepts.js";
import { PanelFigures } from "../../components/tileParts.jsx";
import MoreFold from "../../components/MoreFold.jsx";
import { RightMark } from "../../components/foldMarks.jsx";
import { amber, muted, num } from "./panes/paneParts.jsx";
import GeomlMissedIntercepts, { GeomlRunAdvice } from "../../components/GeomlMissedIntercepts.jsx";

const pct = (v) => `${Math.round(v * 100)}%`;

function Run({ r, onFix }) {
  const f = r.fit, held = r.held, ic = r.intercepts;
  const tiles = [
    f && [tr("Unit inside"), pct(f.in_unit), tr("training points"), f.in_unit < WEAK_IN_UNIT ? "some" : null, r.fitSaid],
    f && [tr("Others outside"), pct(f.other), tr("training points"), null, r.fitSaid],
    held && [tr("Unseen holes"), num(`${pct(held.in_unit)} / ${pct(held.other)}`), held.nearest_trained_m != null ? tr("Nearest trained hole: about {d} m.", { d: held.nearest_trained_m }) : null, null, r.heldSaid, held.in_unit],
    ic && [tr("Intercepts reached"), num(`${ic.reached} / ${ic.logged}`), ic.untestable ? (ic.untestable === 1 ? tr("{n} intercept off its trace: untested.", { n: 1 }) : tr("{n} intercepts off their traces: untested.", { n: ic.untestable })) : null, null, undefined, ic.logged ? ic.reached / ic.logged : 0],
  ].filter(Boolean);
  return (
    <div className="tl-bare" data-geoml-run="" style={{ gap: 8 }}>
      <small style={muted}>{num(`${r.secs} s`)} · {r.at}</small>
      {tiles.length > 0 && <PanelFigures tiles={tiles} />}
      <GeomlRunAdvice advice={r.advice} mix={r.mix} blockM={r.blockM} onFix={onFix} /* #4019 */ />
      <div title={r.tested} style={{ ...muted, color: "var(--color-text-secondary)", overflowWrap: "anywhere" }}>{r.brief || r.note}</div>
      <GeomlMissedIntercepts result={r.intercepts} label={r.label} />
    </div>
  );
}

export default function GeomlRuns({ runs, onFix }) {
  const [last, ...earlier] = runs;
  return (<>
    <Run r={last} onFix={onFix} />
    {earlier.length > 0 && <div style={{ ...muted, fontWeight: 600 }}>{tr("This session")}</div>}
    {earlier.map((r, i) => (
      <MoreFold key={runs.length - i} className="tl-more" summary={<><RightMark /><span style={{ overflowWrap: "anywhere" }}><bdi>{r.label}</bdi> · {r.at}{r.advice?.weak && <>{" "}<small style={amber}>{tr("A weak fit to the logs.")}</small></>}</span></>}>
        <Run r={r} onFix={onFix} />
      </MoreFold>
    ))}
  </>);
}
