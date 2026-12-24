// TASKS.csv #3440 (step 3 of 3) — TEM line data's 1D inversion: the system (an airborne loop as a dipole with its receiver offset, or a ground
// central loop), each moment's waveform from an approximate preset, the two things a file rarely says (when its gate times start, its data's
// unit) guessed with their reasons, the job (python-sidecar/app/geophys/tem1d.py) with progress, an estimate of the time left and a Cancel that
// keeps the stations already finished, 'every Nth station' for a first look, and the result: conductivity against depth along the line, a
// station's data against its model's response, the models in 3D.
import React, { useMemo, useRef, useState } from "react";
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx"; // TASKS.csv #5214
import { channelMatrix, noiseGroupFor, stdKindGuess } from "../lib/temLines.js";
import { WAVEFORM_PRESETS, waveformFrom, parseWaveformTable, parseFilters, timeZeroGuess, unitGuess, heightColumn, rxColumn, tiltColumns, buildTemRequest, widthsProblem, airHeight, modelsCsv, mergePartials, partialResult, layerThicknesses, parsePriorTable, fileSystemGuess, isBUnit } from "../lib/temInvert.js"; // fileSystemGuess, isBUnit: TASKS.csv #4132
import { modelPoints } from "../lib/fdem.js";
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { saveFile } from "../lib/desktop.js";
import { runTem1dJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js, not in the startup bundle
import { smallSel } from "../lib/sidebarStyles.js";
import { arrMin, arrMax } from "../lib/arrayStats.js";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #4132 — the project terrain, for stations the file gives no elevation
import { terrainElevationAt } from "../lib/inversion.js";
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure, lockedSave, saveError } from "../lib/describeError.js"; // TASKS.csv #5351
import PaneMsg from "./PaneMsg.jsx";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import { useKeptPane, keptRef, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5477, #5476
import { noJob, landed } from "../lib/projectJobs.js"; // TASKS.csv #5477

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const rowS = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", fontSize: "var(--font-size-sm)", marginBottom: 6 };
const num = { ...smallSel, width: 64 };
// conductive red, resistive blue (as FDEM 1D's section)
const RAMP = ["#2166ac", "#67a9cf", "#d1e5f0", "#fddbc7", "#ef8a62", "#b2182b"];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampRgb(t) {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(u)), f = u - i;
  const a = hex(RAMP[i]), b = hex(RAMP[i + 1]);
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}
const fmt = (v) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(3)).toLocaleString());
const sci = (v) => (v == null || !Number.isFinite(v) ? "–" : v.toExponential(1));
const EVERY = [1, 2, 5, 10, 20];
// TASKS.csv #3486 — the neighbour tie, as FDEM 1D's (FdemPane TIES): the engine's second pass pulls each station toward its neighbours' models
const TIES = [{ v: 0, label: "None: each sounding alone" }, { v: 0.3, label: "Weak" }, { v: 1, label: "Medium" }, { v: 3, label: "Strong" }];

// conductivity against depth for the line's stations that have a model, the depth of investigation dashed
// TASKS.csv #3900 T2 — the 10 px floor: both plots are drawn in the side panel at about 0.85 of 300 units, so their labels are 12 units (10.2 px).
// The section's caption, longer than the plot is wide at that size, wraps onto a second line under it (the plot keeps its 150 units of height).
const CAP = 12;
function capLines(text, maxW) {
  const lines = [];
  for (const w of String(text).split(" ")) { const cur = lines[lines.length - 1]; if (cur != null && (cur + " " + w).length * CAP * 0.55 <= maxW) lines[lines.length - 1] = cur + " " + w; else lines.push(w); }
  return lines.length > 2 ? [lines[0], lines.slice(1).join(" ")] : lines;
}
function Section({ stations, result, bottom, onPick, sel, fadeSd = 0 }) {
  const W = 300, H = 184, pl = 36, pb = 30, pt = 4;
  const ref = useRef(null);
  const tops = useMemo(() => { const t = [0]; for (const d of result.thick) t.push(t[t.length - 1] + d); return t; }, [result.thick]);
  const withM = stations.filter((s) => result.condMs[s.j]);
  const all = withM.flatMap((s) => result.condMs[s.j].filter((v) => v > 0).map((v) => Math.log10(v)));
  const lo = all.length ? Math.floor(arrMin(all)) : -1, hi = all.length ? Math.ceil(arrMax(all)) : 3;
  const d0 = withM.length ? withM[0].d : 0, d1 = withM.length ? Math.max(d0 + 1, withM[withM.length - 1].d) : 1;
  const sx = (d) => pl + ((d - d0) / (d1 - d0)) * (W - pl - 2), sy = (z) => pt + (z / bottom) * (H - pt - pb);
  React.useEffect(() => {
    const c = ref.current; if (!c) return;
    const ctx = c.getContext("2d"); ctx.clearRect(0, 0, W, H);
    withM.forEach((s, k) => {
      const xa = k ? (sx(withM[k - 1].d) + sx(s.d)) / 2 : sx(s.d) - 2, xb = k < withM.length - 1 ? (sx(s.d) + sx(withM[k + 1].d)) / 2 : sx(s.d) + 2;
      result.condMs[s.j].forEach((v, i) => {
        if (!(v > 0)) return;
        const z0 = tops[i], z1 = i < tops.length - 1 ? tops[i + 1] : bottom;
        if (z0 >= bottom) return;
        const [r, g, b] = rampRgb((Math.log10(v) - lo) / Math.max(1e-9, hi - lo));
        // TASKS.csv #3647 — a layer whose posterior sd (decades, linearised) is over the chosen threshold is drawn faint
        const sd = result.sdLog?.[s.j]?.[i];
        ctx.globalAlpha = fadeSd > 0 && Number.isFinite(sd) && sd > fadeSd ? 0.25 : 1;
        ctx.fillStyle = `rgb(${r},${g},${b})`; ctx.fillRect(xa, sy(z0), Math.max(1, xb - xa), Math.max(1, sy(Math.min(z1, bottom)) - sy(z0)));
      });
    });
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#222"; ctx.setLineDash([3, 2]); ctx.beginPath();
    withM.forEach((s, k) => { const z = result.doi[s.j]; if (Number.isFinite(z)) { if (k) ctx.lineTo(sx(s.d), sy(Math.min(z, bottom))); else ctx.moveTo(sx(s.d), sy(Math.min(z, bottom))); } });
    ctx.stroke(); ctx.setLineDash([]);
  });
  const pick = (e) => {
    const r = ref.current.getBoundingClientRect(), d = ((e.clientX - r.left) * (W / r.width) - pl) / (W - pl - 2) * (d1 - d0) + d0;
    let best = null; for (const s of withM) if (!best || Math.abs(s.d - d) < Math.abs(best.d - d)) best = s;
    if (best) onPick(best.j);
  };
  const s = withM.find((x) => x.j === sel);
  return (
    <div style={{ position: "relative" }}>
      <canvas ref={ref} width={W} height={H} onClick={pick} style={{ width: "100%", cursor: "crosshair", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4 }} role="img" aria-label={tr("The TEM models along the line: conductivity against depth, the depth of investigation dashed")} />
      <svg viewBox={`0 0 ${W} ${H}`} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
        {[0, 0.25, 0.5, 0.75, 1].map((f) => <text key={f} x={pl - 3} y={sy(f * bottom) + 4} fontSize={CAP} textAnchor="end" fill="var(--color-text-muted)">{Math.round(f * bottom)}</text>)}
        {s && <line x1={sx(s.d)} x2={sx(s.d)} y1={pt} y2={H - pb} stroke="var(--color-text)" strokeWidth={0.8} strokeDasharray="2 2" />}
        {capLines(tr("{lo} to {hi} mS/m, log scale; depth in m", { lo: fmt(10 ** lo), hi: fmt(10 ** hi) }), W - 2 - pl).map((l, k, all) => <text key={k} x={W - 2} y={H - 4 - (all.length - 1 - k) * (CAP + 1)} fontSize={CAP} textAnchor="end" fill="var(--color-text-muted)">{l}</text>)}
      </svg>
    </div>
  );
}

// a station's readings (dots) and its model's response (line), every moment, log-log
function Fit({ times, obs, pred }) {
  const W = 300, H = 134, pl = 40, pb = 20, pt = 4; // #3900: 12-unit labels
  const pts = times.map((t, k) => [t, obs[k], pred[k]]).filter(([t]) => t > 0);
  const vals = pts.flatMap(([, o, p]) => [o, p]).filter((v) => v > 0);
  if (pts.length < 2 || !vals.length) return null;
  const lt = pts.map(([t]) => Math.log10(t)), lv = vals.map(Math.log10);
  const x0 = Math.floor(arrMin(lt)), x1 = Math.ceil(arrMax(lt)), y0 = Math.floor(arrMin(lv)), y1 = Math.max(y0 + 1, Math.ceil(arrMax(lv)));
  const sx = (l) => pl + ((l - x0) / Math.max(1e-9, x1 - x0)) * (W - pl - 4), sy = (l) => pt + ((y1 - l) / Math.max(1e-9, y1 - y0)) * (H - pt - pb);
  const order = pts.map((p, k) => [p, k]).sort((a, b) => a[0][0] - b[0][0]);
  let path = "";
  order.forEach(([[t, , p]], k) => { if (p > 0) path += `${path ? "L" : "M"}${sx(Math.log10(t)).toFixed(1)},${sy(Math.log10(p)).toFixed(1)}`; void k; });
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 4 }} role="img" aria-label={tr("The station's readings (dots) and its model's response (line)")}>
      {Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map((l) => <text key={`y${l}`} x={pl - 3} y={sy(l) + 4} fontSize={CAP} textAnchor="end" fill="var(--color-text-muted)">{`1e${l}`}</text>)}
      {Array.from({ length: x1 - x0 + 1 }, (_, i) => x0 + i).map((l, i, all) => <text key={`x${l}`} x={sx(l)} y={H - 4} fontSize={CAP} textAnchor={i === 0 ? "start" : i === all.length - 1 ? "end" : "middle"} fill="var(--color-text-muted)">{`${10 ** l} ms`}</text>)}{/* #3900: the end labels inside */}
      {pts.map(([t, o], k) => (o > 0 ? <circle key={k} cx={sx(Math.log10(t))} cy={sy(Math.log10(o))} r={2.2} fill="#444" /> : null))}
      {path && <path d={path} fill="none" stroke="#b2182b" strokeWidth={1.3} />}
    </svg>
  );
}

export default function TemInvertPanel({ data, groups, timesOf, line, setLayers, updateGeophysSurvey }) {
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
  const sysErr = tables.find((t) => t && t.error)?.error || (filters == null ? "Filters: up to three cut-offs in kHz (1 to 100,000), separated by commas." : null) || priorParsed.error;
  const build = () => buildTemRequest(data, {
    moments: groups.map((g, k) => ({ group: g, times: times[k], ...waveOf(k), baseFreq: st.wave[k].baseFreq, shiftUs: st.wave[k].shiftUs, frontUs: st.wave[k].frontUs,
      widthsUs: String(st.wave[k].widthsUs || "").trim() ? numList(st.wave[k].widthsUs) : null })),
    lateral: Number(st.lateral) || 0, // #3486
    prior: priorParsed.rows, free: { height: st.freeH ? Number(st.hSd) : null, rz: st.freeRz && st.geom !== "loop" ? Number(st.rzSd) : null }, // #1987
    timeZero: st.timeZero, unit: st.unit, every: st.every,
    loopCentre: fsg.centre, // #4140 — each receiver at its own distance from a fixed loop's centre
    momentPerAmp: (st.geom === "loop" ? Math.PI * (Number(st.a) || 20) ** 2 : st.geom === "cloop" ? Number(st.area) || 314 : 0) * fsg.turns, // #4132 — a B-field reading per amp
 heightsCol: st.heightsCol || null, rxCol: st.rzCol || null, tilt: st.useTilt && (tiltc.pitch || tiltc.roll) ? tiltc : null,
    noise: { use: st.useStd, kind: st.stdKind, mats: noiseMats, useFloor: st.useFloor !== false, floors }, // floors: #4142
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
    if (sysErr) { setMsg({ text: tr(sysErr) }); return; }
    let b;
    try { b = build(); } catch (e) { setMsg({ text: tr(e.message) }); return; } // #4132 — a B-field reading per amp without the loop's size
    if (!b.request.data.length) { setMsg({ text: tr("No stations to invert.") }); return; }
    const wp = widthsProblem(groups.map((g, k) => ({ group: g, times: times[k], widthsUs: numList(st.wave[k].widthsUs) }))); // #4956
    if (wp) { setMsg({ text: tr("{m}: {n} gate widths needed.", { m: wp.moment, n: wp.need }) }); return; }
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
      save({ ...st, result: { ...res.data, partial: false }, pick: b.pick, scale: b.scale, gates: b.request.moments.map((m) => m.gates), obs: b.request.data, fileH: b.request.heights || null, sel: null });
      const chi = (res.data.chi || []).filter(Number.isFinite).sort((x, y) => x - y);
      // TASKS.csv #1987 — the solved heights against the file's, in one line
      const med = (a) => { const v = a.filter(Number.isFinite).sort((x, y) => x - y); return v.length ? v[Math.floor(v.length / 2)] : null; };
      const hMsg = Array.isArray(res.data.heightM) ? " " + tr("Height solved: median change {d} m from the file's (median uncertainty ±{s} m).", { d: fmt(med(res.data.heightM.map((h, j) => h - (b.request.heights?.[j] ?? b.request.system.h)))), s: fmt(med(res.data.heightSdM || [])) }) : "";
      const placed = placeModels({ ...res.data, partial: false }, b.pick); // #4132 — the models land in 3D without another button
      const under = res.data.belowGround || []; // #5501 — named by the station number the fit view shows
      const underMsg = under.length ? " " + tr("{k} receiver(s) below ground left out: {names}.", { k: under.length.toLocaleString(), names: under.slice(0, 20).map((j) => b.pick[j] + 1).join(", ") + (under.length > 20 ? "…" : "") }) : "";
      setMsg({ info: !placed.error, text: tr("Inverted {n} stations in {s} s; misfit (chi) median {c}, depth of investigation median {d} m.", { n: (b.pick.length - under.length).toLocaleString(), s: secs.toLocaleString(), c: chi.length ? chi[Math.floor(chi.length / 2)].toFixed(2) : "–", d: fmt(med(res.data.doi || [])) }) /* doi: #4140 */ + hMsg + (b.dropped ? " " + tr("{k} gate(s) before the front gate (or the end of the turn-off) were left out.", { k: b.dropped }) : "") + (b.widthsMismatch?.length ? " " + tr("The gate widths of {m} do not match its gates (one a gate): they were not used.", { m: b.widthsMismatch.join(", ") }) : "") + (res.data.leftOut ? " " + tr("{k} reading(s) at or below zero were left out.", { k: res.data.leftOut }) : "") + underMsg + " " + placed.text });
      return;
    }
    if (res.cancelled && gathered && gathered.condMs.size) {
      const partial = partialResult(gathered, b.pick.length, thick);
      save({ ...st, result: partial, pick: b.pick, scale: b.scale, gates: b.request.moments.map((m) => m.gates), obs: b.request.data, fileH: b.request.heights || null, sel: null });
      const placed = placeModels(partial, b.pick); // #4132
      setMsg({ info: !placed.error, text: (gathered.condMs.size === 1 ? tr("Cancelled: the one station already finished (of {n}) is kept.", { n: b.pick.length.toLocaleString() }) : tr("Cancelled: the {k} of {n} stations already finished are kept.", { k: gathered.condMs.size.toLocaleString(), n: b.pick.length.toLocaleString() })) + " " + placed.text });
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
  const bottomDraw = useMemo(() => { if (!R) return 300; const d = R.doi.filter(Number.isFinite).sort((a, b) => a - b); const med = d.length ? d[Math.floor(d.length / 2)] : 200; return Math.min(R.thick.reduce((a, b) => a + b, 0), Math.max(50, Math.ceil(1.5 * med / 50) * 50)); }, [R]);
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
  const fit = useMemo(() => (R && sel != null && R.pred?.[sel] && st.gates && st.obs?.[sel] ? { times: st.gates.flat().map((g) => g * 1000), obs: st.obs[sel], pred: R.pred[sel], station: st.pick[sel] } : null), [R, sel, st.gates, st.obs, st.pick]);
  // TASKS.csv #3486 — the models (every inverted station, not only this line's) as a CSV table
  const exportCsv = async () => {
    if (!R) return;
    const { text, rows } = modelsCsv(data, R, st.pick);
    const base = String(data.name || "tem").replace(/\.[^.]+$/, "");
    const res = await saveFile({ suggestedName: `${base}_tem1d_models.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: text });
    if (res?.ok) setMsg({ info: true, text: tr("Exported {n} rows (one a station and layer).", { n: rows.toLocaleString() }) });
    else if (res && !res.cancelled && res.error) setMsg(lockedSave(saveError(res)) || describeError(runFailure(tr("The export failed."), res.error)));
  };
  // TASKS.csv #4132 — the models in 3D as soon as a run ends (they waited for a button below the plots); a station the file gives no elevation
  // (Maxwell writes ELEV 0.000 when the surveyor gave none) stands on the project's terrain. -> { text, error }
  const placeModels = (result, pick) => {
    const name = `${data.name} · TEM 1D model`;
    const z = Float64Array.from({ length: data.n }, (_, i) => (data.z && Number.isFinite(data.z[i]) ? data.z[i] : terrain ? terrainElevationAt(terrain, data.x[i], data.y[i]) : NaN));
    const { rows, noZ, every } = modelPoints({ x: data.x, y: data.y, z }, result, { pick, src: name });
    if (!rows.length) return { error: true, text: tr("The models cannot be placed in 3D: no elevation in the file or terrain.") };
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
    updateGeophysSurvey(name, { method: "tem1d_cond", units: SURVEY_METHODS.tem1d_cond.units });
    return { text: (every > 1 ? tr("Added \"{name}\": {n} points (log₁₀ mS/m) under every {k}th station, above each one's depth of investigation.", { name, n: rows.length.toLocaleString(), k: every }) : tr("Added \"{name}\": {n} points (log₁₀ mS/m) under the stations, above each one's depth of investigation.", { name, n: rows.length.toLocaleString() })) + (noZ ? " " + tr("{k} station(s) without a ground elevation were left out.", { k: noZ }) : "") };
  };

  const set = (patch) => save({ ...st, ...patch });
  const setWave = (k, patch) => set({ wave: st.wave.map((w, j) => (j === k ? { ...w, ...patch } : w)) });
  return (
    <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid var(--color-border)" }}>
      <div style={{ fontWeight: 600, fontSize: "var(--font-size-sm)", marginBottom: 6 }}>{tr("1D inversion: conductivity against depth")}</div>
      <div style={rowS}><span>{tr("System")}</span>
        <select value={st.geom} onChange={(e) => set({ geom: e.target.value })} style={{ ...smallSel, maxWidth: 190 }} aria-label={tr("TEM system geometry")}>
          <option value="vmd">{tr("Airborne: the loop as a dipole, receiver offset")}</option>
          <option value="cloop">{tr("Airborne: a loop of the frame's area, receiver offset")}</option>
          <option value="loop">{tr("Ground: central loop")}</option>
        </select>
      </div>
      {st.geom === "cloop" && <div style={rowS}><span>{tr("Loop area (m²)")}</span><NumberInput allowEmpty min={1} value={st.area} onChange={(v) => set({ area: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Loop area (m²)")} /></div>}
      <div style={rowS}>
        {st.geom !== "loop" ? <><span>{tr("Receiver offset (m)")}</span><NumberInput allowEmpty min={0.1} value={st.r} onChange={(v) => set({ r: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Receiver offset (m)")} /></>
          : <><span>{tr("Loop radius (m)")}</span><NumberInput allowEmpty min={0.1} value={st.a} onChange={(v) => set({ a: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Loop radius (m)")} /></>}
      </div>
      <div style={rowS}><span>{tr("Height above ground")}</span>
        <span style={{ display: "flex", gap: 4 }}>
          <select value={st.heightsCol} onChange={(e) => set({ heightsCol: e.target.value })} style={{ ...smallSel, maxWidth: 120 }} aria-label={tr("Column of the height above ground")}>
            <option value="">{tr("one height")}</option>
            {data.columns.filter((c) => /alt|height|agl/i.test(String(c))).map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          {!st.heightsCol && <NumberInput allowEmpty min={0} value={st.h} onChange={(v) => set({ h: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Height above ground (m)")} />}
        </span>
      </div>
      {groups.map((g, k) => (
        <div key={g.prefix} style={{ ...rowS, flexWrap: "wrap" }}>
          <span style={{ minWidth: 70 }}>{g.prefix}</span>
          <select value={st.wave[k].preset} onChange={(e) => { const p = WAVEFORM_PRESETS[e.target.value]; setWave(k, { preset: e.target.value, onMs: p.onMs, rampUs: p.rampUs }); }} style={{ ...smallSel, maxWidth: 180 }} aria-label={tr("Waveform of {m}", { m: g.prefix })}>
            {Object.entries(WAVEFORM_PRESETS).map(([v, p]) => <option key={v} value={v}>{tr(p.label)}</option>)}
          </select>
          {st.wave[k].preset !== "table" && st.wave[k].onMs != null && <span style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-xs)" }}>
            {tr("on (ms)")}<NumberInput min={0.01} value={st.wave[k].onMs} onChange={(v) => setWave(k, { onMs: v })} style={{ ...num, width: 52 }} aria-label={tr("On-time of {m} (ms)", { m: g.prefix })} />
            {tr("ramp-off (µs)")}<NumberInput min={0} value={st.wave[k].rampUs} onChange={(v) => setWave(k, { rampUs: v })} style={{ ...num, width: 52 }} aria-label={tr("Ramp-off of {m} (µs)", { m: g.prefix })} />
          </span>}
          {st.wave[k].preset === "table" && <div style={{ width: "100%" }}>
            <textarea value={st.wave[k].table || ""} onChange={(e) => setWave(k, { table: e.target.value })} rows={4} spellCheck={false} style={{ ...smallSel, width: "100%", fontFamily: "var(--font-mono, monospace)", fontSize: "var(--font-size-xs)", boxSizing: "border-box" }}
              aria-label={tr("Waveform table of {m}", { m: g.prefix })} placeholder={tr("time (s), current: one pair a line, from the start of the ramp-down")} />
            <div style={note}>{tables[k]?.error ? tr(tables[k].error) : tables[k]?.waveform ? tr("{n} points; the turn-off ends {us} µs after the table's zero.", { n: tables[k].n, us: fmt(tables[k].rampUs) }) : ""}</div>
          </div>}
          <details style={{ width: "100%", fontSize: "var(--font-size-xs)" }}>
            <summary style={{ cursor: "pointer" }}>{tr("From the survey report ({m})", { m: g.prefix })}</summary>
            <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: 4, alignItems: "center", marginTop: 4 }}>
              <span>{tr("Base frequency (Hz)")}</span><NumberInput allowEmpty min={1} value={st.wave[k].baseFreq} placeholder={tr("one pulse")} onChange={(v) => setWave(k, { baseFreq: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Base frequency of {m} (Hz)", { m: g.prefix })} />
              <span>{tr("Gate time shift (µs)")}</span><NumberInput allowEmpty value={st.wave[k].shiftUs} placeholder="0" onChange={(v) => setWave(k, { shiftUs: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Gate time shift of {m} (µs)", { m: g.prefix })} />
              <span>{tr("Front gate (µs)")}</span><NumberInput allowEmpty value={st.wave[k].frontUs} placeholder={tr("end of turn-off")} onChange={(v) => setWave(k, { frontUs: (v == null ? "" : String(v)) })} style={{ ...num, width: 90 }} aria-label={tr("Front gate of {m} (µs)", { m: g.prefix })} />
              <span>{tr("Gate widths (µs, one a gate)")}</span><input type="text" value={st.wave[k].widthsUs} placeholder={tr("none")} onChange={(e) => setWave(k, { widthsUs: e.target.value })} style={{ ...num, width: 90 }} aria-label={tr("Gate widths of {m} (µs)", { m: g.prefix })} />
            </div>
            <div style={{ ...note, marginTop: 4 }}>{tr("The base frequency adds earlier half-periods' pulses (bipolar transmitter); the shift corrects the gate times. Gates before the front gate are left out.")}</div>
          </details>
        </div>
      ))}
      {sysErr && <div role="alert" style={{ ...note, color: "var(--color-warn-text)", marginBottom: 6 }}>{tr(sysErr)}</div>}
      <div style={rowS}><span>{tr("Stations")}</span>
        <select value={st.every} onChange={(e) => set({ every: Number(e.target.value) })} style={smallSel} aria-label={tr("Every Nth station")}>
          {EVERY.map((k) => <option key={k} value={k}>{k === 1 ? tr("every station") : tr("every {k}th station (a first look)", { k })}</option>)}
        </select>
      </div>
      {busy ? (
        <div role="status" style={{ ...note, display: "flex", alignItems: "center", gap: 6, marginBottom: 6 }}>
          <span style={{ flex: 1 }}>{busy.text}{Number.isFinite(busy.eta) ? " " + tr("About {m} min left.", { m: Math.max(1, Math.round(busy.eta / 60)) }) : ""}</span>
          <button className="gs-btn" type="button" onClick={() => ctl.current?.abort()}>{tr("Cancel")}</button>
        </div>
      ) : (
        <button className="gs-btn gs-btn--primary gs-btn--block" /* #4070: the Inversion step's gold primary */ style={{ justifyContent: "center" }} type="button" disabled={!ready} onClick={run} title={ready ? undefined : tr("Type the gate times first")}>{tr("Invert the stations (Python engine)")}</button>
      )}
      {/* TASKS.csv #4089 — every other setting has its answer filled in from the file or the system: behind Fine-tune…, below the gold button */}
      <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="tem-invert" changes={changedOf((() => { const f = fresh(); return [["Receiver above the transmitter (m)", `${st.rzCol}|${st.rz}`, `${f.rzCol}|${f.rz}`], ["Receiver low-pass filters (kHz)", st.filters, f.filters], ["Gate times start at", st.timeZero, f.timeZero], ["Data unit", st.unit ?? "", f.unit ?? ""], ["Weigh by the file's STD columns", !!st.useStd, !!f.useStd], ["Uncertainty (%)", st.errRel ?? "", f.errRel ?? ""], ["Layers", `${st.layers.n}|${st.layers.first}|${st.layers.bottom}`, `${f.layers.n}|${f.layers.first}|${f.layers.bottom}`], ["Tie to the neighbouring soundings", st.lateral ?? 0, f.lateral ?? 0]]; })())} style={{ marginTop: 6, fontSize: "var(--font-size-sm)" }}>
        {st.geom !== "loop" && <div style={rowS}><span>{tr("Receiver above the transmitter (m)")}</span>
          <span style={{ display: "flex", gap: 4 }}>
            {rxc && st.heightsCol && <select value={st.rzCol} onChange={(e) => set({ rzCol: e.target.value })} style={{ ...smallSel, maxWidth: 120 }} aria-label={tr("Where the receiver's height comes from")}>
              <option value="">{tr("one value")}</option>
              <option value={rxc}>{tr("{c} less the height", { c: rxc })}</option>
            </select>}
            {!(rxc && st.heightsCol && st.rzCol) && <NumberInput allowEmpty min={-20} max={20} value={st.rz} onChange={(v) => set({ rz: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Receiver above the transmitter (m)")} />}
          </span>
        </div>}
        {st.geom !== "loop" && (tiltc.pitch || tiltc.roll) && <label style={{ ...rowS, justifyContent: "flex-start", gap: 4, fontSize: "var(--font-size-xs)" }}>
          <input type="checkbox" checked={!!st.useTilt} onChange={(e) => set({ useTilt: e.target.checked })} />{tr("Use the frame's tilt ({c}): each reading scaled by the cosines of pitch and roll; without a receiver height column, the receiver's height from the pitch", { c: [tiltc.pitch, tiltc.roll].filter(Boolean).join(", ") })}
        </label>}
        <div style={rowS}><span>{tr("Receiver low-pass filters (kHz)")}</span>
          <input type="text" value={st.filters} placeholder={tr("none")} onChange={(e) => set({ filters: e.target.value })} style={{ ...num, width: 90 }} aria-label={tr("Receiver low-pass filters (kHz)")} />
        </div>
        {parsedFilters?.length > 0 && <label style={{ ...rowS, justifyContent: "flex-start", gap: 4, fontSize: "var(--font-size-xs)" }}>
          <input type="checkbox" checked={st.coil2 !== false} onChange={(e) => set({ coil2: e.target.checked })} />{tr("The first filter is the receiver coil's: second order (a coil is a resonant circuit)")}
        </label>}
        <div style={{ ...note, marginBottom: 6 }}>{tr("The presets are approximate: check the on-time and the ramp-off against the survey report (they move the early gates).")} {tr("For a fit to the noise, take the waveform table, base frequency, filters, loop and receiver position from the survey report.")}</div>
        <div style={rowS}><span>{tr("Gate times start at")}</span>
          <select value={st.timeZero} onChange={(e) => set({ timeZero: e.target.value })} style={{ ...smallSel, maxWidth: 190 }} aria-label={tr("When the gate times start")}>
            <option value="rampEnd">{tr("the end of the turn-off")}</option>
            <option value="rampStart">{tr("the start of the ramp-down")}</option>
          </select>
        </div>
        <div style={{ ...note, marginBottom: 6 }}>{tr("Guess: {v}", { v: tr(tz.reason) })}</div>
        <div style={rowS}><span>{tr("Data unit")}</span>
          <select value={st.unit} onChange={(e) => set({ unit: e.target.value })} style={{ ...smallSel, maxWidth: 190 }} aria-label={tr("Unit of the readings")}>
            <option value="SI">{tr("V/(A·m⁴) (SI)")}</option><option value="pV">{tr("pV/(A·m⁴)")}</option>
            <option value="pT/A">{tr("pT/A (B-field)")}</option><option value="nT/A">{tr("nT/A (B-field)")}</option>{/* #4132 */}
          </select>
        </div>
        <div style={{ ...note, marginBottom: 6 }}>{isBUnit(st.unit) ? tr("B-field: inverted as B, each reading divided by the loop's moment per amp ({m} m²).", { m: fmt((st.geom === "loop" ? Math.PI * (Number(st.a) || 20) ** 2 : st.geom === "cloop" ? Number(st.area) || 314 : NaN) * fsg.turns) }) : tr("Guess: {v}", { v: tr(ug.reason, { v: sci(ug.early) }) })}</div>
        <div style={rowS}>
          {noiseMats.every(Boolean) ? <label style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={!!st.useStd} onChange={(e) => set({ useStd: e.target.checked })} />{tr("Weigh by the file's STD columns")}</label>
            : <span>{tr("Uncertainty (%)")}</span>}
          {(!st.useStd || !noiseMats.every(Boolean)) && <NumberInput allowEmpty min={0.1} max={100} value={st.errRel} onChange={(v) => set({ errRel: (v == null ? "" : String(v)) })} style={num} aria-label={tr("Uncertainty of every reading (%)")} />}
        </div>
        {hasFloor && <label style={{ ...rowS, justifyContent: "flex-start", gap: 4, fontSize: "var(--font-size-xs)" }}>{/* #4142 */}
          <input type="checkbox" checked={st.useFloor !== false} onChange={(e) => set({ useFloor: e.target.checked })} />{tr("Add the file's NOISE to each reading's uncertainty: late gates below it count for little")}
        </label>}
        <div style={rowS}><span>{tr("Layers")}</span>
          <span style={{ display: "flex", gap: 4, alignItems: "center", fontSize: "var(--font-size-xs)" }}>
            <NumberInput allowEmpty min={2} max={40} step={1} value={st.layers.n} onChange={(v) => set({ layers: { ...st.layers, n: (v == null ? "" : String(v)) } })} style={{ ...num, width: 44 }} aria-label={tr("Number of layers")} />
            {tr("first (m)")}<NumberInput allowEmpty min={0.5} value={st.layers.first} onChange={(v) => set({ layers: { ...st.layers, first: (v == null ? "" : String(v)) } })} style={{ ...num, width: 44 }} aria-label={tr("First layer's thickness (m)")} />
            {tr("to (m)")}<NumberInput allowEmpty min={10} value={st.layers.bottom} onChange={(v) => set({ layers: { ...st.layers, bottom: (v == null ? "" : String(v)) } })} style={{ ...num, width: 52 }} aria-label={tr("Depth of the last layer's top (m)")} />
          </span>
        </div>
        <div style={rowS}><span>{tr("Tie to the neighbouring soundings")}</span>
          <select value={st.lateral ?? 0} onChange={(e) => set({ lateral: Number(e.target.value) })} style={smallSel} aria-label={tr("Tie to the neighbouring soundings")}>
            {TIES.map((t) => <option key={t.v} value={t.v}>{tr(t.label)}</option>)}
          </select>
        </div>
        {Number(st.lateral) > 0 && <div style={{ ...note, marginBottom: 6 }}>{tr("Ties each sounding to neighbours up to three stations (500 m) away, smoothing the section. About twice as long, and it can worsen the fit.")}</div>}
        <details open={!!(st.priorText || st.freeH || st.freeRz)} style={{ marginBottom: 6, fontSize: "var(--font-size-sm)" }}>
          <summary style={{ cursor: "pointer" }}>{tr("Reference model and geometry (priors)")}</summary>
          <div style={{ ...note, margin: "4px 0" }}>{tr("A reference model, a line per depth: from (m), resistivity (ohm m), uncertainty in decades (0.3 = factor 2). Layers are pulled toward it. Empty: none.")}</div>
          <textarea value={st.priorText || ""} onChange={(e) => set({ priorText: e.target.value })} rows={3} spellCheck={false} style={{ ...smallSel, width: "100%", fontFamily: "var(--font-mono, monospace)", fontSize: "var(--font-size-xs)", boxSizing: "border-box" }}
            aria-label={tr("Reference model: depth, resistivity, uncertainty")} placeholder={tr("depth (m), resistivity (ohm m), uncertainty (decades)")} />
          <div role={priorParsed.error ? "alert" : undefined} style={{ ...note, color: priorParsed.error ? "var(--color-warn-text)" : note.color }}>{priorParsed.error ? tr(priorParsed.error) : priorParsed.rows.length ? (priorParsed.rows.length === 1 ? tr("One row read.") : tr("{n} rows read.", { n: priorParsed.rows.length })) : ""}</div>
          <div style={{ ...rowS, marginTop: 4 }}>
            <label style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={!!st.freeH} onChange={(e) => set({ freeH: e.target.checked })} />{tr("Solve for the height")}</label>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-xs)", whiteSpace: "nowrap", flexShrink: 0 }}>{tr("± (m)")}<NumberInput allowEmpty min={0.01} max={50} value={st.hSd ?? 1} disabled={!st.freeH} onChange={(v) => set({ hSd: (v == null ? "" : String(v)) })} style={{ ...num, width: 52 }} aria-label={tr("Uncertainty of the file's height (m)")} /></span>
          </div>
          {st.geom !== "loop" && <div style={rowS}>
            <label style={{ display: "flex", alignItems: "center", gap: 4 }}><input type="checkbox" checked={!!st.freeRz} onChange={(e) => set({ freeRz: e.target.checked })} />{tr("Solve for the receiver's height above the loop")}</label>
            <span style={{ display: "flex", alignItems: "center", gap: 4, fontSize: "var(--font-size-xs)", whiteSpace: "nowrap", flexShrink: 0 }}>{tr("± (m)")}<NumberInput allowEmpty min={0.01} max={50} value={st.rzSd ?? 0.5} disabled={!st.freeRz} onChange={(v) => set({ rzSd: (v == null ? "" : String(v)) })} style={{ ...num, width: 52 }} aria-label={tr("Uncertainty of the receiver's height above the loop (m)")} /></span>
          </div>}
          <div style={note}>{tr("Starts from the file's height, held by your uncertainty; each one solved adds 40 % run time. Trades off with shallow conductivity: default ±1 m.")}</div>
        </details>
      </AdvancedFold>
      {msg && (msg.level ? <PaneMsg msg={msg} style={{ ...note, margin: "4px 0 8px" }} /> : <div role={msg.info ? "status" : "alert"} style={{ ...note, color: msg.info ? "var(--color-text-secondary)" : "var(--color-warn-text)", margin: "4px 0 8px" }}>{msg.text}</div>)}
      {R && lineStations.length > 0 && (<>
        <Section stations={lineStations} result={R} bottom={bottomDraw} sel={sel} onPick={(j) => set({ sel: j })} fadeSd={R.sdLog ? Number(st.fadeSd) || 0 : 0} />
        {R.sdLog && <div style={rowS}><span>{tr("Fade layers more uncertain than")}</span>
          <select value={st.fadeSd ?? 0} onChange={(e) => set({ fadeSd: Number(e.target.value) })} style={smallSel} aria-label={tr("Fade layers more uncertain than")}>
            <option value={0}>{tr("Off")}</option>
            {[0.1, 0.2, 0.3, 0.5].map((v) => <option key={v} value={v}>{tr("{v} decades", { v })}</option>)}
          </select>
        </div>}
        <div style={{ ...note, margin: "3px 0 6px" }}>{tr("Red conductive, blue resistive; below the dashed depth of investigation, a guess. 1D is wrong under a 3D conductor.")}</div>
        {fit && <>
          <div style={{ fontSize: "var(--font-size-sm)", marginBottom: 4 }}>{tr("Station {i}: misfit (chi) {c}, depth of investigation {d} m", { i: fit.station + 1, c: fmt(R.chi[sel]), d: fmt(R.doi[sel]) })}</div>
          {stationExtra && <div style={{ ...note, marginBottom: 4 }}>{stationExtra}</div>}
          <Fit times={fit.times} obs={fit.obs} pred={fit.pred} />
        </>}
        <button className="gs-btn gs-btn--block" style={{ justifyContent: "center", marginTop: 8 }} type="button" onClick={exportCsv}>{tr("Export the models (CSV)")}</button>
      </>)}
      {R && !lineStations.length && <div style={note}>{tr("No model on this line: pick another line, or run with every station.")}</div>}
    </div>
  );
}
