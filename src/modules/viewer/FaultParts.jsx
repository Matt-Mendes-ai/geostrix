// TASKS.csv #5949 — the Faults pane's own parts (FaultBuilder.jsx): what each extent does as a small picture, and the built faults as rows
import { t as tr } from "../../lib/i18n.js";
import { Layers3, Ruler } from "../../components/icons.js";
import { PanelFigures, StepBox } from "../../components/tileParts.jsx";
import { amber, muted, num } from "./panes/paneParts.jsx";

// "{n} point" / "{n} points" etc.: each form its own key
export const count = (n, what) => ({
  point: n === 1 ? tr("{n} point", { n }) : tr("{n} points", { n }),
  orientation: n === 1 ? tr("{n} orientation", { n }) : tr("{n} orientations", { n }),
  item: n === 1 ? tr("{n} item", { n }) : tr("{n} items", { n }),
})[what];

// the fault in gold, its evidence as dots
const GOLD = "#e0a339", DOT = "#44525c";
const dots = [[17, 14], [20, 11.5], [23, 9]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.7" fill={DOT} />);
const PICTURES = {
  box: <><rect x="3" y="2" width="34" height="20" fill="none" stroke={DOT} strokeDasharray="3 2" /><path d="M7 22L33 2" stroke={GOLD} strokeWidth="2.5" /></>,
  finite: <path d="M12 18L28 5" stroke={GOLD} strokeWidth="2.5" />,
  until: <><path d="M30 2v20" stroke={DOT} strokeWidth="1.5" /><path d="M7 22L30 4" stroke={GOLD} strokeWidth="2.5" /></>,
};
export const ExtentPicture = ({ k }) => <svg width="40" height="24" viewBox="0 0 40 24" aria-hidden="true">{PICTURES[k]}{dots}</svg>;

// the built faults: how many and the worst miss, the distance Check counts from, then a row each with its miss, Check and Use in the stack
export function BuiltFaults({ built, checks, checkN, setCheckN, check, inStack, addToStack }) {
  const fits = built.map((s) => s.params?.contactFit).filter(Boolean), worst = fits.length ? fits.reduce((m, f) => Math.max(m, Number(f.worstMissM) || 0), 0) : null;
  return (
    <div data-fault-built="" style={{ display: "flex", flexDirection: "column", gap: 9 }}>
      <PanelFigures tiles={[[tr("Surfaces"), built.length.toLocaleString()], [tr("Worst miss"), worst == null ? "—" : num(`${worst} m`)]]} />
      <StepBox label={tr("Check over (m)")} title={tr("Check: points missed by more than")} min={0} value={checkN} onChange={(v) => setCheckN(v ?? 10)} />
      <div className="tl-places" style={{ gap: 7 }}>
        {built.map((s) => {
          const fit = s.params?.contactFit, c = checks[s.id], there = inStack(s);
          return (
            <div key={s.id} data-fault-surface={s.id}>
              <div>
                <b style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{String(s.name).replace(/^Fault:\s*/, "")}</b>{s.params.faultEvidence.guess ? <>{" "}<small style={amber}>{tr("a guess")}</small></> : null}
                {fit && <small style={{ display: "block" }} title={tr("Miss {t} m typical, {w} m worst ({points}).", { points: count(fit.points, "point"), t: fit.typicalMissM, w: fit.worstMissM })}>{tr("Miss {range} m · {points}", { range: `\u2066${fit.typicalMissM}–${fit.worstMissM}\u2069`, points: count(fit.points, "point") })}</small>}
                {c && <div style={c.over ? amber : muted}>{tr("{over} of {points} over {m} m off.", { over: c.over, points: count(c.n, "point"), m: c.at })}</div>}
              </div>
              <button type="button" data-btn-own="" title={tr("Check")} aria-label={`${tr("Check")}: ${s.name}`} onClick={() => check(s)}><Ruler size={15} /></button>
              <button type="button" data-btn-own="" title={there ? tr("In the stack") : tr("Use in the stack")} aria-label={`${there ? tr("In the stack") : tr("Use in the stack")}: ${s.name}`} aria-disabled={there || undefined} onClick={() => { if (!there) addToStack(s); }}><Layers3 size={15} /></button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
