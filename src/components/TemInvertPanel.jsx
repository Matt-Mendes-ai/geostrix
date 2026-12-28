// TASKS.csv #3440 (step 3 of 3) — TEM line data's 1D inversion: the system (an airborne loop as a dipole with its receiver offset, or a ground
// central loop), each moment's waveform from an approximate preset, the two things a file rarely says (when its gate times start, its data's
// unit) guessed with their reasons, the job (python-sidecar/app/geophys/tem1d.py) with progress, an estimate of the time left and a Cancel that
// keeps the stations already finished, 'every Nth station' for a first look, and the result: conductivity against depth along the line, a
// station's data against its model's response, the models in 3D.
import React, { useMemo, useRef, useState } from "react";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import CardPane, { FoldCard } from "./CardPane.jsx"; // TASKS.csv #5779 (group 14, Matt's yes of 2026-12-27) — cards in the panel, the section and the fit in the main area
import { PickBox, UnitBox, PanelFigures } from "./tileParts.jsx";
import InResultArea from "./InResultArea.jsx";
import { Play } from "./icons.js";
import { PlotBox, Power, ColourScale, Stepper, Key, decades, niceTicks, fmt, INK, GRID, FRAME, TEXT } from "./emPlots.jsx";
import { acrossLabel } from "../lib/metreUnits.js";
import { channelMatrix, noiseGroupFor, stdKindGuess } from "../lib/temLines.js";
import { WAVEFORM_PRESETS, waveformFrom, parseWaveformTable, parseFilters, timeZeroGuess, unitGuess, heightColumn, rxColumn, tiltColumns, buildTemRequest, widthsProblem, airHeight, modelsCsv, mergePartials, partialResult, layerThicknesses, parsePriorTable, fileSystemGuess, isBUnit } from "../lib/temInvert.js"; // fileSystemGuess, isBUnit: TASKS.csv #4132
import { modelPoints } from "../lib/fdem.js";
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { saveFile } from "../lib/desktop.js";
import { runTem1dJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { smallSel } from "../lib/sidebarStyles.js";
import { arrMin, arrMax, median } from "../lib/arrayStats.js";
import { sectionColourRange } from "../lib/emSection.js";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #4132 — the project terrain, for stations the file gives no elevation
import { terrainElevationAt } from "../lib/inversion.js";
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure, lockedSave, saveError } from "../lib/describeError.js"; // TASKS.csv #5351
import { useStopped } from "./StoppedWhy.jsx";
import { useKeptPane, keptRef, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5477, #5476
import { noJob, landed } from "../lib/projectJobs.js"; // TASKS.csv #5477

const area = { ...smallSel, width: "100%", fontFamily: "var(--font-mono, monospace)", fontSize: "var(--font-size-xs)", boxSizing: "border-box" };
// conductive red, resistive blue (as FDEM 1D's section)
const RAMP = ["#2166ac", "#67a9cf", "#d1e5f0", "#fddbc7", "#ef8a62", "#b2182b"];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampRgb(t) {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(u)), f = u - i;
  const a = hex(RAMP[i]), b = hex(RAMP[i + 1]);
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}
const sci = (v) => (v == null || !Number.isFinite(v) ? "–" : v.toExponential(1));
const EVERY = [1, 2, 5, 10, 20];
// TASKS.csv #3486 — the neighbour tie, as FDEM 1D's (FdemPane TIES): the engine's second pass pulls each station toward its neighbours' models
const TIES = [{ v: 0, label: "None: each sounding alone" }, { v: 0.3, label: "Weak" }, { v: 1, label: "Medium" }, { v: 3, label: "Strong" }];

// conductivity against depth for the line's stations that have a model, the depth of investigation dashed
// TASKS.csv #5779 — two reasons to draw a layer faint: more uncertain than the chosen threshold (0.25, the palest), or its top at or below the depth of investigation (0.45, as FDEM 1D's
// section). A layer with both takes the palest, once.
export const layerAlpha = ({ sd, fadeSd, top, doi }) => (fadeSd > 0 && Number.isFinite(sd) && sd > fadeSd ? 0.25 : Number.isFinite(doi) && top >= doi ? 0.45 : 1);
function Section({ stations, result, bottom, onPick, sel, fadeSd = 0, width: W, height: H }) {
  const pl = 42, pb = 22, pt = 6, pr = 8;
  const ref = useRef(null);
  const tops = useMemo(() => { const t = [0]; for (const d of result.thick) t.push(t[t.length - 1] + d); return t; }, [result.thick]);
  const withM = stations.filter((s) => result.condMs[s.j]);
  const { lo, hi } = sectionColourRange(result, withM.map((s) => s.j)); // #5604
  const d0 = withM.length ? withM[0].d : 0, d1 = withM.length ? Math.max(d0 + 1, withM[withM.length - 1].d) : 1;
  const sx = (d) => pl + ((d - d0) / (d1 - d0)) * (W - pl - pr), sy = (z) => pt + (z / bottom) * (H - pt - pb);
  React.useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d"), px = Math.max(1, window.devicePixelRatio || 1);
    c.width = Math.round(W * px); c.height = Math.round(H * px); ctx.setTransform(px, 0, 0, px, 0, 0); ctx.clearRect(0, 0, W, H);
    withM.forEach((s, k) => {
      const xa = k ? (sx(withM[k - 1].d) + sx(s.d)) / 2 : sx(s.d) - 2, xb = k < withM.length - 1 ? (sx(s.d) + sx(withM[k + 1].d)) / 2 : sx(s.d) + 2;
      result.condMs[s.j].forEach((v, i) => {
        if (!(v > 0)) return;
        const z0 = tops[i], z1 = i < tops.length - 1 ? tops[i + 1] : bottom;
        if (z0 >= bottom) return;
        const [r, g, b] = rampRgb((Math.log10(v) - lo) / Math.max(1e-9, hi - lo));
        // TASKS.csv #3647 — a layer whose posterior sd (decades, linearised) is over the chosen threshold is drawn faint
        const sd = result.sdLog?.[s.j]?.[i];
        ctx.globalAlpha = layerAlpha({ sd, fadeSd, top: z0, doi: result.doi[s.j] });
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(xa, sy(z0), Math.max(1, xb - xa), Math.max(1, sy(Math.min(z1, bottom)) - sy(z0)));
      });
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#222"; ctx.lineWidth = 1.4; ctx.setLineDash([5, 3]); ctx.beginPath();
    withM.forEach((s, k) => { const z = result.doi[s.j]; if (Number.isFinite(z)) { if (k) ctx.lineTo(sx(s.d), sy(Math.min(z, bottom))); else ctx.moveTo(sx(s.d), sy(Math.min(z, bottom))); } });
    ctx.stroke(); ctx.setLineDash([]);
  });
  const pick = (e) => {
    const r = ref.current.getBoundingClientRect(), d = (e.clientX - r.left - pl) / (W - pl - pr) * (d1 - d0) + d0;
    let best = null; for (const s of withM) if (!best || Math.abs(s.d - d) < Math.abs(best.d - d)) best = s;
    if (best) onPick(best.j);
  };
  const s = withM.find((x) => x.j === sel);
  return (
    <div>
      <canvas ref={ref} onClick={pick} style={{ width: W, height: H, cursor: "crosshair" }} role="img" aria-label={tr("The TEM models along the line: conductivity against depth, the depth of investigation dashed")} />
      <svg width={W} height={H} style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
        <text x={0} y={14} fontSize={TEXT} fill={INK}>m</text>
        {niceTicks(0, bottom, Math.max(2, Math.floor((H - pt - pb) / 28))).map((z) => <text key={z} x={pl - 5} y={sy(z) + 4} fontSize={TEXT} textAnchor="end" fill={INK}>{z}</text>)}
        {s && <line x1={sx(s.d)} x2={sx(s.d)} y1={pt} y2={H - pb} stroke="var(--color-text)" strokeDasharray="2 2" />}
        <rect x={pl} y={pt} width={W - pl - pr} height={H - pt - pb} fill="none" stroke={FRAME} />
        <text x={pl} y={H - 6} fontSize={TEXT} fill={INK}>{Math.round(d0).toLocaleString()}</text>
        <text x={W - pr} y={H - 6} fontSize={TEXT} textAnchor="end" fill={INK}>{acrossLabel(tr("{d} m along the line", { d: Math.round(d1).toLocaleString() }))}</text>
      </svg>
    </div>
  );
}

// a station's readings (dots), its model's response (line) and the noise level the run was given (dashed), every moment, log-log
export function Fit({ times, obs, pred, noise, width: W, height: H }) {
  const pl = 46, pb = 36, pt = 6, pr = 12;
  const pts = times.map((t, k) => ({ t, o: obs[k], p: pred[k], n: noise?.[k] })).filter((q) => q.t > 0).sort((a, b) => a.t - b.t);
  const vals = pts.flatMap((q) => [q.o, q.p, q.n]).filter((v) => v > 0).map(Math.log10);
  if (pts.length < 2 || !vals.length) return null;
  const lt = pts.map((q) => Math.log10(q.t)), x0 = arrMin(lt) - 0.06, x1 = Math.max(arrMax(lt), x0 + 0.5) + 0.06, y0 = Math.floor(arrMin(vals)), y1 = Math.max(y0 + 1, Math.ceil(arrMax(vals)));
  const sx = (t) => pl + ((Math.log10(t) - x0) / (x1 - x0)) * (W - pl - pr), sy = (v) => pt + ((y1 - Math.log10(v)) / (y1 - y0)) * (H - pt - pb);
  const path = (of) => { let d = "", pen = false; for (const q of pts) { if (q[of] > 0) { d += `${pen ? "L" : "M"}${sx(q.t).toFixed(1)},${sy(q[of]).toFixed(1)}`; pen = true; } else pen = false; } return d; };
  return (
    <svg width={W} height={H} role="img" aria-label={tr("The station's readings (dots) and its model's response (line)")}>
      {decades(y0, y1, H - pt - pb).map(({ l, said }) => <g key={`y${l}`}><line x1={pl} x2={W - pr} y1={sy(10 ** l)} y2={sy(10 ** l)} stroke={GRID} />{said && <Power l={l} x={pl - 5} y={sy(10 ** l) + 4} textAnchor="end" />}</g>)}
      {decades(Math.ceil(x0), Math.floor(x1), W - pl - pr, 40).map(({ l, said }) => <g key={`x${l}`}><line x1={sx(10 ** l)} x2={sx(10 ** l)} y1={pt} y2={H - pb} stroke={GRID} />{said && <Power l={l} x={sx(10 ** l)} y={H - pb + 15} textAnchor="middle" />}</g>)}
      <text x={(pl + W - pr) / 2} y={H - 4} fontSize={TEXT} textAnchor="middle" fill={INK}>ms</text>
      <path data-line="model" d={path("p")} fill="none" stroke={MODEL} strokeWidth={2} />
      {noise && <path data-line="noise" d={path("n")} fill="none" stroke={NOISE} strokeWidth={1.5} strokeDasharray="5 4" />}
      {pts.map((q, k) => (q.o > 0 ? <circle key={k} cx={sx(q.t)} cy={sy(q.o)} r={3} fill={READING} /> : null))}
      <rect x={pl} y={pt} width={W - pl - pr} height={H - pt - pb} fill="none" stroke={FRAME} />
    </svg>
  );
}
const MODEL = "#b2182b", NOISE = "#8b95a1", READING = "#333";

export default function TemInvertPanel({ data, groups, timesOf, line, setLayers, updateGeophysSurvey, resultSlot = null, shown = true }) {
  // groups: the channel set(s) to invert (one, or two joined); timesOf(group) -> the file's gate times (ms) or null
  const key = `${data.name}|${groups.map((g) => g.prefix).join("+")}`;
  const mats = useMemo(() => groups.map((g) => channelMatrix(data, g)), [data, groups]);
  const noiseMats = useMemo(() => groups.map((g) => { const n = noiseGroupFor(data.groups, g); return n ? channelMatrix(data, n) : null; }), [data, groups]);
  // TASKS.csv #4142 — a receiver file's NOISE per station (Maxwell / SMARTem), each reading's uncertainty floor by default
  const floors = useMemo(() => groups.map((g) => (data.noiseFloor ? data.noiseFloor(g) : null)), [data, groups]);
  const hasFloor = !noiseMats.every(Boolean) && floors.some(Boolean);
  const tz = useMemo(() => timeZeroGuess(data, groups[0]), [data, groups]);
  const ug = useMemo(() => unitGuess(mats[0]), [mats]);
  const hc = useMemo(() => heightColumn(data.columns), [data]);
  const rxc = useMemo(() => rxColumn(data.columns), [data]);
  const tiltc = useMemo(() => tiltColumns(data.columns), [data]); // #3502
  const stdGuess = useMemo(() => (noiseMats[0] ? stdKindGuess(noiseMats[0]) : "relative"), [noiseMats]);
  // TASKS.csv #4132 — the system from the file: a receiver file (Maxwell, Crone, SMARTem) is a ground loop on the ground (it was given 30 m and
  // the airborne high moment's waveform), its header's loop area, on-time, ramp-off and base frequency, and a B-field file read as B
  const fsg = useMemo(() => fileSystemGuess(data), [data]);
  const loopA = fsg.loopR ? Math.round(fsg.loopR * 10) / 10 : null; // #4079 — a surface PEM file's loop: the ground central loop of its own size
  const { terrain, getProjectToken, startProjectJob } = useStore();
  const fresh = () => ({
    key, geom: fsg.ground ? "loop" : "vmd", r: 13, a: loopA || 20, area: 314, h: fsg.ground ? 0 : 30, rz: 0, rzCol: rxc && hc ? rxc : "", filters: "", coil2: true, lateral: 0, useTilt: !!(tiltc.pitch || tiltc.roll), heightsCol: hc || "", timeZero: tz.zero, unit: fsg.unit || ug.unit, useStd: noiseMats.every(Boolean), stdKind: stdGuess, errRel: 5, every: 1,
    layers: { n: 20, first: 3, bottom: 300 },
    priorText: "", freeH: false, hSd: 1, freeRz: false, rzSd: 0.5, // TASKS.csv #1987 (1 m: on the USGS SkyTEM file 3 m let the height take up a 4 m bias)
    wave: groups.map((g, k) => {
      const p = fsg.ground ? "ground" : groups.length > 1 ? (k === 0 ? "airLow" : "airHigh") : "airHigh";
      return { preset: p, onMs: (fsg.ground && fsg.onMs) || WAVEFORM_PRESETS[p].onMs, rampUs: fsg.ground && fsg.rampUs != null ? fsg.rampUs : WAVEFORM_PRESETS[p].rampUs, table: "", baseFreq: fsg.ground && fsg.baseFreq ? String(fsg.baseFreq) : "", shiftUs: "", frontUs: "", widthsUs: "" };
    }),
    result: null, pick: null, sel: null,
  });
  const [kept, save] = useKeptPane(scopeOf(getProjectToken()), "tem.invert", null); // between visits, per project (#5477)
  const [initial] = useState(fresh);
  const st = kept?.key === key ? kept : initial;
  const scope = scopeOf(getProjectToken()); // #5476 — a run, its progress and how it ended stay with the project, not with this mounting
  const [busy, setBusy] = useKeptPane(scope, "tem.busy", null);
  const [told, setTold] = useKeptPane(scope, "tem.msg", null), msg = told?.key === key ? told.msg : null, setMsg = (m) => setTold(m && { key, msg: m });
  const [priorOpen, setPriorOpen] = useState(!!(st.priorText || st.freeH || st.freeRz));
  const ctl = keptRef(scope, "tem.abort");
  const times = groups.map((g) => timesOf(g));
  const ready = times.every(Boolean);

  // TASKS.csv #3485 — a moment's waveform: a preset's shape, or the survey report's table (its own ramp-off, from the table's zero)
  const tables = (st.wave || []).map((w) => (w.preset === "table" ? parseWaveformTable(w.table) : null));
  const waveOf = (k) => (tables[k] ? { waveform: tables[k].waveform || null, rampUs: tables[k].rampUs || 0 } : { waveform: waveformFrom(st.wave[k].onMs, st.wave[k].rampUs), rampUs: st.wave[k].rampUs });
  const numList = (text) => String(text || "").split(/[\s,;]+/).filter(Boolean).map(Number);
  // TASKS.csv #3501 — the first filter as the receiver coil's, second order (a coil is a resonant circuit): on the USGS SkyTEM file it
  // brought the low moment's first gates after the turn-off from 8-20 % to within 6 % of Workbench's forward
  const parsedFilters = parseFilters(st.filters);
  const filters = parsedFilters && parsedFilters.length && st.coil2 !== false ? [[parsedFilters[0], 2], ...parsedFilters.slice(1)] : parsedFilters;
  // TASKS.csv #1987 — the reference model (a typed or pasted table) and the geometry solved for
  const priorParsed = parsePriorTable(st.priorText);
  const filterErr = filters == null ? "Filters: up to three cut-offs in kHz (1 to 100,000), separated by commas." : null, sysErr = tables.find((t) => t && t.error)?.error || filterErr || priorParsed.error;
  // TASKS.csv #5973 — why Invert did not start, over it; the gate times are on the File card of the pane round this one
  const reasons = () => {
    const problems = [];
    if (!ready) problems.push({ text: tr("Type the gate times first"), to: { pane: "tem", card: "+data", need: "times" } });
    tables.forEach((t, k) => { if (t?.error) problems.push({ text: tr(t.error), to: { card: "system", need: `pulse-${k}`, n: 1 } }); });
    if (filterErr) problems.push({ text: tr(filterErr), to: { need: "filters" } });
    if (priorParsed.error) problems.push({ text: tr(priorParsed.error), to: { need: "prior" } });
    return problems;
  };
  const why = useStopped("tem1d", { quiet: !!busy, failed: msg?.level && { ...msg, at: msg }, reasons });
  const build = () => buildTemRequest(data, {
    moments: groups.map((g, k) => ({ group: g, times: times[k], ...waveOf(k), baseFreq: st.wave[k].baseFreq, shiftUs: st.wave[k].shiftUs, frontUs: st.wave[k].frontUs,
      widthsUs: String(st.wave[k].widthsUs || "").trim() ? numList(st.wave[k].widthsUs) : null })),
    lateral: Number(st.lateral) || 0, // #3486
    prior: priorParsed.rows, free: { height: st.freeH ? Number(st.hSd) : null, rz: st.freeRz && st.geom !== "loop" ? Number(st.rzSd) : null }, // #1987
    timeZero: st.timeZero, unit: st.unit, every: st.every,
    loopCentre: fsg.centre, // #4140 — each receiver at its own distance from a fixed loop's centre
    momentPerAmp: (st.geom === "loop" ? Math.PI * (Number(st.a) || 20) ** 2 : st.geom === "cloop" ? Number(st.area) || 314 : 0) * fsg.turns, // #4132 — a B-field reading per amp
 heightsCol: st.heightsCol || null, rxCol: st.rzCol || null, tilt: st.useTilt && (tiltc.pitch || tiltc.roll) ? tiltc : null,
    noise: { use: st.useStd, kind: st.stdKind, mats: noiseMats, useFloor: st.useFloor !== false, floors, typed: Number(st.errRel) > 0 }, // floors: #4142; typed: #5779
    system: st.geom === "loop" ? { geom: "loop", a: Number(st.a) || 20, h: Math.max(0.01, Number(st.h) || 0) /* #4132 — on the ground: the engine needs the receiver above it */, filters: filters || [] }
      : { ...(st.geom === "cloop" ? { geom: "cloop", a: Math.sqrt((Number(st.area) || 314) / Math.PI) } : { geom: "vmd" }), r: Number(st.r) || 13, h: airHeight(st.h), rz: Number(st.rz) || 0, filters: filters || [] },
    layers: { n: Number(st.layers.n) || 20, first: Number(st.layers.first) || 3, bottom: Number(st.layers.bottom) || 300 }, errRel: (Number(st.errRel) || 5) / 100,
  });
  // the engine's progress in the app's words (its own message is English): stations finished, the pass when the neighbour tie runs twice
  const progressText = (ev) => {
    if (ev.stage !== "inverting" || !Number.isFinite(ev.iter) || !Number.isFinite(ev.stations)) return ev.message || tr("Working…");
    const k = ev.iter - (ev.pass || 0) * ev.stations;
    if (ev.iter === 0) return tr("Inverting the first stations: the first batch also prepares the engine, so it takes longer.");
    const n = ev.stations.toLocaleString();
    return ev.passes > 1 ? tr("Pass {p} of {q}: {k} of {n} stations finished.", { p: (ev.pass || 0) + 1, q: ev.passes, k: k.toLocaleString(), n }) : tr("{k} of {n} stations finished.", { k: k.toLocaleString(), n });
  };
  const run = async () => {
    setMsg(null);
    if (reasons().length) { why.stop(); return; }
    let b;
    try { b = build(); } catch (e) { why.stop({ text: tr(e.message), to: { card: "system", need: "geometry" } }); return; } // #4132 — a B-field reading per amp without the loop's size
    if (!b.request.data.length) { why.stop(tr("No stations to invert.")); return; }
    const wp = widthsProblem(groups.map((g, k) => ({ group: g, times: times[k], widthsUs: numList(st.wave[k].widthsUs) }))); // #4956
    if (wp) { why.stop({ text: tr("{m}: {n} gate widths needed.", { m: wp.moment, n: wp.need }), to: { card: "system", need: `widths-${groups.findIndex((g) => g.prefix === wp.moment)}` } }); return; }
    why.clear();
    const thick = layerThicknesses(b.request.layers.n, b.request.layers.first, b.request.layers.bottom);
    const abort = new AbortController();
    ctl.current = abort;
    let gathered = null;
    const t0 = Date.now();
    setBusy({ text: tr("Starting the Python engine…"), done: 0, n: b.pick.length });
    setMsg(null);
    // #5478 — a task of its project: named while it runs, stopped when that project is closed, and its models written only when that project is shown
    const label = tr("TEM line data"), job = startProjectJob ? startProjectJob({ label, cancel: () => abort.abort() }) : noJob(label);
    const res = await runTem1dJob(b.request, { signal: abort.signal, onProgress: (ev) => {
      if (ev.partials) gathered = mergePartials(gathered, ev.partials);
      setBusy({ text: progressText(ev), eta: ev.etaS, done: gathered ? gathered.condMs.size : 0, n: b.pick.length });
    } }).catch((e) => ({ ok: false, error: e.message }));
    const here = await landed(job);
    job.end();
    ctl.current = null;
    setBusy(null);
    if (!here) return;
    const secs = Math.round((Date.now() - t0) / 1000);
    if (res.ok) {
      const placed = placeModels({ ...res.data, partial: false }, b.pick), under = res.data.belowGround || []; // #4132 — the models land in 3D without another button
      save({ ...st, result: { ...res.data, partial: false }, pick: b.pick, scale: b.scale, gates: b.request.moments.map((m) => m.gates), obs: b.request.data, noise: b.noise, fileH: b.request.heights || null, sel: null,
        done: { at: t0, n: b.pick.length - under.length, secs, dropped: b.dropped, widths: b.widthsMismatch || [], leftOut: res.data.leftOut || 0, placed,
          under: under.map((j) => b.pick[j] + 1), // #5501 — named by the station number the fit view shows
          height: Array.isArray(res.data.heightM) ? { d: median(res.data.heightM.map((h, j) => h - (b.request.heights?.[j] ?? b.request.system.h))), s: median(res.data.heightSdM || []) } : null } }); // #1987 — the solved heights against the file's
      return;
    }
    if (res.cancelled && gathered && gathered.condMs.size) {
      const partial = partialResult(gathered, b.pick.length, thick);
      save({ ...st, result: partial, pick: b.pick, scale: b.scale, gates: b.request.moments.map((m) => m.gates), obs: b.request.data, noise: b.noise, fileH: b.request.heights || null, sel: null, done: { at: t0, n: gathered.condMs.size, placed: placeModels(partial, b.pick) /* #4132 */ } });
      setMsg({ info: true, text: gathered.condMs.size === 1 ? tr("Cancelled: the one station already finished (of {n}) is kept.", { n: b.pick.length.toLocaleString() }) : tr("Cancelled: the {k} of {n} stations already finished are kept.", { k: gathered.condMs.size.toLocaleString(), n: b.pick.length.toLocaleString() }) });
      return;
    }
    setMsg(res.cancelled ? { text: tr("Cancelled.") } : describeError(runFailure(tr("The inversion failed."), res.error)));
  };

  const R = st.result;
  const lineStations = useMemo(() => {
    if (!R || !st.pick || !line) return [];
    const at = new Map(line.idx.map((i, k) => [i, line.d[k]]));
    return st.pick.map((i, j) => ({ i, j, d: at.get(i) })).filter((s) => s.d != null).sort((a, b) => a.d - b.d);
  }, [R, st.pick, line]);
  const sel = st.sel != null ? st.sel : lineStations[0]?.j;
  const bottomDraw = useMemo(() => { if (!R) return 300; const med = median(R.doi || []) || 200; return Math.min(R.thick.reduce((a, b) => a + b, 0), Math.max(50, Math.ceil(1.5 * med / 50) * 50)); }, [R]);
  // the readings the job was given (pV / (A m^4), the kept gates of each moment) against the model's response
  // TASKS.csv #1987 — the selected station's solved height and its layers' uncertainty above the depth of investigation
  const stationExtra = useMemo(() => {
    if (!R || sel == null) return null;
    const parts = [];
    const h = R.heightM?.[sel];
    if (Number.isFinite(h)) parts.push(tr("Height {h} m ± {s} (the file's {f} m).", { h: fmt(h), s: fmt(R.heightSdM?.[sel]), f: fmt(st.fileH?.[sel]) }));
    const rz = R.rzM?.[sel];
    if (Number.isFinite(rz)) parts.push(tr("Receiver {r} m ± {s} above the loop.", { r: fmt(rz), s: fmt(R.rzSdM?.[sel]) }));
    const sdl = R.sdLog?.[sel], doi = R.doi?.[sel];
    if (Array.isArray(sdl) && Number.isFinite(doi)) {
      let top = 0; const v = [];
      sdl.forEach((x, k) => { if (top < doi && Number.isFinite(x)) v.push(x); top += R.thick[k] ?? Infinity; });
      v.sort((a, b) => a - b);
      if (v.length) parts.push(tr("Layers above the depth of investigation: uncertainty ±{s} decades (median).", { s: v[Math.floor(v.length / 2)].toFixed(2) }));
    }
    return parts.length ? parts.join(" ") : null;
  }, [R, sel, st.fileH]);
  const fit = useMemo(() => (R && sel != null && R.pred?.[sel] && st.gates && st.obs?.[sel] ? { times: st.gates.flat().map((g) => g * 1000), obs: st.obs[sel], pred: R.pred[sel], noise: st.noise?.[sel] } : null), [R, sel, st.gates, st.obs, st.noise]);
  // TASKS.csv #3486 — the models (every inverted station, not only this line's) as a CSV table
  const exportCsv = async () => {
    if (!R) return;
    const { text, rows } = modelsCsv(data, R, st.pick);
    const base = String(data.name || "tem").replace(/\.[^.]+$/, "");
    const res = await saveFile({ suggestedName: `${base}_tem1d_models.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: text });
    if (res?.ok) setMsg({ info: true, text: tr("Exported {n} rows (one a station and layer).", { n: rows.toLocaleString() }) });
    else if (res && !res.cancelled && res.error) setMsg(lockedSave(saveError(res)) || describeError(runFailure(tr("The export failed."), res.error)));
  };
  // said when it is drawn, so it follows a change of language
  const placedText = ({ error, name, n, every, noZ }) => (error ? tr("The models cannot be placed in 3D: no elevation in the file or terrain.") : (every > 1 ? tr("Added \"{name}\": {n} points (log₁₀ mS/m) under every {k}th station, above each one's depth of investigation.", { name, n: n.toLocaleString(), k: every }) : tr("Added \"{name}\": {n} points (log₁₀ mS/m) under the stations, above each one's depth of investigation.", { name, n: n.toLocaleString() })) + (noZ ? " " + tr("{k} station(s) without a ground elevation were left out.", { k: noZ }) : ""));
  // TASKS.csv #4132 — the models in 3D as soon as a run ends (they waited for a button below the plots); a station the file gives no elevation
  // (Maxwell writes ELEV 0.000 when the surveyor gave none) stands on the project's terrain. -> { name, n, every, noZ } or { error }
  const placeModels = (result, pick) => {
    const name = `${data.name} · TEM 1D model`;
    const z = Float64Array.from({ length: data.n }, (_, i) => (data.z && Number.isFinite(data.z[i]) ? data.z[i] : terrain ? terrainElevationAt(terrain, data.x[i], data.y[i]) : NaN));
    const { rows, noZ, every } = modelPoints({ x: data.x, y: data.y, z }, result, { pick, src: name });
    if (!rows.length) return { error: true };
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
    updateGeophysSurvey(name, { method: "tem1d_cond", units: SURVEY_METHODS.tem1d_cond.units });
    return { name, n: rows.length, every, noZ };
  };

  const set = (patch) => save({ ...st, ...patch });
  const setWave = (k, patch) => set({ wave: st.wave.map((w, j) => (j === k ? { ...w, ...patch } : w)) });
  const text = (v) => (v == null ? "" : String(v)), loop = st.geom === "loop", sized = loop ? st.a : st.geom === "cloop" ? Math.sqrt((Number(st.area) || 314) / Math.PI) : st.r;
  const heightCols = data.columns.filter((c) => /alt|height|agl/i.test(String(c)));
  const everyText = (k) => (k === 1 ? tr("every station") : tr("every {k}th station (a first look)", { k }));
  const wrong = sysErr && <span role="alert" className="cp-warn" style={{ display: "block" }}>{tr(sysErr)}</span>;
  const sum = <>{[loop ? tr("Central loop") : tr("Airborne"), <bdi key="a" dir="ltr" className="em-whole">{Number(Number(sized).toFixed(1))} m</bdi>,
    ...st.wave.map((w, k) => (w.preset === "table" || w.onMs == null ? tr(WAVEFORM_PRESETS[w.preset].label) : <bdi key={k} dir="ltr" className="em-whole">{fmt(w.onMs)} ms / {fmt(w.rampUs)} µs</bdi>)), st.every > 1 && everyText(st.every)].filter(Boolean).map((x, i) => <React.Fragment key={i}>{i > 0 && " · "}{x}</React.Fragment>)}{wrong}</>;
  const card = R ? "cp-body" : "tl-card"; // after a run the three stand in one card, folded to its line
  const system = (<>
    <div className={card} data-need="geometry">
      <PickBox label={tr("System")} name={tr("TEM system geometry")} value={st.geom} onChange={(v) => set({ geom: v })} options={[["vmd", tr("Airborne: the loop as a dipole, receiver offset")], ["cloop", tr("Airborne: a loop of the frame's area, receiver offset")], ["loop", tr("Ground: central loop")]]} />
      <div className="tl-two">
        {st.geom === "cloop" && <UnitBox label={tr("Loop area (m²)")} min={1} value={st.area} onChange={(v) => set({ area: text(v) })} />}
        {loop ? <UnitBox label={tr("Loop radius (m)")} min={0.1} value={st.a} onChange={(v) => set({ a: text(v) })} /> : <UnitBox label={tr("Receiver offset (m)")} min={0.1} value={st.r} onChange={(v) => set({ r: text(v) })} />}
        {heightCols.length > 0 && <PickBox label={tr("Above ground")} name={tr("Column of the height above ground")} value={st.heightsCol} onChange={(v) => set({ heightsCol: v })} options={[["", tr("one height")], ...heightCols.map((c) => [c, c])]} />}
        {!st.heightsCol && <UnitBox label={`${tr("Above ground")} (m)`} aria-label={tr("Height above ground (m)")} min={0} value={st.h} onChange={(v) => set({ h: text(v) })} />}
      </div>
      {!R && wrong}
    </div>
    {groups.map((g, k) => { const w = st.wave[k]; return (
      <div key={g.prefix} className={card} data-need={`pulse-${k}`}>
        <PickBox label={`${tr("Pulse")} · ${g.prefix}`} name={tr("Waveform of {m}", { m: g.prefix })} value={w.preset} onChange={(v) => { const p = WAVEFORM_PRESETS[v]; setWave(k, { preset: v, onMs: p.onMs, rampUs: p.rampUs }); }} options={Object.entries(WAVEFORM_PRESETS).map(([v, p]) => [v, tr(p.label)])} />
        {w.preset !== "table" && w.onMs != null && <div className="tl-two">
          <UnitBox label={tr("On (ms)")} allowEmpty={false} min={0.01} value={w.onMs} onChange={(v) => setWave(k, { onMs: v })} aria-label={tr("On-time of {m} (ms)", { m: g.prefix })} />
          <UnitBox label={tr("Ramp-off (µs)")} allowEmpty={false} min={0} value={w.rampUs} onChange={(v) => setWave(k, { rampUs: v })} aria-label={tr("Ramp-off of {m} (µs)", { m: g.prefix })} />
        </div>}
        {w.preset === "table" && <>
          <textarea value={w.table || ""} onChange={(e) => setWave(k, { table: e.target.value })} rows={4} spellCheck={false} style={area} aria-label={tr("Waveform table of {m}", { m: g.prefix })} placeholder={tr("time (s), current: one pair a line, from the start of the ramp-down")} />
          {(tables[k]?.error || tables[k]?.waveform) && <div className="cp-note">{tables[k].error ? tr(tables[k].error) : tr("{n} points; the turn-off ends {us} µs after the table's zero.", { n: tables[k].n, us: fmt(tables[k].rampUs) })}</div>}
        </>}
        <details className="em-more">
          <summary>{tr("More from the survey report…")}</summary>
          <div className="cp-body">
            <div className="tl-two">
              <UnitBox label={tr("Base frequency (Hz)")} min={1} value={w.baseFreq} placeholder={tr("one pulse")} onChange={(v) => setWave(k, { baseFreq: text(v) })} aria-label={tr("Base frequency of {m} (Hz)", { m: g.prefix })} />
              <UnitBox label={tr("Gate time shift (µs)")} value={w.shiftUs} placeholder="0" onChange={(v) => setWave(k, { shiftUs: text(v) })} aria-label={tr("Gate time shift of {m} (µs)", { m: g.prefix })} />
            </div>
            <UnitBox label={tr("Front gate (µs)")} value={w.frontUs} placeholder={tr("end of turn-off")} onChange={(v) => setWave(k, { frontUs: text(v) })} aria-label={tr("Front gate of {m} (µs)", { m: g.prefix })} />
            <label className="tl-field" data-need={`widths-${k}`}><span>{tr("Gate widths (µs, one a gate)")}</span><div className="tl-box" dir="ltr"><input type="text" value={w.widthsUs} placeholder={tr("none")} onChange={(e) => setWave(k, { widthsUs: e.target.value })} aria-label={tr("Gate widths of {m} (µs)", { m: g.prefix })} /></div></label>
            <div className="cp-note">{tr("The base frequency adds earlier half-periods' pulses (bipolar transmitter); the shift corrects the gate times. Gates before the front gate are left out.")}</div>
            <div className="cp-note">{tr("The presets are approximate: check the on-time and the ramp-off against the survey report (they move the early gates).")} {tr("For a fit to the noise, take the waveform table, base frequency, filters, loop and receiver position from the survey report.")}</div>
          </div>
        </details>
      </div>); })}
    <div className={card}><div className="cp-inline"><PickBox label={tr("Stations")} name={tr("Every Nth station")} value={String(st.every)} onChange={(v) => set({ every: Number(v) })} options={EVERY.map((k) => [String(k), everyText(k)])} /></div></div>
  </>);
  const moment = (loop ? Math.PI * (Number(st.a) || 20) ** 2 : st.geom === "cloop" ? Number(st.area) || 314 : NaN) * fsg.turns, hasStd = noiseMats.every(Boolean);
  const tick = (checked, key, words) => <label className="cp-tick"><input type="checkbox" checked={checked} onChange={(e) => set({ [key]: e.target.checked })} /><span>{words}</span></label>;
  // TASKS.csv #4089 — every other setting has its answer filled in from the file or the system: behind Fine-tune…
  const fine = (
      <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="tem-invert" note={tr("filters, unit, layers")} changes={changedOf((() => { const f = fresh(); return [["Receiver above the transmitter (m)", `${st.rzCol}|${st.rz}`, `${f.rzCol}|${f.rz}`], ["Receiver low-pass filters (kHz)", st.filters, f.filters], ["Gate times start at", st.timeZero, f.timeZero], ["Data unit", st.unit ?? "", f.unit ?? ""], ["Weigh by the file's STD columns", !!st.useStd, !!f.useStd], ["Uncertainty (%)", st.errRel ?? "", f.errRel ?? ""], ["Layers", `${st.layers.n}|${st.layers.first}|${st.layers.bottom}`, `${f.layers.n}|${f.layers.first}|${f.layers.bottom}`], ["Tie to the neighbouring soundings", st.lateral ?? 0, f.lateral ?? 0]]; })())}>
        <div className="cp-body">
          {!loop && rxc && st.heightsCol && <PickBox label={tr("Receiver above the transmitter (m)")} name={tr("Where the receiver's height comes from")} value={st.rzCol} onChange={(v) => set({ rzCol: v })} options={[["", tr("one value")], [rxc, tr("{c} less the height", { c: rxc })]]} />}
          {!loop && !(rxc && st.heightsCol && st.rzCol) && <UnitBox label={tr("Receiver above the transmitter (m)")} min={-20} max={20} value={st.rz} onChange={(v) => set({ rz: text(v) })} />}
          {!loop && (tiltc.pitch || tiltc.roll) && tick(!!st.useTilt, "useTilt", tr("Use the frame's tilt ({c}): each reading scaled by the cosines of pitch and roll; without a receiver height column, the receiver's height from the pitch", { c: [tiltc.pitch, tiltc.roll].filter(Boolean).join(", ") }))}
          <div className="tl-two">
            <label className="tl-field" data-need="filters"><span>{tr("Receiver low-pass filters (kHz)")}</span><div className="tl-box" dir="ltr"><input type="text" value={st.filters} placeholder={tr("none")} onChange={(e) => set({ filters: e.target.value })} aria-label={tr("Receiver low-pass filters (kHz)")} /></div></label>
            {(!st.useStd || !hasStd) && <UnitBox label={tr("Uncertainty (%)")} min={0.1} max={100} value={st.errRel} onChange={(v) => set({ errRel: text(v) })} aria-label={tr("Uncertainty of every reading (%)")} />}
          </div>
          {parsedFilters?.length > 0 && tick(st.coil2 !== false, "coil2", tr("The first filter is the receiver coil's: second order (a coil is a resonant circuit)"))}
          {hasStd && tick(!!st.useStd, "useStd", tr("Weigh by the file's STD columns"))}
          {hasFloor && tick(st.useFloor !== false, "useFloor", tr("Add the file's NOISE to each reading's uncertainty: late gates below it count for little"))/* #4142 */}
          <PickBox label={tr("Gate times start at")} name={tr("When the gate times start")} title={tr("Guess: {v}", { v: tr(tz.reason) })} value={st.timeZero} onChange={(v) => set({ timeZero: v })} options={[["rampEnd", tr("the end of the turn-off")], ["rampStart", tr("the start of the ramp-down")]]} />
          <PickBox label={tr("Data unit")} name={tr("Unit of the readings")} title={isBUnit(st.unit) ? tr("B-field: inverted as B, each reading divided by the loop's moment per amp ({m} m²).", { m: fmt(moment) }) : tr("Guess: {v}", { v: tr(ug.reason, { v: sci(ug.early) }) })} value={st.unit} onChange={(v) => set({ unit: v })}
              options={[["SI", tr("V/(A·m⁴) (SI)")], ["pV", tr("pV/(A·m⁴)")], ["pT/A", tr("pT/A (B-field)")], ["nT/A", tr("nT/A (B-field)")]] /* #4132 */} />
          <div className="cp-three">
            <UnitBox label={tr("Layers")} min={2} max={40} step={1} value={st.layers.n} onChange={(v) => set({ layers: { ...st.layers, n: text(v) } })} aria-label={tr("Number of layers")} />
            <UnitBox label={tr("First (m)")} min={0.5} value={st.layers.first} onChange={(v) => set({ layers: { ...st.layers, first: text(v) } })} aria-label={tr("First layer's thickness (m)")} />
            <UnitBox label={tr("To (m)")} min={10} value={st.layers.bottom} onChange={(v) => set({ layers: { ...st.layers, bottom: text(v) } })} aria-label={tr("Depth of the last layer's top (m)")} />
          </div>
          <PickBox label={tr("Tie to the neighbouring soundings")} value={String(st.lateral ?? 0)} onChange={(v) => set({ lateral: Number(v) })} options={TIES.map((t) => [String(t.v), tr(t.label)])} />
          {Number(st.lateral) > 0 && <div className="cp-note">{tr("Ties each sounding to neighbours up to three stations (500 m) away, smoothing the section. About twice as long, and it can worsen the fit.")}</div>}
        <FoldCard label={tr("Reference model and geometry (priors)")} sum={[priorParsed.rows.length && tr("{n} rows read.", { n: priorParsed.rows.length }), st.freeH && tr("Solve for the height"), !loop && st.freeRz && tr("Solve for the receiver's height above the loop")].filter(Boolean).join(" · ") || tr("none")} open={priorOpen} onOpen={setPriorOpen}>
          <div className="cp-note">{tr("A reference model, a line per depth: from (m), resistivity (ohm m), uncertainty in decades (0.3 = factor 2). Layers are pulled toward it. Empty: none.")}</div>
          <div data-need="prior" style={{ display: "contents" }}><textarea value={st.priorText || ""} onChange={(e) => set({ priorText: e.target.value })} rows={3} spellCheck={false} style={area} aria-label={tr("Reference model: depth, resistivity, uncertainty")} placeholder={tr("depth (m), resistivity (ohm m), uncertainty (decades)")} /></div>
          {priorParsed.error ? <div role="alert" className="cp-warn">{tr(priorParsed.error)}</div> : priorParsed.rows.length > 0 && <div className="cp-note">{priorParsed.rows.length === 1 ? tr("One row read.") : tr("{n} rows read.", { n: priorParsed.rows.length })}</div>}
          {tick(!!st.freeH, "freeH", tr("Solve for the height"))}
          <UnitBox label={tr("± (m)")} min={0.01} max={50} value={st.hSd ?? 1} disabled={!st.freeH} onChange={(v) => set({ hSd: text(v) })} aria-label={tr("Uncertainty of the file's height (m)")} />
          {!loop && tick(!!st.freeRz, "freeRz", tr("Solve for the receiver's height above the loop"))}
          {!loop && <UnitBox label={tr("± (m)")} min={0.01} max={50} value={st.rzSd ?? 0.5} disabled={!st.freeRz} onChange={(v) => set({ rzSd: text(v) })} aria-label={tr("Uncertainty of the receiver's height above the loop (m)")} />}
          <div className="cp-note">{tr("Starts from the file's height, held by your uncertainty; each one solved adds 40 % run time. Trades off with shallow conductivity: default ±1 m.")}</div>
        </FoldCard>
        </div>
      </AdvancedFold>);
  const D = st.done || {}, figures = R && (<>
    <PanelFigures tiles={[
      [tr("Misfit, median"), fmt(median(R.chi || [])), tr("1 = fits the errors")], [tr("DOI, median"), <bdi key="d" dir="ltr">{fmt(median(R.doi || []))} m</bdi>],
      [tr("Stations"), Number(D.n ?? 0).toLocaleString(), null, null, D.secs != null ? `${D.secs.toLocaleString()} s` : undefined],
      D.leftOut > 0 && [tr("Readings left out, at or below zero"), D.leftOut.toLocaleString()],
    ]} />
    {D.height && <div className="cp-note">{tr("Height solved: median change {d} m from the file's (median uncertainty ±{s} m).", { d: fmt(D.height.d), s: fmt(D.height.s) })}</div>}
    {D.dropped > 0 && <div className="cp-note">{tr("{k} gate(s) before the front gate (or the end of the turn-off) were left out.", { k: D.dropped })}</div>}
    {D.widths?.length > 0 && <div className="cp-warn">{tr("The gate widths of {m} do not match its gates (one a gate): they were not used.", { m: D.widths.join(", ") })}</div>}
    {D.under?.length > 0 && <div className="cp-warn">{tr("{k} receiver(s) below ground left out: {names}.", { k: D.under.length.toLocaleString(), names: D.under.slice(0, 20).join(", ") + (D.under.length > 20 ? "…" : "") })}</div>}
    {D.placed && <div role={D.placed.error ? "alert" : "status"} className={D.placed.error ? "cp-warn" : "cp-note"}>{placedText(D.placed)}</div>}
  </>);
  const range = R && lineStations.length > 0 ? sectionColourRange(R, lineStations.filter((s) => R.condMs[s.j]).map((s) => s.j)) : null, at = lineStations.findIndex((s) => s.j === sel), go = (k) => set({ sel: lineStations[k].j });
  return (<>
    <CardPane id="tem1d" label={tr("1D inversion")}
      message={msg && !msg.level ? { text: msg.text, level: msg.info ? "info" : "warn" } : null}
      steps={[{ key: "system", label: tr("System and pulse"), head: false, plain: !R, sum, body: system }]}
      result={R ? { key: D.at ?? 1, body: figures } : null}
      fineTune={<>{fine}{why.shown}</>}
      action={busy ? null : { label: tr("Invert"), onClick: run, icon: <Play size={14} /> }}
      after={busy && (
        <div role="status" className="cp-note" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ flex: 1 }}>{busy.text}{Number.isFinite(busy.eta) ? " " + tr("About {m} min left.", { m: Math.max(1, Math.round(busy.eta / 60)) }) : ""}</span>
          <button className="gs-btn" type="button" onClick={() => ctl.current?.abort()}>{tr("Cancel")}</button>
        </div>)} />
    {shown && R && <InResultArea slot={resultSlot} wide view={tr("Plots")} id="tem" of={R} head={<><b><bdi>{tr("Line {n}", { n: line?.key ?? "" })}</bdi></b>{lineStations.length > 0 && <span>{tr("{n} stations", { n: lineStations.length.toLocaleString() })}</span>}</>}>
      <div className="cp-main" data-tiles="">
        {!range ? <div className="tl-card">{tr("No model on this line: pick another line, or run with every station.")}</div> : (<>
          <div className="tl-card" style={{ flex: "2 0 auto" }}>
            <div className="em-head"><b>{tr("Conductivity")}</b>
              {R.sdLog && <label className="em-pick"><span>{tr("Fade layers more uncertain than")}</span>
                <select value={st.fadeSd ?? 0} onChange={(e) => set({ fadeSd: Number(e.target.value) })} style={smallSel}>
                  <option value={0}>{tr("Off")}</option>
                  {[0.1, 0.2, 0.3, 0.5].map((v) => <option key={v} value={v}>{tr("{v} decades", { v })}</option>)}
                </select></label>}
              <ColourScale colours={RAMP} title={tr("log scale")} from={(range.below ? "≤ " : "") + fmt(10 ** range.lo)} to={(range.above ? "≥ " : "") + fmt(10 ** range.hi)} unit="mS/m" /></div>
            <PlotBox min={170}>{(w, h) => <Section stations={lineStations} result={R} bottom={bottomDraw} sel={sel} onPick={(j) => set({ sel: j })} fadeSd={R.sdLog ? Number(st.fadeSd) || 0 : 0} width={w} height={h} />}</PlotBox>
            <div className="cp-note">{tr("Red conductive, blue resistive; below the dashed depth of investigation, a guess. 1D is wrong under a 3D conductor.")}</div>
          </div>
          {fit && <div className="em-cols">
            <div className="tl-card" style={{ flex: "3 1 340px" }}>
              <div className="em-head"><Stepper before={{ name: tr("Previous"), off: at <= 0, go: () => go(at - 1) }} after={{ name: tr("Next"), off: at < 0 || at >= lineStations.length - 1, go: () => go(at + 1) }}>{tr("Station {n}", { n: st.pick[sel] + 1 })}</Stepper>
                <span className="em-keys"><Key mark="dot" colour={READING}>{tr("reading")}</Key><Key colour={MODEL}>{tr("model")}</Key>{fit.noise?.some((v) => v > 0) && <Key mark="dash" colour={NOISE}>{tr("noise")}</Key>}</span></div>
              <PlotBox min={150}>{(w, h) => <Fit times={fit.times} obs={fit.obs} pred={fit.pred} noise={fit.noise} width={w} height={h} />}</PlotBox>
            </div>
            <div className="tl-card" style={{ flex: "2 1 220px" }}>
              <PanelFigures tiles={[[tr("Misfit (chi)"), fmt(R.chi[sel])], [tr("Depth of investigation"), <bdi key="d" dir="ltr">{fmt(R.doi[sel])} m</bdi>]]} />
              {stationExtra && <div className="cp-note">{stationExtra}</div>}
              <button className="gs-btn" type="button" style={{ alignSelf: "flex-end", marginTop: "auto" }} onClick={exportCsv} title={tr("Export the models (CSV)")}>CSV</button>
            </div>
          </div>}
        </>)}
      </div>
    </InResultArea>}
  </>);
}
