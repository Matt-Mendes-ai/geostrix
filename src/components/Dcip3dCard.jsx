// TASKS.csv #5984 — a 3D DC / IP result in figures: the card of the two 3D tools after a run (it was one sentence that held both fits), and the lines on a saved model's own card. The same
// figures in both: from the model's record and its readings.
import React from "react";
import { fitOf, poorOf, readingsOf, runOf, is3dResult } from "../lib/dcip3dReadings.js";
import { useStore } from "../lib/store.jsx";
import { setKept, scopeOf } from "../lib/keptState.js";
import { requestModuleAction } from "../lib/menuRequests.js";
import { currentLanguage, t as tr } from "../lib/i18n.js";
import MoreFold from "./MoreFold.jsx";
import OuterCells from "./InversionOuter.jsx"; // TASKS.csv #6084
import { hasLineTest, lineTestOf } from "../lib/dcip3dLineTest.js"; // TASKS.csv #6112
import { notRun, testName } from "./Dcip3dLineTest.jsx";

export const RESULT = "dcip3d.result"; // what the main area shows, per project: { key: the run, tab, field, area, reading, zoom }
export const propertyName = (model) => (/^dc/.test(model.method) ? tr("Resistivity") : /phase/i.test(model.property || "") ? tr("IP phase") : tr("Chargeability"));
// "3 lines, 50 m" or the array's file; a second run of the same name has a number
const plainName = (r) => (r.params.lineCount ? tr("{n} lines, {m} m", { n: r.params.lineCount, m: r.params.mesh?.coreM }) : r.params.file || (r.dc || r.ip).name);
export function runName(run, runs) { const name = plainName(run), same = runs.filter((r) => plainName(r) === name), k = same.indexOf(run); return k > 0 ? `${name} (${k + 1})` : name; }

export const fitWord = () => (currentLanguage() === "en" ? tr("Fit") : tr("Data fit")); // "Fit" alone is the view's button in the dictionaries, a verb
const word = (f) => (f.state === "reached" ? tr("Reached") : f.state === "stopped" ? tr("Stopped at {n}", { n: f.iterations }) : tr("Not reached"));
const poorCount = (model) => { const d = readingsOf(model); return d ? poorOf(d).length : null; };

// run: dcip3dReadings.js savedRuns; onFit(field): opens the data fit; said: what the run itself said ({ hint, left, notes, more, text }), while the project is open
export default function Dcip3dCard({ run, onFit, onTest, said = null }) {
  const cols = ["dc", "ip"].filter((k) => run[k]).map((k) => ({ k, model: run[k], fit: fitOf(run.params, k === "ip"), poor: poorCount(run[k]) })), rests = cols.some((c) => c.fit?.rests);
  const row = (head, cell) => <tr><th scope="row">{head}</th>{cols.map((c) => <td key={c.k}>{cell(c)}</td>)}</tr>;
  const test = hasLineTest(run) ? lineTestOf(run.ip) : undefined; // null: not run
  return (<>
    <div className="d3-card-in"><table className="d3-card"><thead><tr><td />{cols.map((c) => <th key={c.k} scope="col">{propertyName(c.model)}</th>)}</tr></thead><tbody>
      {row(<>{fitWord()}<small>{tr("× the target")}</small></>, ({ fit }) => (fit ? <><b className={fit.state === "reached" ? "" : "d3-off"} dir="ltr">{fit.x.toFixed(2)}×</b><small className={fit.state === "reached" ? "d3-ok" : "d3-off"}>{word(fit)}</small></> : "–"))}
      {row(tr("Readings"), ({ fit }) => (fit ? fit.readings.toLocaleString() : "–"))}
      {row(tr("Over 3 errors"), ({ k, poor }) => (poor == null ? "–" : poor ? <button type="button" data-btn-own="" className="sp-link" onClick={() => onFit(k)}>{poor.toLocaleString()}</button> : 0))}
      {test !== undefined && row(testName(), ({ k }) => (k === "dc" ? "–" : <button type="button" data-btn-own="" className="sp-link" onClick={onTest} disabled={!readingsOf(run.ip)}>{test ? tr("{n} of {m} predicted", { n: test.passed, m: test.lines.length }) : notRun()}</button>))}
    </tbody></table></div>
    <OuterCells className="cp-note" />
    {(said?.hint || rests) && <div className="cp-warn">{[said?.hint, rests && tr("The chargeability rests on a resistivity model that did not fit.")].filter(Boolean).join(" ")}</div>}
    {said?.left && <div className="cp-note">{said.left}</div>}
    {said?.notes?.map((n) => <div key={n} className="cp-warn" role="alert">{n}</div>)}
    {said?.text && <MoreFold summary={tr("Details")} style={{ marginBottom: 0 }}><div className="cp-note" role="status">{said.text}</div>{said.more && <div className="cp-note">{said.more}</div>}</MoreFold>}
  </>);
}

// on the model's own card, wherever that is open
export function Dcip3dLines({ model, onUpdate }) {
  const { getProjectToken, goToModule } = useStore();
  const fit = is3dResult(model) ? fitOf(model.params, model.method === "ip-3d") : null, poor = fit ? poorCount(model) : null;
  if (!fit) return null;
  const open = () => { const s = scopeOf(getProjectToken()); setKept(s, RESULT, { key: runOf(model), tab: "fit", field: model.method.slice(0, 2) }); setKept(s, "dcip.more", { open: true, tool: model.params.lineCount ? "lines" : "array" }); setKept(s, "geophysics.pane", "dcip"); goToModule("geophysics"); requestModuleAction("geophysics-pane", { pane: "dcip" }); };
  return (
    <div className="d3-lines">
      <div><span>{fitWord()}</span><b className={fit.state === "reached" ? "d3-ok" : "d3-off"}><span dir="ltr">{fit.x.toFixed(2)}×</span> · {word(fit)}</b></div>
      {poor != null && <><div><button type="button" className="gs-btn" onClick={open}>{tr("Data fit")}</button><span>{tr("Over 3 errors")} <b>{poor.toLocaleString()}</b></span></div>
        <label className="cp-tick"><input type="checkbox" checked={model.electrodes !== false} onChange={(e) => onUpdate(model.id, { electrodes: e.target.checked })} /><span>{tr("Electrodes")}</span></label></>}
    </div>
  );
}
