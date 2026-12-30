// TASKS.csv #1986 step 1 — the Geophysics tab's TEM line data pane: a multi-channel time-domain EM file (SkyTEM / Aarhus Workbench *_dat.xyz,
// a Geosoft .xyz with array channels, a CSV with a column per gate) read as decays; the channels stacked along a line, the decay at a
// station with its late-time decay constant (tau), and tau at every station gridded as a map. No forward model or inversion yet (step 2).
import React, { useMemo, useRef, useState } from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Radio, Square, Upload } from "./icons.js";
import { readTemText, channelMatrix, linesOf, decayTau, tauAll, numbersIn, typedGateTimes, switchGateGroup, joinMatrices, noiseGroupFor, maskNoisy, stdKindGuess, poorFit, suggestFloor } from "../lib/temLines.js";
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { surveyGridDefaults } from "../lib/surveyGridDefaults.js";
import { idwGridToRasterInput, snappedGridExtent, uniqueName } from "../lib/idw.js";
import { reprojectXY, crsName } from "../lib/reproject.js";
import { acrossLabel, mapUnitMetres } from "../lib/metreUnits.js"; // TASKS.csv #5352
import { metresToMap } from "../lib/temGridTie.js"; // TASKS.csv #5352
import { xyOntoGrid } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { adoptImportCrs } from "../lib/adoptCrs.js"; // TASKS.csv #4966 — the project's CRS only when it is set
import { smallSel } from "../lib/sidebarStyles.js";
import { arrMin, arrMax } from "../lib/arrayStats.js"; // no Math.min / max spread (#371)
import TemInvertPanel from "./TemInvertPanel.jsx"; // TASKS.csv #3440 step 3 — the 1D inversion
import { useAskCrs, withCrs } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { useStore } from "../lib/store.jsx";
import { useKeptPane, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5477
import TemGridTie from "./TemGridTie.jsx"; // TASKS.csv #4058 — a file on a local grid asks for its tie to the map
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5351
import PaneMsg from "./PaneMsg.jsx";
import { zongeRefusal } from "../lib/zonge.js"; // TASKS.csv #4076 — Zonge files meant for another pane, said
import { unreadableFormatAdvice } from "../lib/unreadableFormats.js"; // TASKS.csv #4081 — a loop-only .tx, said
import CardPane, { Chip, titleAndSub } from "./CardPane.jsx"; // TASKS.csv #5779 — the lines as cards (steps: #4070)
import { PickBox, Squares, UnitBox } from "./tileParts.jsx";
import { MoreMenu, Segmented } from "./toolParts.jsx";
import { requestStep } from "../lib/stepRequest.js";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
// TASKS.csv #4079 — a Crone .STP is a step response (nT): the profile and decay plots stay, the decay constant and the 1D inversion (dB/dt arithmetic) are not offered, and this says why where their buttons were
// TASKS.csv #4141 — a Crone .STP's step response: neither the file (its <UNI>, <CUR>, the records' primary field) nor Crone's published notes say
// how its values are normalized (Crone's own examples show it as a share of the primary field, %TP; the reader calls it nT), and the inversion
// needs the field per unit moment: it is not inverted, and the message says why. The decay constant does not depend on the scale: offered.
const STEP_REASON = () => tr("Not inverted: no normalization in the file. Invert the .PEM.");
// early gates purple, late gates yellow (viridis anchors)
const VIR = ["#440154", "#414487", "#2a788e", "#22a884", "#7ad151", "#fde725"];
const gateColour = (k, m) => VIR[Math.round((m > 1 ? k / (m - 1) : 0) * (VIR.length - 1))];
const fmt = (v) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(3)).toLocaleString());

// the channels stacked along one line: log10 of each gate's positive readings against the distance along the line
function Profiles({ line, mat, sel, onPick }) {
  // TASKS.csv #3900 T2 — the 10 px floor: drawn in the side panel at about 0.85 of 300 units, so the labels are 12 units (10.2 px), the left margin wider
  const W = 300, H = 152, pl = 40, pb = 18, pt = 8, m = mat.m;
  const { lo, hi } = useMemo(() => {
    let a = Infinity, b = -Infinity;
    for (const i of line.idx) for (let k = 0; k < m; k++) { const v = mat.v[i * m + k]; if (v > 0) { const l = Math.log10(v); if (l < a) a = l; if (l > b) b = l; } }
    return Number.isFinite(a) ? { lo: Math.floor(a), hi: Math.ceil(b === a ? a + 1 : b) } : { lo: 0, hi: 1 };
  }, [line, mat, m]);
  const dMax = Math.max(1, line.d[line.d.length - 1]);
  const sx = (d) => pl + (d / dMax) * (W - pl - 4), sy = (l) => pt + ((hi - l) / (hi - lo)) * (H - pt - pb);
  const paths = [];
  for (let k = 0; k < m; k++) {
    let p = "", pen = false;
    line.idx.forEach((i, j) => { const v = mat.v[i * m + k]; if (v > 0) { p += `${pen ? "L" : "M"}${sx(line.d[j]).toFixed(1)},${sy(Math.log10(v)).toFixed(1)}`; pen = true; } else pen = false; });
    if (p) paths.push(<path key={k} d={p} fill="none" stroke={gateColour(k, m)} strokeWidth={1} />);
  }
  const ref = useRef(null);
  const pick = (e) => {
    const r = ref.current.getBoundingClientRect(), d = ((e.clientX - r.left) * (W / r.width) - pl) / (W - pl - 4) * dMax;
    let best = 0; for (let j = 1; j < line.d.length; j++) if (Math.abs(line.d[j] - d) < Math.abs(line.d[best] - d)) best = j;
    onPick(line.idx[best]);
  };
  const j = sel != null ? line.idx.indexOf(sel) : -1;
  const ticks = []; for (let l = lo; l <= hi; l++) ticks.push(l);
  return (
    <svg ref={ref} viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%", cursor: "crosshair", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4 }} onClick={pick} role="img" aria-label={tr("TEM channels along the line; click a station")}>
      <title>{tr("Early gates purple, late yellow. Click a station.")}</title>
      {ticks.map((l) => <g key={l}><line x1={pl} x2={W - 4} y1={sy(l)} y2={sy(l)} stroke="var(--color-border)" strokeWidth={0.5} /><text x={pl - 3} y={sy(l) + 4} fontSize={12} textAnchor="end" fill="var(--color-text-muted)">{`1e${l}`}</text></g>)}
      {paths}
      {j >= 0 && <line x1={sx(line.d[j])} x2={sx(line.d[j])} y1={pt} y2={H - pb} stroke="var(--color-text)" strokeDasharray="3 2" strokeWidth={0.8} />}
      <text x={W - 4} y={H - 4} fontSize={12} textAnchor="end" fill="var(--color-text-muted)">{acrossLabel(tr("{d} m along the line", { d: Math.round(dMax).toLocaleString() }))}</text>
    </svg>
  );
}

// one station's decay, log-log, with the fitted exponential over the gates it used
function Decay({ times, vals, fit }) {
  const W = 300, H = 126, pl = 40, pb = 18, pt = 8; // #3900: as Profiles
  const ok = times.map((t, k) => (t > 0 && vals[k] > 0 ? k : -1)).filter((k) => k >= 0);
  if (ok.length < 2) return <div style={note}>{tr("Fewer than two positive readings with a gate time.")}</div>;
  const lt = ok.map((k) => Math.log10(times[k])), lv = ok.map((k) => Math.log10(vals[k]));
  const x0 = Math.floor(arrMin(lt)), x1 = Math.ceil(arrMax(lt)), y0 = Math.floor(arrMin(lv)), y1 = Math.ceil(arrMax(lv)) || y0 + 1;
  const sx = (l) => pl + ((l - x0) / Math.max(1e-9, x1 - x0)) * (W - pl - 4), sy = (l) => pt + ((y1 - l) / Math.max(1e-9, y1 - y0)) * (H - pt - pb);
  // TASKS.csv #5885 — the unit on the first label only, and a label that would touch the one before it, or the last, left out
  const decades = Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i), wide = (t) => t.length * 5.6;
  const timeLabels = decades.map((l, i) => ({ l, text: `${Number((10 ** l).toPrecision(3))}${i ? "" : " ms"}`, anchor: i === 0 ? "start" : i === decades.length - 1 ? "end" : "middle" }))
    .map((q) => ({ ...q, from: sx(q.l) - (q.anchor === "end" ? wide(q.text) : q.anchor === "middle" ? wide(q.text) / 2 : 0) })).map((q) => ({ ...q, to: q.from + wide(q.text) }))
    .reduce((kept, q, i, all) => { const last = all[all.length - 1]; return i === 0 || q === last || (q.from > kept[kept.length - 1].to + 2 && q.to < last.from - 2) ? [...kept, q] : kept; }, []);
  let fitPath = "";
  if (fit) for (let s = 0; s <= 24; s++) { const t = times[fit.from] + (s / 24) * (times[fit.to] - times[fit.from]), v = Math.exp(fit.a - t / fit.tau); if (v > 0) fitPath += `${s ? "L" : "M"}${sx(Math.log10(t)).toFixed(1)},${sy(Math.log10(v)).toFixed(1)}`; }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ display: "block", width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4 }} role="img" aria-label={tr("The station's decay, with the fitted exponential")}>
      {Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map((l) => <text key={`y${l}`} x={pl - 3} y={sy(l) + 4} fontSize={12} textAnchor="end" fill="var(--color-text-muted)">{`1e${l}`}</text>)}
      {timeLabels.map(({ l, text, anchor }) => <text key={`x${l}`} x={sx(l)} y={H - 5} fontSize={12} textAnchor={anchor} fill="var(--color-text-muted)">{text}</text>)}{/* #3900: the end labels inside the plot */}
      {ok.map((k) => <circle key={k} cx={sx(Math.log10(times[k]))} cy={sy(Math.log10(vals[k]))} r={2.4} fill={gateColour(k, times.length)} />)}
      {fitPath && <path d={fitPath} fill="none" stroke="#b2182b" strokeWidth={1.4} />}
    </svg>
  );
}

export default function TemPane({ setLayers, updateGeophysSurvey, addRaster, addBoundary, rasters, project, setEpsg, projectIsEmpty, resultSlot = null, onClose }) {
  const { getProjectToken } = useStore(), asking = useAskCrs(project);
  const [st, save] = useKeptPane(scopeOf(getProjectToken()), "tem.pane", null); // between visits, per project (#5477)
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState(false); // TASKS.csv #5897 — gate times are being typed: at the "1" of 10.2 there is one per gate, and the card folded under the typing
  const fileRef = useRef(null);
  const data = st?.data;
  const stepResp = !!data?.stepResponse; // TASKS.csv #4079 — a Crone .STP is the step response; #4141: tau offered (scale-free), the 1D inversion not (no normalization)
  const needsTie = !!data?.localGrid && !data.placed; // TASKS.csv #4058 — a local-grid file stays off the map until it is tied
  // TASKS.csv #3441 — a two-moment file whose header states both moments' gate times can be read as ONE decay (the gates of both, by time)
  const joinable = useMemo(() => {
    if (!data) return null;
    const na = data.groups.filter((g) => !g.component && (g.role ? g.role === "data" : !g.aux)); // #3440: the decays only, not their gate times or a model; #4058: and not one station's X / Y / Z components
    if (na.length !== 2) return null;
    const ta = data.gateTimes(na[0]), tb = data.gateTimes(na[1]);
    return ta && tb ? { ga: na[0], gb: na[1], ta, tb } : null;
  }, [data]);
  const isJoin = st?.g === "join" && !!joinable;
  const joinOf = (ga, gb, ta, tb) => joinMatrices({ mat: channelMatrix(data, ga), times: ta, cols: ga.cols }, { mat: channelMatrix(data, gb), times: tb, cols: gb.cols });
  const joined = useMemo(() => (isJoin ? joinOf(joinable.ga, joinable.gb, joinable.ta, joinable.tb) : null), [isJoin, joinable, data]);
  const group = isJoin ? { prefix: `${joinable.ga.prefix} + ${joinable.gb.prefix}`, cols: joined.cols, aux: false } : data?.groups[st.g] || null;
  const mat = useMemo(() => (joined ? joined.mat : data && group ? channelMatrix(data, group) : null), [joined, data, group]);
  // the uncertainty columns of this group (of both moments, joined in the same order), for leaving the readings in the noise out of the fit
  const noiseMat = useMemo(() => {
    if (!data || !group) return null;
    if (isJoin) { const na = noiseGroupFor(data.groups, joinable.ga), nb = noiseGroupFor(data.groups, joinable.gb); return na && nb ? joinOf(na, nb, joinable.ta, joinable.tb).mat : null; }
    const n = noiseGroupFor(data.groups, group);
    return n ? channelMatrix(data, n) : null;
  }, [data, group, isJoin, joinable]);
  const stdGuess = useMemo(() => (noiseMat ? stdKindGuess(noiseMat) : "relative"), [noiseMat]); // #3440 — the USGS / Aarhus export's STD is in the data's unit
  const noiseOpts = useMemo(() => {
    const floor = Number(st?.floor) > 0 ? Number(st.floor) : null, maxUnc = st?.useStd && noiseMat ? (Number(st.maxUnc) > 0 ? Number(st.maxUnc) / 100 : 0.33) : null;
    return floor != null || maxUnc != null ? { floor, maxUnc, stdKind: st?.stdKind || stdGuess } : null;
  }, [st?.floor, st?.useStd, st?.maxUnc, st?.stdKind, noiseMat, stdGuess]);
  const prepare = (i, row) => maskNoisy(row, noiseMat ? noiseMat.v.subarray(i * noiseMat.m, i * noiseMat.m + noiseMat.m) : null, noiseOpts).values;
  const lines = useMemo(() => (data ? linesOf(data) : []), [data]);
  const times = useMemo(() => { if (joined) return joined.times; const t = typedGateTimes(st?.timesText); return group && t.length === group.cols.length ? t : null; }, [st?.timesText, group, joined]);
  const line = lines.find((l) => l.key === st?.line) || lines[0];
  const sel = st?.sel ?? line?.idx[0] ?? null;
  const vals = useMemo(() => (mat && sel != null ? Array.from(mat.v.subarray(sel * mat.m, sel * mat.m + mat.m)) : null), [mat, sel]);
  const masked = useMemo(() => (noiseOpts && vals ? maskNoisy(vals, noiseMat ? noiseMat.v.subarray(sel * noiseMat.m, sel * noiseMat.m + noiseMat.m) : null, noiseOpts) : null), [noiseOpts, vals, noiseMat, sel]);
  const fit = useMemo(() => (times && vals ? decayTau(times, masked ? masked.values : vals) : null), [times, vals, masked]); // #4141: a step response too (an exponential decay has one tau in B and dB/dt)
  // TASKS.csv #5884 — every station's fit, for the map and for how many are poor; and a noise floor to offer, never set by itself (decays only)
  const taus = useMemo(() => (times && mat ? tauAll(mat, times, noiseOpts ? { prepare } : undefined) : null), [times, mat, noiseOpts, noiseMat]); // #3441
  const decays = !!data && (isJoin || group.role === "data" || (!group.role && !group.aux));
  const offer = useMemo(() => (mat && decays ? suggestFloor(mat) : null), [mat, decays]);
  const offered = offer?.floor ? String(Number(offer.floor.toPrecision(2))) : null;

  const open = async (file) => {
    if (!file) return;
    const ask = asking();
    setBusy(true); setMsg({ info: true, text: tr("Reading {name}…", { name: file.name }) });
    await new Promise((r) => setTimeout(r, 0));
    try {
      const text = await file.text();
      { const no = zongeRefusal(text, file.name, "tem"); if (no) { setMsg({ info: false, text: no }); return; } } // TASKS.csv #4076 — a Zonge file for another pane, a raw / .chn / .mde / .zdb: named
      { const no = unreadableFormatAdvice(file.name); if (no) { setMsg({ info: false, text: no }); return; } } // TASKS.csv #4081 — a loop-only .tx: named
      const d = readTemText(text, file.name);
      if (d.localGrid && project?.crsSet === false && project?.localGrid) d.placed = "project"; // #4058 — a local-grid project takes a local-grid file as it is
      // positions into the project CRS: a Workbench file's own EPSG; a Geosoft .xyz or CSV's X / Y are taken as the project's
      const crs = await adoptImportCrs({ project, projectIsEmpty, declaredEpsg: d.epsg, fileName: file.name }); // #4966 — never the placeholder
      if (!crs) { setMsg(null); return; } // #5436 taken down
      const { adopted, target } = crs;
      if (adopted) setEpsg(adopted);
      const onto = await xyOntoGrid(project, d.x, d.y, d.epsg); // #5304
      if (onto) onto.xy.forEach(([x, y], i) => { d.x[i] = x; d.y[i] = y; });
      else if (d.epsg && target && Number(d.epsg) !== Number(target)) {
        for (let i = 0; i < d.n; i++) { const q = reprojectXY(d.x[i], d.y[i], d.epsg, target); d.x[i] = q ? q.x : NaN; d.y[i] = q ? q.y : NaN; }
      }
      const chosen = d.epsg || d.localGrid ? null : await ask(file.name, Array.from(d.x, (x, i) => ({ x, y: d.y[i] }))); // #6051 — a local-grid file waits for its tie (#4058)
      if (chosen === undefined) { setMsg(null); return; }
      metresToMap(d, mapUnitMetres(withCrs(project, chosen))); // #5352 — a Crone file's metres, in a project in feet
      const g = 0, t = d.gateTimes(d.groups[g]);
      const L = linesOf(d);
      const posNote = onto ? onto.note.trim() /* #5304 */ : d.epsg ? (target && Number(d.epsg) !== Number(target) ? tr("Positions reprojected from EPSG:{a} to the project's {crs}.", { a: d.epsg, crs: `${crsName(target) || "?"} (EPSG:${target})` }) : "") : tr("Positions from the file's {x} / {y}, taken as the project's coordinates: the file does not say its coordinate system.", { x: d.xCol, y: d.yCol });
      save({ data: d, g, timesText: t ? t.join(" ") : "", line: L[0]?.key, sel: null, posNote }); setTyped(false);
      const more = [ // #5779 — the stations, lines, channels and gate times stand on the File card
        t ? "" : tr("No gate times in the file: type them below."),
        ...(d.notes || []), // #4063
        d.components?.length > 1 ? tr("Components {c}: {first} first; the others are kept.", { c: d.components.join(", "), first: d.components[0] }) : "", // #4058
        onto || !d.epsg ? posNote : "", // #5898 — on a mine grid too: the File card is folded
      ].filter(Boolean);
      setMsg(more.length ? { info: true, text: more.join(" ") } : null);
    } catch (err) { setMsg(describeError(runFailure(tr("Couldn't read {f}.", { f: file.name }), err))); }
    finally { setBusy(false); } // #5916 — on every way out: Open stayed off, the message on "Reading …"
  };

  // tau at every station: a point survey '<file> · tau' (TEM: decay constant, ms) and its grid, inverse distance with the line spacing's blanking
  const mapTau = () => {
    if (!times || !mat) return;
    const { tau, poor } = taus, left = st.leavePoor ? taus.poorCount : 0, fitted = taus.fitted - left; // left: #5884 — the poor fits, only when asked
    const name = `${data.name} · tau`;
    const pts = [];
    for (let i = 0; i < data.n; i++) if (Number.isFinite(tau[i]) && !(left && poor[i]) && Number.isFinite(data.x[i]) && Number.isFinite(data.y[i])) pts.push({ x: data.x[i], y: data.y[i], z: data.z && Number.isFinite(data.z[i]) ? data.z[i] : null, value: +tau[i].toPrecision(5), line: data.line[i], _src: name });
    if (pts.length < 3) { setMsg({ text: tr("Decay constant at {n} station(s) only: too few to map.", { n: fitted }) }); return; }
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...pts] }));
    updateGeophysSurvey(name, { method: "em_tau", units: SURVEY_METHODS.em_tau.units });
    const gd = surveyGridDefaults(pts);
    let xmin = Infinity, ymin = Infinity, xmax = -Infinity, ymax = -Infinity;
    for (const p of pts) { if (p.x < xmin) xmin = p.x; if (p.x > xmax) xmax = p.x; if (p.y < ymin) ymin = p.y; if (p.y > ymax) ymax = p.y; }
    const cell = gd?.cell || 25, blank = gd ? gd.distance : Infinity;
    const box = snappedGridExtent({ xmin, ymin, xmax, ymax }, cell);
    const gName = uniqueName(`${data.name} tau (ms) IDW ${cell} m, blanked > ${Math.round(blank)} m`, (rasters || []).map((r) => r.name));
    const r = idwGridToRasterInput(pts, { ...box, cellSize: cell, power: 2, stretch: "p2-98", maxDistance: blank, name: gName });
    const { floor = null, maxUnc = null, stdKind } = noiseOpts || {}; // #5884 — the readings kept out of the fits change tau: in the record
    const leftOut = { ...(floor != null ? { noiseFloor: floor, noiseFloorUnits: data.units || "as in the file" } : { noiseFloor: "none" }), ...(maxUnc != null ? { maxUncertainty: maxUnc, uncertaintyColumns: stdKind } : {}) };
    addRaster({ ...r, provenance: { tool: "TEM decay constant (late-time exponential fit) gridded by IDW", survey: data.name, channels: group.prefix, gatesMs: times, points: pts.length, ...leftOut, ...(left ? { poorFitsLeftOut: left } : {}), cellM: cell, power: 2, blankingM: Math.round(blank), blankingBasis: gd ? `the median ${gd.basis} (${gd.spacing.toFixed(1)} m)` : "none" }, surveyMethod: "em_tau", units: "ms" });
    setMsg({ info: true, text: [tr("Decay constant at {f} of {n} stations: point survey \"{name}\", grid \"{grid}\" (Rasters).", { f: fitted.toLocaleString(), n: data.n.toLocaleString(), name, grid: gName }), left && tr("Poor fits left out: {n}.", { n: left.toLocaleString() })].filter(Boolean).join(" ") });
  };
  // one gate's readings as a point survey (TEM: dB/dt, one channel)
  const addGate = (k) => {
    const name = `${data.name} · ${group.cols[k]}`;
    const pts = [];
    for (let i = 0; i < data.n; i++) { const v = mat.v[i * mat.m + k]; if (Number.isFinite(v) && Number.isFinite(data.x[i]) && Number.isFinite(data.y[i])) pts.push({ x: data.x[i], y: data.y[i], z: data.z && Number.isFinite(data.z[i]) ? data.z[i] : null, value: v, line: data.line[i], _src: name }); }
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...pts] }));
    updateGeophysSurvey(name, { method: "em_dbdt", units: SURVEY_METHODS.em_dbdt.units });
    setMsg({ info: true, text: tr("Added gate {k} ({col}) as the point survey \"{name}\" ({n} stations): Point survey can grid it.", { k: k + 1, col: group.cols[k], name, n: pts.length.toLocaleString() }) });
  };

  const canInvert = decays && !needsTie;
  const tab = canInvert && st?.tab === "invert" ? "invert" : "decays";
  const span = times?.length ? `${fmt(times[0])}–${fmt(times[times.length - 1])} ms` : "";
  const plain = data?.groups.every((g) => !g.aux && (!g.role || g.role === "data") && g.prefix.length < 9) && data.groups.length > 1 && data.groups.length < 4 && !joinable; // short names, all of them decays: buttons
  const pickGroup = (v) => save(v === "join" ? { ...st, g: "join" } : switchGateGroup(st, data, Number(v)));
  const gatesOf = (g) => tr("{name} ({m} gates)", { name: g.prefix, m: g.cols.length });
  const paneName = tr("TEM line data");
  const openButton = <button className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginBottom: 0 }} type="button" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={14} />{" "}{tr("Open TEM line data…")}</button>;
  const drawLoop = () => addBoundary({ name: tr("Loop: {name}", { name: data.name }), polylines: [data.loop.map((p) => ({ x: p.x, y: p.y }))], closedFlags: [true], elevation: Math.round(data.loop.reduce((s, p) => s + p.z, 0) / data.loop.length) }); // TASKS.csv #4079 — a surface PEM file's transmitter loop as a boundary line in 3D

  const fileCard = (<>
      <input ref={fileRef} type="file" accept=".xyz,.csv,.txt,.dat,.tem,.pem,.stp,.amr" style={{ display: "none" }} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; open(f); }} aria-label={tr("TEM line data file")} />
      {!data && openButton}
        {data && (<>
        <div className="cp-chips"><Chip>{tr("{n} stations", { n: data.n.toLocaleString() })}</Chip><Chip>{lines.length === 1 ? tr("1 line") : tr("{n} lines", { n: lines.length })}</Chip>{data.source && <Chip>{data.source}</Chip>}</div>
        <TemGridTie data={data} onTied={() => save({ ...st, data: { ...data } })} />{/* #4058 */}
        {plain
          ? <Segmented label={tr("Channels")} fill options={data.groups.map((g, i) => [i, g.prefix, gatesOf(g)])} value={st.g} onChange={pickGroup} />
          : <PickBox label={tr("Channels")} name={tr("TEM channel group")} value={String(st.g)} onChange={pickGroup}
              options={[...data.groups.map((g, i) => [String(i), gatesOf(g) + (g.aux ? ` — ${tr("uncertainty")}` : g.role === "time" ? ` — ${tr("gate times")}` : g.role === "model" ? ` — ${tr("model")}` : "")]), ...(joinable ? [["join", tr("Both moments joined ({m} gates)", { m: joinable.ta.length + joinable.tb.length })]] : [])]} />}{/* #3441 */}
        {isJoin ? <div className="cp-note">{tr("Both moments' gate times, sorted: {a}–{b} ms.", { a: fmt(times[0]), b: fmt(times[times.length - 1]) })}</div> : <>
          <label className="tl-field" data-need="times"><span>{tr("Gate times (ms), one per gate")}</span><div className="tl-box" dir="ltr"><input type="text" value={st.timesText} onChange={(e) => { setTyped(true); save({ ...st, timesText: e.target.value }); }} placeholder={tr("{m} times, e.g. 0.01 0.02 0.04 …", { m: group.cols.length })} aria-label={tr("Gate times in milliseconds")} /></div></label>
          {!times && <div className="cp-warn">{tr("{have} of {m} gate times: tau needs one per gate.", { have: numbersIn(st.timesText).length, m: group.cols.length })}</div>}
        </>}
        {/* TASKS.csv #3441 — readings in the noise left out of the decay-constant fit */}
        <div className="mp-beside mp-beside--end" style={{ flexWrap: "wrap" }}><UnitBox label={tr("Noise floor")} aria-label={tr("Smaller readings are left out of the fit (data units)")} title={tr("Smaller readings are left out of the fit (data units)")} min={0} value={st.floor ?? ""} placeholder={tr("none")} onChange={(v) => save({ ...st, floor: (v == null ? "" : String(v)) })} />
          {offered && <button className="gs-btn gs-btn--sm" type="button" disabled={Number(st.floor) === Number(offered)} onClick={() => save({ ...st, floor: offered })}>{tr("Suggested: {v}", { v: [offered, data.units].filter(Boolean).join(" ") })}</button>}</div>{/* #5884 */}
        {offer && !offered && <div className="cp-note">{offer.few ? tr("No floor suggested: too few gates.") : tr("No floor suggested: only {n} of {m} decays ending in noise.", { n: offer.noisy.toLocaleString(), m: offer.of.toLocaleString() })}</div>}
        {noiseMat && (<>
          <label className="cp-tick"><input type="checkbox" checked={!!st.useStd} onChange={(e) => save({ ...st, useStd: e.target.checked })} /><span>{tr("Leave out readings with an uncertainty over")}</span></label>
          <div className="tl-two" style={{ gridTemplateColumns: "minmax(0, 1fr) minmax(0, 2.2fr)" }}>
            <div className="tl-box" dir="ltr"><NumberInput allowEmpty min={1} max={1000} step={1} value={st.maxUnc ?? 33} onChange={(v) => save({ ...st, maxUnc: (v == null ? "" : String(v)) })} aria-label={tr("Largest uncertainty kept, in per cent")} /><i>%</i></div>
            <select value={st.stdKind || stdGuess} onChange={(e) => save({ ...st, stdKind: e.target.value })} style={{ ...smallSel, width: "100%" }} aria-label={tr("What the uncertainty columns hold")}>
              <option value="relative">{tr("STD is a fraction of the reading")}</option><option value="absolute">{tr("STD is in the data's units")}</option>
            </select>
          </div>
        </>)}
        {st.posNote && <div className="cp-note">{st.posNote}</div>}
        {data.loop && addBoundary && !data.localGrid
          ? <Squares items={[{ id: "open", Icon: Upload, label: tr("Open…"), title: tr("Open TEM line data…"), disabled: busy, onClick: () => fileRef.current?.click() }, { id: "loop", Icon: Square, label: tr("Loop"), title: tr("Draw the loop"), onClick: drawLoop }]} />
          : openButton}
        </>)}
  </>);

  const poorLine = !taus?.poorCount ? null : taus.poorCount === 1 ? tr("1 of {m} stations fits poorly", { m: taus.fitted.toLocaleString() }) : tr("{n} of {m} stations fit poorly", { n: taus.poorCount.toLocaleString(), m: taus.fitted.toLocaleString() }); // #5884 — on the folded card too: the floor is set with it folded
  const tauLine = fit ? `${fmt(fit.tau)} ms` : "–";
  const decaysCard = data && (<>
        {lines.length > 1 && <div className="cp-inline"><PickBox label={tr("Line")} name={tr("TEM line")} value={String(line?.key ?? "")} onChange={(v) => save({ ...st, line: lines.find((l) => String(l.key) === v)?.key, sel: null })} options={lines.map((l) => [String(l.key), `${l.key} (${l.idx.length})`])} /></div>}
        {line && mat && <Profiles line={line} mat={mat} sel={sel} onPick={(i) => save({ ...st, sel: i })} />}
        {sel != null && vals && (<>
          <div style={{ fontSize: "var(--font-size-sm)" }}><b>{tr("Station {n}", { n: sel + 1 })}</b> · <bdi dir="ltr">{fmt(data.x[sel])} E, {fmt(data.y[sel])} N</bdi></div>
          {times ? <Decay times={times} vals={vals} fit={fit} /> : <div className="cp-note">{tr("Type the gate times to draw the decay.")}</div>}
          {times && <div className="cp-tau">{fit
            ? <><div className="tl-line"><span>{tr("Decay constant (tau)")}</span><b>{tauLine}</b></div><div className="cp-note">{tr("gates {a}–{b} · {t0}–{t1} ms · r² {r2}", { a: fit.from + 1, b: fit.to + 1, t0: fmt(times[fit.from]), t1: fmt(times[fit.to]), r2: fit.r2.toFixed(3) })}</div>{poorFit(fit) && <div className="cp-warn">{tr("Poor fit: ± {p} % from the scatter alone. The true error can be far larger.", { p: fmt(fit.unc * 100) })}</div>}</>
            : <div className="cp-warn">{tr("No tau: fewer than three positive late readings that fall.")}</div>}{masked?.dropped ? <div className="cp-note">{tr("{n} reading(s) in the noise were left out.", { n: masked.dropped })}</div> : null}</div>}
        </>)}
        {poorLine && <div role="group" aria-labelledby="tem-poor"><div id="tem-poor" className="cp-warn">{poorLine}</div>
          <label className="cp-tick" style={{ marginTop: 4 }}><input type="checkbox" checked={!!st.leavePoor} onChange={(e) => save({ ...st, leavePoor: e.target.checked })} /><span>{tr("Leave them out")}</span></label></div>}{/* #5884 */}
  </>);
  const oneGate = data && (
    <MoreMenu title={tr("More")} fit end>
      <label className="tl-field" style={{ maxWidth: 210 }}><span>{tr("Add one gate as a point survey…")}</span>
          <select value={st.gate ?? ""} onChange={(e) => save({ ...st, gate: e.target.value === "" ? null : Number(e.target.value) })} style={smallSel} aria-label={tr("Gate to add as a point survey")}>
            <option value="">{tr("Choose…")}</option>
            {group.cols.map((c, k) => <option key={c} value={k}>{times ? tr("Gate {k} ({t} ms)", { k: k + 1, t: fmt(times[k]) }) : tr("Gate {k}", { k: k + 1 })}</option>)}
          </select></label>
          <button className="gs-btn gs-btn--sm" type="button" disabled={st.gate == null || needsTie} onClick={() => addGate(st.gate)}>{tr("Add")}</button>
    </MoreMenu>);

  return (
    <div>
      <TaskPaneHeader {...titleAndSub(tr("TEM line data (multi-channel)"))} helpId="tem-lines" icon={Radio} tone="data" onClose={onClose} />
      {/* TASKS.csv #5779 (group 8, Matt's yes of 2026-12-27) — cards: the file (its channels, gate times and noise; folded once the decays can be drawn), then two
          tabs: Decays (a line's profiles, a station's decay; Map the decay constant the gold primary) and the 1D inversion (its own run gold). */}
      <CardPane key={data ? data.name : ""} id="tem" label={paneName} one
        message={msg ? (msg.level ? <PaneMsg msg={msg} /> : { text: msg.text, level: msg.info ? "info" : "warn" }) : null}
        steps={[
          { key: "data", label: tr("File"), name: data?.name, head: !!data, open: !data || !times || needsTie || typed, sum: data && [tr("{n} stations", { n: data.n.toLocaleString() }), group.prefix, span].filter(Boolean).join(" · "), body: fileCard },
          data && { key: "decays", label: tab === "decays" ? tr("Decays") : tr("1D inversion"), head: false, plain: tab === "invert" && !stepResp, sum: tab === "decays" ? [line?.key, fit && `tau ${tauLine}`, poorLine].filter(Boolean).join(" · ") : null,
            before: canInvert && <Segmented again /* #5915 */ label={null} name={paneName} fill options={[["decays", tr("Decays")], ["invert", tr("1D inversion")]]} value={tab} onChange={(v) => { save({ ...st, tab: v }); requestStep("tem", "decays"); /* its card opens, the file's folds */ }} />,
            body: (<>
              <div className="cp-body" hidden={tab !== "decays"}>{decaysCard}</div>
              {canInvert && <div className="cp-body" hidden={tab !== "invert"}>{stepResp ? <div role="note" style={note}>{STEP_REASON()}</div> : (<>
          <TemInvertPanel /* TASKS.csv #3501 — keyed by the file and its channel set: switching from one moment to both joined remounts the
              panel (its state holds a waveform per moment; reused for two moments it read the second's as undefined and closed the tab) */ key={`${data.name}|${isJoin ? `${joinable.ga.prefix}+${joinable.gb.prefix}` : group.prefix}`} data={data} groups={isJoin ? [joinable.ga, joinable.gb] : [group]} timesOf={(g) => (isJoin ? (g === joinable.ga ? joinable.ta : joinable.tb) : times)} line={line} setLayers={setLayers} updateGeophysSurvey={updateGeophysSurvey} resultSlot={resultSlot} shown={tab === "invert"} />
          </>)}</div>}
            </>) },
        ].filter(Boolean)}
        action={data && tab === "decays" ? { label: tr("Map the decay constant"), onClick: mapTau, disabled: !times || needsTie, title: needsTie ? tr("Tie the grid first.") : times ? undefined : tr("Type the gate times first"), beside: oneGate } : null} />
    </div>
  );
}
