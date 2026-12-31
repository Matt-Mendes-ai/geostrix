// TASKS.csv #6112 (Matt's yes to the drawing, 2026-12-30) — the line test of a 3D IP result, beside its Data fit: each line's chargeability hidden in turn and predicted from the others. The
// lines tested in a list; for the one picked, what was measured along it, what came back and one flat value; and on a map how far the highest block moved. The figures: lib/dcip3dLineTest.js.
import React, { useEffect, useRef, useState } from "react";
import { useStore, useSetTaskProgress } from "../lib/store.jsx";
import { alongLine, lineTestCsv, lineTestOf, lineTestRecord, lineTestRequest, linesIn } from "../lib/dcip3dLineTest.js";
import { readingsOf } from "../lib/dcip3dReadings.js";
import { arrMax, arrMin } from "../lib/arrayStats.js";
import { niceStep } from "../lib/dcipSectionImage.js";
import { ensureSidecarUp, saveFile, safeFileName } from "../lib/desktop.js";
import { startInversionJob, subscribeInversionJob } from "../lib/inversionJobs.js";
import { startError } from "../lib/memoryRefusal.js";
import { stampEpsg, stampLines, withStamp } from "../lib/provenance.js";
import { version as APP_VERSION } from "../../package.json";
import { t as tr } from "../lib/i18n.js";
import { RowPick, splitUnit } from "./tileParts.jsx";
import { frameOf, useWidth } from "./Dcip3dDraw.jsx";
import { jobFailed, minutes, stopButton } from "./Dcip3dParts.jsx";

export const testName = () => tr("Line test"), notRun = () => tr("Not run");
const fig = (v) => (Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2)).replace("-", "−"), iso = (v) => `\u2066${v}\u2069`; // isolated: a figure in an Arabic sentence stays in its order
const hidden = (name) => tr("{l} hidden", { l: iso(name) });
const OBS = "#1a2028", PRED = "#2a65cc", FLAT = "#8a4b12", TOP = "#c23b22";
const unitOf = (model) => splitUnit(model.property || "")[1] || "mV/V";

export function saveLineTest({ model, project, name }) {
  const stamp = stampLines({ tool: "3D IP line test", version: APP_VERSION, epsg: stampEpsg(project), params: [`Model: ${model.name}`, "Each line's chargeability left out in turn and predicted from the other lines; every resistivity reading kept"] });
  saveFile({ suggestedName: `${safeFileName(`${name.replace(/\.[^.]+$/, "")} line test`, "line_test").slice(0, 80)}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: withStamp(lineTestCsv(readingsOf(model), lineTestOf(model), unitOf(model)), stamp), encoding: "text" });
}

export default function Dcip3dLineTest({ run }) {
  const { terrain, dcipLines, voxelModels, updateVoxelModel, startProjectJob } = useStore(), setTaskProgress = useSetTaskProgress();
  const [job, setJob] = useState(null), [why, setWhy] = useState(null), [hide, setHide] = useState(""), [picked, setPicked] = useState(null);
  useEffect(() => subscribeInversionJob((j) => setJob(j ? { ...j } : null)), []);
  const model = run.ip, d = readingsOf(model), lines = linesIn(d), test = lineTestOf(model), running = job?.status?.state === "running", mine = job?.meta?.dcip3d === "test" && job.meta.key === run.key;
  const now = useRef(null); now.current = voxelModels;
  const chosen = hide === "" ? lines : lines.filter((l) => String(l.k) === hide);
  const start = async () => {
    setWhy(null);
    const request = lineTestRequest(run, dcipLines, terrain, chosen.map((l) => l.k)), changed = tr("Lines, ground or GeoStrix changed since this run: invert again.");
    if (!request) return setWhy(changed);
    await ensureSidecarUp();
    const res = await startInversionJob(request, { label: testName(), dcip3d: "test", key: run.key }, { kind: "dcip3d", setTaskProgress, startJob: startProjectJob, onDone: (result, done) => {
      const ip = now.current.find((m) => m.id === model.id); // moved to another coordinate system meanwhile: not the readings that were tested
      if (!ip || ip.readings3d?.x !== model.readings3d.x) return undefined;
      const lineTest = lineTestRecord(result, request, { ...run, ip });
      if (!lineTest) { done.meta.why = changed; return undefined; } // kept with the job: the view may be closed when it ends
      updateVoxelModel(ip.id, { readings3d: { ...ip.readings3d, lineTest } });
      return setPicked(chosen.length === 1 ? chosen[0].k : null);
    } });
    return res.ok ? undefined : setWhy(startError(res, null, {}));
  };
  const said = why || (mine && (job.meta.why || jobFailed(job, "test")?.text));
  const each = tr("Each of the {n} lines in turn", { n: lines.length });
  const choice = <RowPick value={hide} aria-label={tr("Hide")} onChange={(e) => setHide(e.target.value)}>{[<option key="" value="">{each}</option>, ...lines.map((l) => <option key={l.k} value={String(l.k)}>{l.name}</option>)]}</RowPick>;
  const go = (label) => (running && mine ? stopButton(running, job) : <button type="button" className="gs-btn" onClick={start} disabled={running}>{label}</button>);
  const few = lines.length === 2 && <div className="cp-note">{tr("Hiding one leaves one line.")}</div>;
  const problem = said && <div className="cp-warn" role="alert">{said}</div>;
  if (!test) return (
    <div className="tl-card d3-test-start">
      <div className="d3-map-head"><b>{testName()}</b><span>{notRun()}</span></div>
      <div>{tr("Hides one line's chargeability, inverts again from the others and compares. Your model is not changed.")}</div>
      <div className="d3-test-go"><span>{tr("Hide")}</span>{choice}{go(tr("Run"))}{run.params.runSeconds > 0 && <small>{tr("About {t}", { t: minutes(run.params.runSeconds * (1 + 0.07 * chosen.length)) })}</small>}</div>
      {few}{problem}
    </div>
  );
  // the picked one; at first the line whose highest block moved most
  const l = test.lines.find((q) => q.k === picked) || test.lines.reduce((a, b) => ((b.moved || 0) > (a.moved || 0) ? b : a)), observed = l.at.map((i) => d.observed[i]);
  const range = (v) => tr("{a} to {b}", { a: iso(fig(arrMin(v))), b: iso(fig(arrMax(v))) }), reached = l.fit <= 1.05;
  const arrows = (e, k) => { const to = test.lines[k + ({ ArrowDown: 1, ArrowUp: -1 }[e.key] || 0)]; if (!to || to === test.lines[k]) return; e.preventDefault(); setPicked(to.k); e.currentTarget.closest("tbody").querySelectorAll("button")[test.lines.indexOf(to)].focus(); };
  return (
    <div className="d3-fit">
      <div className="tl-card" data-line-test={l.name}>
        <div className="d3-map-head"><b>{hidden(l.name)}</b></div>
        <div className={l.state === "yes" ? "d3-ok" : "cp-warn"}>{l.state === "yes" ? tr("The other lines predict {l}.", { l: iso(l.name) }) : `${tr("The other lines do not predict {l}.", { l: iso(l.name) })} ${l.state === "no" ? tr("One flat value comes closer.") : tr("One flat value is about as close.")}`}</div>
        <Profile d={d} l={l} observed={observed} unit={unitOf(model)} />
        <div className="d3-keys"><span><Dot fill={OBS} line={OBS} />{tr("Observed")}</span><span><Dot fill="#fff" line={PRED} />{tr("Predicted")}</span>
          <span><svg width="20" height="6" aria-hidden="true"><path d="M0 3h20" stroke={FLAT} strokeWidth="2" strokeDasharray="6 4" /></svg>{tr("Flat value: the other lines' median, {v}", { v: iso(fig(l.flat)) })}</span></div>
        <div className="d3-four">{[[tr("Observed"), range(observed)], [tr("Predicted"), range(l.predicted)], [tr("Fit of the other lines"), <React.Fragment key="fit"><span dir="ltr">{l.fit.toFixed(2)}×</span> <span className={reached ? "d3-ok" : "d3-off"}>{reached ? tr("Reached") : tr("Not reached")}</span></React.Fragment>]].map(([k, v]) => <div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
        <div className="cp-note">{tr("Resistivity kept all {n} readings, on the hidden line too.", { n: iso(test.resistivityReadings.toLocaleString()) })}</div>
      </div>
      <div className="d3-side">
        <div className="tl-card">
          <div className="d3-list d3-test-list"><table><thead><tr>{[tr("Hidden line"), tr("Mean error"), tr("Flat value's error"), tr("Highest block moved")].map((h) => <th key={h}>{h}</th>)}</tr></thead>
            <tbody>{test.lines.map((q, k) => <tr key={q.k} aria-selected={q === l} onClick={() => setPicked(q.k)}><td><button type="button" data-btn-own="" tabIndex={q === l ? 0 : -1} onKeyDown={(e) => arrows(e, k)}>{q.name}</button></td><td dir="ltr">{fig(q.err)}</td><td dir="ltr">{fig(q.flatErr)}</td><td><span dir="ltr">{q.moved == null ? "–" : `${q.moved.toLocaleString()} m`}</span></td></tr>)}</tbody></table></div>
          <Plan d={d} lines={lines} l={l} top={test.top} />
          <div className="d3-keys"><span><Diamond fill={TOP} />{tr("Highest block: every line used")}</span><span><Diamond fill="#fff" />{hidden(l.name)}</span></div>
        </div>
        <div className="d3-test-go">{choice}{go(tr("Run again"))}</div>
        {few}{problem}
      </div>
    </div>
  );
}

const Dot = ({ fill, line }) => <svg width="11" height="11" aria-hidden="true"><circle cx="5.5" cy="5.5" r="4" fill={fill} stroke={line} strokeWidth="1.4" /></svg>;
const diamond = (x, y, fill, s = 6) => <path d={`M${x} ${y - s}l${s} ${s}l${-s} ${s}l${-s} ${-s}z`} fill={fill} stroke={fill === TOP ? "#fff" : TOP} strokeWidth="1.8" />;
const Diamond = ({ fill }) => <svg width="14" height="14" aria-hidden="true"><path d="M7 1l6 6l-6 6l-6 -6z" fill={fill} stroke={TOP} strokeWidth="1.6" /></svg>;
const ticks = (lo, hi, n) => { const s = niceStep(lo, hi, n), out = []; for (let v = Math.ceil(lo / s - 1e-9) * s; v <= hi + s * 1e-9; v += s) out.push(+v.toPrecision(12)); return out; };

function Profile({ d, l, observed, unit }) {
  const [ref, w] = useWidth(), h = 196, { axis, x, range: [x0, x1] } = alongLine(d, l.at), all = [...observed, ...l.predicted, l.flat], y0 = Math.min(0, arrMin(all)), y1 = arrMax(all) * 1.08 || 1;
  const X = (v) => 38 + ((v - x0) / (x1 - x0 || 1)) * (w - 54), Y = (v) => h - 24 - ((v - y0) / (y1 - y0)) * (h - 42);
  return (
    <div ref={ref}><svg className="d3-ground d3-test-chart" width={w} height={h} dir="ltr" role="img" aria-label={`${tr("Observed")}, ${tr("Predicted")}`}>
      {ticks(y0, y1, 4).map((v) => <g key={v}><path d={`M38 ${Y(v)}H${w - 12}`} stroke="var(--color-border)" /><text x="32" y={Y(v) + 4} textAnchor="end">{String(v).replace("-", "−")}</text></g>)}
      <text x="4" y="12">{unit}</text>
      {ticks(x0, x1, Math.max(2, Math.floor(w / 130))).map((v) => <text key={v} x={Math.min(w - 36, Math.max(36, X(v)))} y={h - 7} textAnchor="middle">{v.toLocaleString("en")} {axis ? "N" : "E"}</text>)}
      <path d={`M38 ${Y(l.flat)}H${w - 12}`} stroke={FLAT} strokeWidth="1.6" strokeDasharray="6 4" />
      {observed.map((v, i) => <circle key={i} cx={X(x[i])} cy={Y(v)} r="3" fill={OBS} fillOpacity="0.72" />)}
      {l.predicted.map((v, i) => <circle key={i} cx={X(x[i])} cy={Y(v)} r="3" fill="#fff" stroke={PRED} strokeWidth="1.4" />)}
    </svg></div>
  );
}

// the lines from above, one scale both ways: the hidden one dashed, and the highest block with every line and without it
function Plan({ d, lines, l, top }) {
  const [ref, w] = useWidth(), h = 206, drawn = lines.map((q) => ({ ...q, ...alongLine(d, q.at) })), pts = [...drawn.flatMap((q) => q.ends), ...(l.moved == null ? [] : [top, l.top])], end = (k, of) => pts.reduce((m, p) => of(m, p[k]), pts[0][k]);
  const east = drawn.filter((q) => q.axis === 0).length * 2 >= drawn.length, side = east ? Math.min(0.3 * w, 12 + 6.6 * arrMax(lines.map((q) => q.name.length))) : 20, head = east ? 16 : 28;
  const f = frameOf([end(0, Math.min), end(0, Math.max) + 1, end(1, Math.min), end(1, Math.max) + 1], w - side - 20, h - head - 16), dx = side + (w - side - 20 - f.w) / 2, dy = head + (h - head - 16 - f.h) / 2, X = (v) => dx + f.x(v), Y = (v) => dy + f.y(v);
  const at = (q) => { const p = q.axis ? q.ends.at(-1) : q.ends[0]; return [X(p[0]), Y(p[1])]; }, put = [];
  const named = [...drawn].sort((a, b) => (b.k === l.k) - (a.k === l.k)).filter((q) => { const [x, y] = at(q), wide = 6.6 * q.name.length; if (put.some(([a, b, v]) => (q.axis ? Math.abs(a - x) < (wide + v) / 2 && Math.abs(b - y) < 12 : Math.abs(b - y) < 12 && Math.abs(a - x) < Math.max(wide, v)))) return false; put.push([x, y, wide]); return true; });
  const [ax, ay, bx, by] = l.moved == null ? [] : [X(top[0]), Y(top[1]), X(l.top[0]), Y(l.top[1])], far = Math.hypot(bx - ax, by - ay), u = [(bx - ax) / far, (by - ay) / far];
  return (
    <div ref={ref}><svg className="d3-ground d3-test-chart" width={w} height={h} dir="ltr" role="img" aria-label={tr("Highest block moved")}>
      {drawn.map((q) => <path key={q.k} d={`M${q.ends.map((p) => `${X(p[0]).toFixed(1)} ${Y(p[1]).toFixed(1)}`).join("L")}`} fill="none" stroke={q.k === l.k ? PRED : OBS} strokeWidth="2.4" strokeDasharray={q.k === l.k ? "7 5" : undefined} />)}
      {named.map((q) => { const [x, y] = at(q); return <text key={q.k} x={q.axis ? x : x - 6} y={q.axis ? y - 7 : y + 4} textAnchor={q.axis ? "middle" : "end"} style={q.k === l.k ? { fontWeight: 700, fill: PRED } : undefined}>{q.name}</text>; })}
      {far > 22 && <g><path d={`M${ax + 9 * u[0]} ${ay + 9 * u[1]}L${bx - 14 * u[0]} ${by - 14 * u[1]}`} stroke={TOP} strokeWidth="1.6" /><path transform={`translate(${bx - 9 * u[0]} ${by - 9 * u[1]}) rotate(${(Math.atan2(u[1], u[0]) * 180) / Math.PI})`} d="M0 0l-8 -4v8z" fill={TOP} />
        <text x={(ax + bx) / 2 + 10} y={(ay + by) / 2 + 4} style={{ fontWeight: 700, fill: "#8a1d1d" }}>{`${l.moved.toLocaleString()} m`}</text></g>}
      {l.moved != null && <>{diamond(bx, by, "#fff", far > 12 ? 6 : 10)}{diamond(ax, ay, TOP)}</>}
    </svg></div>
  );
}
