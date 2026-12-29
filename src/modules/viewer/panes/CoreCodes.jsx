// TASKS.csv #6014 (Matt: "yes", 2026-12-29) — the Core codes card of the Vein / dyke pane: the codes read on oriented core within 2 m of the vein's intercepts, with
// their readings, holes and mean dip, and a tick for each: does it count as this vein? The rule and what is kept: lib/veinCodes.js. A change shows with the next build.
import { useMemo, useState } from "react";
import { FoldCard } from "../../../components/CardPane.jsx";
import { useStore } from "../../../lib/store.jsx";
import { coreCodeRows, withCode } from "../../../lib/veinCodes.js";
import { CORE_WINS_ALPHA95 } from "../../../lib/veinOrientations.js";
import { veinIntercepts } from "../../../lib/viewer/veinIntercepts.js";
import { t as tr } from "../../../lib/i18n.js";

const SHOWN = 5;
const num = (s) => <bdi dir="ltr">{s}</bdi>;
const count = (n) => Number(n).toLocaleString();

// runContext: () => what a build would read now (useModelling); typed: a dip is typed, so the core is not asked; fold: the pane's { [vein]: open }
export default function CoreCodes({ vein, runContext, tracesSeq, typed, fold, setFold }) {
  const { project, setVeinCodes } = useStore(), c = runContext(), [all, setAll] = useState(null);
  const at = useMemo(() => veinIntercepts(vein, c).used, [vein, c.layers, c.modellingCodes, c.lithoGroups, c.excludedIntercepts, c.interceptInActiveSet, c.domains, c.modelDomainId, tracesSeq]);
  const { rows, test, used } = useMemo(() => coreCodeRows(at, c.layers.structure, project, vein), [at, c.layers.structure, project?.veinCodes, project?.structureCodeClasses, vein]);
  const none = !rows.some((r) => r.matched || r.on), open = fold[vein] ?? (none || !rows.length), list = all === vein ? rows : rows.slice(0, Math.max(SHOWN, rows.filter((r) => r.on).length));
  const set = (r) => { setFold((f) => ({ ...f, [vein]: true })); setVeinCodes((v) => withCode(v, vein, test, r.code, !r.on)); };
  // one reading has its dip; a set has one where its cone is under the limit the core needs to turn a fitted plane
  const dip = (mean) => (mean.n === 1 || (!mean.noPreferred && mean.alpha95 < CORE_WINS_ALPHA95) ? num(`${Math.round(mean.meanDip)}° → ${Math.round(mean.meanDipDir) % 360}°`) : <small>{tr("scattered")}</small>);
  const sum = <><bdi>{rows.filter((r) => r.on).map((r) => r.code).join(", ")}</bdi>{used.n > 0 && " · "}<span className={none && rows.length ? "cc-warn" : undefined}>{used.n === 1 ? tr("1 reading") : tr("{n} readings", { n: count(used.n) })}</span></>;
  return (
    <FoldCard label={tr("Core codes")} data-core-codes={vein} open={open} onOpen={(on) => setFold((f) => ({ ...f, [vein]: on }))} sum={open ? null : sum} style={typed ? { opacity: 0.55 } : undefined}>
      {rows.length > 0 && <>
        <span className="cc-note">{tr("Within 2 m of the intercepts.")}</span>
        <table className="cc">
          <thead><tr>{[tr("Code"), tr("Readings"), tr("Holes"), tr("Mean dip")].map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
          <tbody>{list.map((r) => <tr key={r.key} className={r.on ? "on" : undefined}>
            <td><label><input type="checkbox" checked={r.on} disabled={typed} onChange={() => set(r)} /><bdi>{r.code}</bdi>{r.matched && <small>{tr("matched")}</small>}</label></td>
            <td>{num(count(r.n))}</td><td>{num(count(r.holes))}</td><td>{dip(r.mean)}</td>
          </tr>)}</tbody>
        </table>
        {rows.length > list.length && <button type="button" data-btn-own="" className="cc-more" onClick={() => setAll(vein)}>{rows.length === list.length + 1 ? tr("1 more code") : tr("{n} more codes", { n: rows.length - list.length })}</button>}
      </>}
      {!rows.length ? <span className="cc-note">{tr("No core readings within 2 m of the intercepts.")}</span>
        : none ? <span className="cc-note cc-warn">{tr("None matches this vein.")}</span>
        : <div className="cc-used"><span>{used.n === 1 ? tr("1 reading") : used.holes === 1 ? tr("{n} readings in 1 hole", { n: count(used.n) }) : tr("{n} readings in {h} holes", { n: count(used.n), h: count(used.holes) })}</span>{used.n > 0 && <b>{dip(used)}</b>}</div>}
    </FoldCard>
  );
}
