// TASKS.csv #1986 — the Geophysics tab's FDEM 1D pane: ground loop-loop EM soundings (DUALEM, GEM-2, an Aarhus Workbench export)
// inverted one sounding at a time for conductivity against depth in the Python engine (app/geophys/em1d.py), a section along each
// line with the depth of investigation, each sounding's data against the model's, and the models in 3D as a point survey.
// An Aarhus Workbench *_inv.xyz is read as a result (no inversion); read beside its *_dat.xyz it is drawn against GeoStrix's own.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Layers, Play, Upload } from "./icons.js";
import { isWorkbenchXyz, parseWorkbenchXyz, fdemFromWorkbenchDat, fdemFromWorkbenchInv, fdemFromCsv, resampleAlongPath, alongLine, em1dRequest, modelPoints, layersOf, valueAxis } from "../lib/fdem.js";
import { reprojectXY, crsName } from "../lib/reproject.js";
import { xyOntoGrid, untiedPlace } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { adoptImportCrs } from "../lib/adoptCrs.js"; // TASKS.csv #4966 — the project's CRS only when it is set
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { runEm1dJob } from "../lib/desktopJobs.js"; // TASKS.csv #4712: out of desktop.js
import { arrMax, arrMin, percentile } from "../lib/arrayStats.js";
import { sectionColourRange } from "../lib/emSection.js";
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5351
import PaneMsg from "./PaneMsg.jsx";
import { useStopped } from "./StoppedWhy.jsx";
import CardPane, { Chip, titleAndSub } from "./CardPane.jsx"; // TASKS.csv #5779 — cards in place of #4070's steps
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import MoreFold from "./MoreFold.jsx";
import { PanelFigures, PickBox, Squares, UnitBox, splitUnit } from "./tileParts.jsx";
import InResultArea from "./InResultArea.jsx"; // TASKS.csv #1199 — the section in the main area
import { ColourScale, Frame, Gap, GRID, KeyMark, Plot, PlotHead, Stepper, TICK, ticks, useRoom, useWidth } from "./soundingParts.jsx";
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 G4 — '0,05' and '0.05' both read
import { across, acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340
import { useAskCrs } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { useStore } from "../lib/store.jsx";
import { useKeptPane, keptRef, scopeOf } from "../lib/keptState.js"; // TASKS.csv #5477, #5476
import { noJob, landed } from "../lib/projectJobs.js"; // TASKS.csv #5477

// conductive red, resistive blue (the way conductivity sections are read)
const RAMP = ["#2166ac", "#67a9cf", "#d1e5f0", "#fddbc7", "#ef8a62", "#b2182b"];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampRgb(t) {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(u)), f = u - i;
  const a = hex(RAMP[i]), b = hex(RAMP[i + 1]);
  return a.map((v, k) => Math.round(v + (b[k] - v) * f));
}
const fmt = (v) => (v == null || !Number.isFinite(v) ? "–" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Number(v.toPrecision(3)).toLocaleString());
const TIES = [{ v: 0, label: "None: each sounding alone" }, { v: 0.3, label: "Weak" }, { v: 1, label: "Medium" }, { v: 3, label: "Strong" }];
// the pane's state between visits (the tab unmounts it) is kept per project (#5477): a run is not lost by looking elsewhere
const NONE = { survey: null, reference: null, raw: null, result: null, pick: null, settings: null };
const topsOf = (thick) => { const t = [0]; for (const d of thick) t.push(t[t.length - 1] + d); return t; };

// TASKS.csv #5779 (group 14) — the ground's colours as a picture: painted on a canvas that is never on the page, then shown as an image, so thousands of soundings stay one element. The
// canvas on the page this replaces came out empty in one tall picture of side 1's (its box was there); three runs in the app did not show it again, so the cause is not known. An image
// does not depend on what a canvas on the page still holds.
function sectionPicture(w, h, paint) {
  if (typeof document === "undefined" || !document.createElement) return null;
  const c = document.createElement("canvas"), dpr = Math.min(3, Math.max(1, window.devicePixelRatio || 1)), g = c.getContext?.("2d");
  if (!g) return null;
  c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); g.scale(dpr, dpr);
  paint(g);
  return c.toDataURL();
}

function Section({ dist, ks, result, range, selected, onPick, h }) {
  const [box, w] = useWidth(960), pl = 48, pr = 6, pt = 6, pb = 24, iw = w - pl - pr, ih = h - pt - pb;
  const tops = useMemo(() => topsOf(layersOf(result, -1)), [result.thick]); // the deepest grid: the axis
  const maxD = tops[tops.length - 1] * 1.08;
  const d0 = dist[ks[0]] ?? 0, d1 = Math.max(d0 + 1, dist[ks[ks.length - 1]] ?? 1);
  const sx = (d) => ((d - d0) / (d1 - d0)) * iw, sy = (z) => (z / maxD) * ih;
  const picture = useMemo(() => sectionPicture(iw, ih, (g) => {
    ks.forEach((j, n) => { // a sounding's column reaches halfway to its neighbours
      const cond = result.condMs[j]; if (!cond) return;
      const x0 = n ? (sx(dist[ks[n - 1]]) + sx(dist[j])) / 2 : 0, x1 = n + 1 < ks.length ? (sx(dist[j]) + sx(dist[ks[n + 1]])) / 2 : iw;
      const doi = result.doi?.[j], own = topsOf(layersOf(result, j)); // #4951
      cond.forEach((v, i) => {
        if (v == null || !(v > 0)) return;
        const y0 = sy(own[i]), y1 = i + 1 < own.length ? sy(own[i + 1]) : ih, part = [x0, y0, Math.max(1, x1 - x0 + 0.5), y1 - y0 + 0.5];
        const c = rampRgb((Math.log10(v) - range.lo) / (range.hi - range.lo || 1)), pale = Number.isFinite(doi) && own[i] >= doi; // mixed with white, not laid over: no seams between cells
        g.fillStyle = `rgb(${(pale ? c.map((q) => Math.round(q * 0.45 + 255 * 0.55)) : c).join(",")})`; g.fillRect(...part);
      });
    });
  }), [result, ks, dist, range, iw, ih]);
  const doi = []; // the depth of investigation, in one line for each run of soundings that have one
  let on = false; for (const j of ks) { const v = result.doi?.[j]; if (!Number.isFinite(v)) { on = false; continue; } doi.push(`${on ? "L" : "M"}${(pl + sx(dist[j])).toFixed(1)} ${(pt + Math.min(ih, sy(v))).toFixed(1)}`); on = true; }
  const pick = (e) => {
    const r = e.currentTarget.getBoundingClientRect(), d = d0 + (((e.clientX - r.left) * (w / r.width) - pl) / iw) * (d1 - d0);
    let best = ks[0], bd = Infinity; for (const j of ks) { const q = Math.abs(dist[j] - d); if (q < bd) { bd = q; best = j; } }
    onPick(best);
  };
  const at = selected != null && dist[selected] != null ? pl + sx(dist[selected]) : null;
  return (
    <Plot boxRef={box} w={w} h={h} onClick={pick} cursor="crosshair" label={tr("Conductivity against depth along the line; black: the depth of investigation, paler below it")}>
      {picture && <image href={picture} x={pl} y={pt} width={iw} height={ih} preserveAspectRatio="none" />}
      <path d={doi.join("")} fill="none" stroke="#111" strokeWidth="1.5" />
      <Frame x={pl} y={pt} w={iw} h={ih} />
      {ticks(0, maxD, Math.max(2, ih / 45)).map((z) => <g key={z}><line x1={pl - 4} x2={pl} y1={pt + sy(z)} y2={pt + sy(z)} stroke={TICK} /><text x={pl - 6} y={pt + sy(z) + 4} textAnchor="end">{fmt(z)}</text></g>)}
      <text x={12} y={pt + ih / 2 + 4} textAnchor="middle">m</text>
      <text x={pl} y={h - 7}>0</text><text x={w - pr} y={h - 7} textAnchor="end">{across(fmt(d1 - d0))}</text>
      {at != null && <line x1={at} x2={at} y1={pt} y2={pt + ih} stroke="#000" strokeDasharray="3 2" />}
    </Plot>
  );
}

// a sounding's model against depth; the Aarhus Workbench one, when there is one, in grey dashes
function ModelPlot({ result, other, j, k, h }) {
  const [box, w] = useWidth(376), pl = 48, pr = 8, pt = 6, pb = 36;
  const tops = topsOf(layersOf(result, j)), refTops = other ? topsOf(layersOf(other, k)) : null; // #4951
  const maxD = Math.max(tops[tops.length - 1], refTops ? refTops[refTops.length - 1] : 0) * 1.08;
  const prof = (c, t) => (c || []).map((v, i) => (v > 0 ? [Math.log10(v), t[i], i + 1 < t.length ? t[i + 1] : maxD] : null)).filter(Boolean);
  const a = prof(result.condMs?.[j], tops), b = other ? prof(other.condMs?.[k], refTops) : [];
  const all = [...a, ...b].map((p) => p[0]);
  if (!all.length) return <div className="cp-note">{tr("No model for this sounding (no usable readings).")}</div>;
  const lo = Math.floor(Math.min(...all) * 2) / 2, hi = Math.max(lo + 0.5, Math.ceil(Math.max(...all) * 2) / 2);
  const sx = (v) => pl + ((v - lo) / (hi - lo)) * (w - pl - pr), sy = (z) => pt + (z / maxD) * (h - pt - pb);
  const steps = (p) => p.map(([v, z0, z1]) => `${sx(v)},${sy(z0)} ${sx(v)},${sy(z1)}`).join(" ");
  const doi = result.doi?.[j], y = Number.isFinite(doi) ? sy(Math.min(doi, maxD)) : null, near = a.filter(([, z0, z1]) => z0 <= doi + maxD * 0.03 && z1 >= doi - maxD * 0.2), left = near.length > 0 && near.reduce((q, p) => q + p[0], 0) / near.length > (lo + hi) / 2; // its name on the side the curve leaves free
  return (
    <Plot boxRef={box} w={w} h={h} label={tr("Conductivity against depth at the sounding, and its readings against the model's")}>
      {ticks(0, maxD, Math.max(2, (h - pt - pb) / 22)).map((z) => <g key={z}><line x1={pl} x2={w - pr} y1={sy(z)} y2={sy(z)} stroke={GRID} /><text x={pl - 5} y={sy(z) + 4} textAnchor="end">{fmt(z)}</text></g>)}
      <text x={12} y={(pt + h - pb) / 2 + 4} textAnchor="middle">m</text>
      {[lo, (lo + hi) / 2, hi].map((v, i) => <text key={v} x={sx(v)} y={h - pb + 15} textAnchor={["start", "middle", "end"][i]}>{fmt(10 ** v)}</text>)}
      <text x={(pl + w - pr) / 2} y={h - 4} textAnchor="middle">mS/m</text>
      {b.length > 0 && <polyline points={steps(b)} fill="none" stroke={REF} strokeWidth="1.6" strokeDasharray="4 2" />}
      <polyline points={steps(a)} fill="none" stroke={MODEL} strokeWidth="2" />
      {y != null && <g><line x1={pl} x2={w - pr} y1={y} y2={y} stroke="#111" strokeDasharray="4 3" /><text x={left ? pl + 4 : w - pr - 4} y={y < pt + 16 ? y + 14 : y - 5} fill="#111" textAnchor={left ? "start" : "end"}>{`DOI ${fmt(doi)} m`}</text></g>}
      <Frame x={pl} y={pt} w={w - pl - pr} h={h - pt - pb} />
    </Plot>
  );
}
const MODEL = "#b2182b", REF = "#7a8794";

// each coil's reading against what the model gives for it
function ReadingsPlot({ result, j, k, survey, used, h }) {
  const [box, w] = useWidth(560), pr = 12, pt = 6, pb = 36;
  const obs = survey?.data?.[k] || [], pred = result.pred?.[j] || [], eca = survey.kind === "eca";
  const pairs = used.map((u, n) => (eca ? { label: `${u.c.geom} ${u.c.sep} m`, o: obs[u.i], p: pred[n] } : { label: `${Math.round(u.c.freq / 100) / 10} kHz Q`, o: obs[2 * u.i + 1], p: pred[2 * n + 1] }));
  const vals = pairs.flatMap((q) => [q.o, q.p]).filter((v) => v != null && Number.isFinite(v)), pl = 14 + Math.max(4, ...pairs.map((q) => q.label.length)) * 7;
  const axis = valueAxis(vals, pl + 6, w - pr - 14), bx = axis.at, lo = arrMin([0, ...vals]), hi = arrMax([0, ...vals]); // #5502
  const tall = Math.max(h, pt + pb + 14 * pairs.length), step = (tall - pt - pb) / Math.max(1, pairs.length);
  return (
    <Plot boxRef={box} w={w} h={tall} label={tr("Conductivity against depth at the sounding, and its readings against the model's")}>
      {ticks(lo, hi, Math.max(2, (w - pl) / 70)).map((v) => <g key={v}><line x1={bx(v)} x2={bx(v)} y1={pt} y2={tall - pb} stroke={GRID} /><text x={bx(v)} y={tall - pb + 15} textAnchor="middle">{fmt(v)}</text></g>)}
      {axis.zero != null && <line x1={axis.zero} x2={axis.zero} y1={pt} y2={tall - pb} stroke={TICK} strokeDasharray="2 2" />}
      <text x={(pl + w - pr) / 2} y={tall - 4} textAnchor="middle">{eca ? "mS/m" : "ppm"}</text>
      {pairs.map((q, n) => { const y = pt + (n + 0.5) * step, r = Math.min(9, step / 2 - 1); return (
        <g key={n}><text x={pl - 8} y={y + 4} textAnchor="end">{q.label}</text>
          {q.o != null && Number.isFinite(q.o) && <circle cx={bx(q.o)} cy={y} r={Math.min(4.5, r)} fill="#222" />}
          {q.p != null && Number.isFinite(q.p) && <line x1={bx(q.p)} x2={bx(q.p)} y1={y - r} y2={y + r} stroke={MODEL} strokeWidth="2.5" />}</g>); })}
      <Frame x={pl} y={pt} w={w - pl - pr} h={tall - pt - pb} />
    </Plot>
  );
}

export default function FdemPane({ layers, setLayers, geophysSurveys, updateGeophysSurvey, project, setEpsg, projectIsEmpty, pendingFiles = null, onPendingDone = null, onClose, resultSlot = null }) {
  const { getProjectToken, startProjectJob } = useStore(), asking = useAskCrs(project);
  const [st, setSt] = useKeptPane(scopeOf(getProjectToken()), "fdem.pane", NONE);
  const { survey, result, pick } = st;
  const s = st.settings || {};
  const set = (patch) => setSt((o) => ({ ...o, settings: { ...o.settings, ...patch } }));
  const scope = scopeOf(getProjectToken()); // #5476 — a run, its progress and how it ended stay with the project, not with this mounting
  const [msg, setMsg] = useKeptPane(scope, "fdem.msg", null);
  const [busy, setBusy] = useKeptPane(scope, "fdem.busy", false);
  const [progress, setProgress] = useKeptPane(scope, "fdem.progress", null);
  const [lineKey, setLineKey] = useState(null);
  const [sel, setSel] = useState(null);
  const [aboveDoi, setAboveDoi] = useState(true);
  const abort = keptRef(scope, "fdem.abort");
  const fileRef = useRef(null);

  const defaults = (sv) => {
    const maxSep = Math.max(...sv.coils.map((c) => Number(c.sep) || 0));
    const bottom = +(4 * maxSep).toFixed(1); // about what a loop-loop pair sees: a few coil separations down
    return { height: sv.height ?? "", errRel: 10, errAbs: sv.kind === "eca" ? 0.1 : 75, n: 20, bottom, first: +(bottom / 75).toFixed(2), lateral: 0, every: 1, spacing: 1 };
  };
  // positions into the project CRS: a Workbench file's own EPSG, a CSV's latitude / longitude, else its X / Y taken as the project's
  const place = (xs, ys, fromEpsg, target) => (fromEpsg && target && Number(fromEpsg) !== Number(target) ? xs.map((x, k) => { const q = reprojectXY(x, ys[k], fromEpsg, target); return q ? [q.x, q.y] : [NaN, NaN]; }) : xs.map((x, k) => [x, ys[k]]));

  const openFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true); setMsg({ info: true, text: tr("Reading {n} file(s)…", { n: files.length }) });
    const ask = asking();
    let reading = files[0].name; // the file being read, named when one cannot be
    await new Promise((r) => setTimeout(r, 0));
    try {
      let sv = null, inv = null, raw = null, notes = [], /* their text is a function: said in the language on screen */ heed = (text) => notes.push({ text, heed: true });
      for (const f of files) {
        reading = f.name;
        const text = await f.text();
        if (isWorkbenchXyz(text)) {
          const w = parseWorkbenchXyz(text);
          if (w.cols.includes("RHO_1")) inv = fdemFromWorkbenchInv(w, f.name); else sv = fdemFromWorkbenchDat(w, f.name);
        } else {
          const c = fdemFromCsv(text, f.name);
          raw = c; sv = { ...c, stations: null, data: null };
        }
      }
      const declared = sv?.epsg || inv?.epsg || (raw?.readings.lat ? 4326 : null);
      const r0 = raw?.readings, at = declared === 4326 && r0 ? { lon: r0.lon.find(Number.isFinite), lat: r0.lat.find(Number.isFinite) } : null;
      const crs = await adoptImportCrs({ project, projectIsEmpty, declaredEpsg: declared, fileName: files[0].name, at }); // #4966 — never the placeholder
      if (!crs) { setMsg(null); return; } // #5436 taken down; #5476: 'Reading…' is kept, so cleared here
      const { adopted, target } = crs;
      if (adopted) setEpsg(adopted);
      if (!declared) { // #6051
        const at = r0?.x ? r0 : (sv?.stations || inv?.stations);
        if (at?.x && await ask(files[0].name, Array.from(at.x, (x, k) => ({ x, y: at.y[k] }))) === undefined) { setMsg(null); return; }
      }
      let gridNote = ""; // #5304
      const placeStations = async (o) => { if (!o) return o; const onto = await xyOntoGrid(project, o.stations.x, o.stations.y, o.epsg); if (onto) gridNote = onto.note.trim(); const p = onto?.xy || place(o.stations.x, o.stations.y, o.epsg, target); return { ...o, stations: { ...o.stations, x: p.map((q) => q[0]), y: p.map((q) => q[1]) } }; };
      sv = sv && !raw ? await placeStations(sv) : sv;
      inv = await placeStations(inv);
      if (raw) {
        const r = raw.readings;
        const onto = r.lat && r.lon ? await xyOntoGrid(project, r.lon, r.lat, 4326) : null;
        if (onto && !onto.placed) throw new Error(untiedPlace()); // the readings are averaged along the path in metres: degrees made one sounding of them all
        if (onto) gridNote = onto.note.trim();
        raw.xy = onto ? onto.xy : r.lat && r.lon ? place(r.lon, r.lat, 4326, target) : r.x ? r.x.map((x, k) => [x, r.y[k]]) : null;
        if (!raw.xy) throw new Error(tr("{name} has no positions (latitude / longitude or X / Y columns).", { name: raw.name }));
        if (!onto) notes.push({ text: () => r.lat ? tr("Positions from the file's latitude and longitude (WGS 84), in {crs}.", { crs: `${crsName(target) || "?"} (EPSG:${target})` }) : tr("Positions from the file's {x} / {y}, taken as the project's coordinates: the file does not say its coordinate system.", { x: "X", y: "Y" }) /* #4966 — names no CRS: the project may have none */ });
        if (r.zFrom) { notes.unshift({ text: () => tr("Ground elevation from the column {col}.", { col: r.zFrom }) }); if (/alt/i.test(r.zFrom)) heed(() => tr("Check this GPS height against the terrain before trusting 3D depths: heights above the ellipsoid can differ from sea level by tens of metres.")); }
        else heed(() => tr("The file has no elevation column: the models can be drawn here, but not placed in 3D."));
      }
      if (gridNote) notes.push({ text: () => gridNote });
      const settings = defaults(sv || { coils: [{ sep: 4 }], kind: "eca" });
      const next = { survey: sv, reference: inv?.result || null, refStations: inv?.stations || null, raw, result: !sv && inv ? inv.result : null, pick: null, settings };
      if (raw) Object.assign(next, resampled(raw, next.survey, settings.spacing));
      if (sv && inv && next.survey.data.length !== inv.result.condMs.length) { next.reference = null; const b = next.survey.data.length; heed(() => tr("The models' file holds {a} soundings and the data's {b}: not drawn together.", { a: inv.result.condMs.length, b })); }
      if (!sv && inv) next.survey = { name: inv.name, kind: "eca", coils: [], stations: inv.stations, data: [], source: inv.source };
      setLineKey(null); setSel(null);
      if (inv) notes.push({ text: () => tr("{name}: Aarhus Workbench models, {n} soundings of {l} layers.", { name: inv.name, n: inv.result.condMs.length.toLocaleString(), l: inv.result.thick.length + 1 }) });
      if (inv?.badDepths) heed(() => tr("No layer depths: {n}.", { n: inv.badDepths.toLocaleString() }));
      if (sv && (sv.instrument === "GEM-2" || sv.kind === "ppm")) heed(() => tr("Quadrature only by default: the in-phase carries instrument offsets and the response to magnetic minerals. Tick it per frequency if the data were levelled."));
      setSt({ ...next, notes }); setMsg(null); // TASKS.csv #5779 — on the Soundings card
    } catch (err) {
      setMsg(describeError(runFailure(tr("Couldn't read {f}.", { f: reading }), err)));
    } finally { setBusy(false); }
  };
  function resampled(raw, sv, spacing) {
    const r = raw.readings, rs = resampleAlongPath(raw.xy, r.z, r.line, raw.data, { spacing: Math.max(0.1, Number(spacing) || 1) });
    return { survey: { ...sv, coils: sv.coils, kind: raw.kind, stations: rs.stations, data: rs.data, source: raw.source, instrument: raw.instrument, name: raw.name } };
  }
  const seen = useRef(null);
  useEffect(() => {
    if (!pendingFiles?.length || seen.current === pendingFiles) return;
    seen.current = pendingFiles;
    openFiles(pendingFiles).finally(() => onPendingDone?.());
  }, [pendingFiles]); // openFiles reads the current props; it runs once per drop

  const stations = survey?.stations;
  const dist = useMemo(() => (stations ? alongLine(stations) : []), [stations]);
  const resultStations = st.refStations && !survey?.data?.length ? st.refStations : stations;
  // the soundings the result holds, as indices into the survey
  const idx = useMemo(() => (result ? (pick || result.condMs.map((_, j) => j)) : []), [result, pick]);
  const lines = useMemo(() => [...new Set(idx.map((k) => resultStations?.line[k]))], [idx, resultStations]);
  const line = lines.includes(lineKey) ? lineKey : lines[0];
  const ksLine = useMemo(() => idx.map((k, j) => ({ k, j })).filter((o) => resultStations?.line[o.k] === line), [idx, line, resultStations]);
  const range = useMemo(() => (result ? sectionColourRange(result, result.condMs.map((_, j) => j)) : { lo: 0, hi: 1 }), [result]); // #5627
  const selJ = sel != null && ksLine.some((o) => o.j === sel) ? sel : ksLine[0]?.j;
  const used = (survey?.coils || []).map((c, i) => ({ c, i })).filter((u) => u.c.use);
  // TASKS.csv #5973 — why Invert did not start, or failed, over it
  const reasons = () => {
    const problems = [];
    if (!(Number(s.height) >= 0) || s.height === "") problems.push({ text: tr("Enter the height the instrument was carried at, above the ground (m): the readings depend on it."), to: { card: "data", need: "height" } });
    if (!used.length) problems.push({ text: tr("Tick at least one coil pair."), to: { card: "data", need: "coils" } });
    return problems;
  };
  const why = useStopped("fdem", { of: survey?.name, quiet: busy, failed: msg?.run && { ...msg, at: msg }, reasons });
  const sectionResult = useMemo(() => (result ? { ...result, condMs: reindex(result.condMs, idx, resultStations), doi: reindex(result.doi, idx, resultStations), ...(result.thickBy ? { thickBy: reindex(result.thickBy, idx, resultStations) } : {}) } : null), [result, idx, resultStations]);

  const run = async () => {
    if (reasons().length) { setMsg(null); why.stop(); return; }
    why.clear(); setMsg(null); // what the last try asked for
    const { pick: pk, request } = em1dRequest(survey, { height: s.height, errRel: Number(s.errRel) / 100, errAbs: Number(s.errAbs), layers: { n: Number(s.n), first: Number(s.first), bottom: Number(s.bottom) }, lateral: Number(s.lateral), every: Number(s.every) });
    const dropped = survey.kind === "eca" ? request.data.flat().filter((v) => v != null && v <= 0).length : 0;
    setBusy(true); setProgress({ message: tr("Starting the Python engine…") });
    const ctrl = new AbortController();
    abort.current = ctrl;
    // #5478 — a task of its project: named while it runs, stopped when that project is closed, and written only when that project is shown
    const label = tr("FDEM 1D"), job = startProjectJob ? startProjectJob({ label, cancel: () => ctrl.abort() }) : noJob(label);
    const t0 = Date.now();
    const res = await runEm1dJob(request, { signal: ctrl.signal, onProgress: setProgress }).catch((e) => ({ ok: false, error: e.message }));
    const here = await landed(job);
    job.end();
    setBusy(false); setProgress(null);
    if (!here) return;
    if (!res.ok) { setMsg(res.cancelled ? { info: true, text: tr("Cancelled.") } : { ...describeError(runFailure(tr("The inversion failed."), res.error)), run: true }); return; }
    const r = { ...res.data, from: "geostrix", dropped, seconds: Math.round((Date.now() - t0) / 1000) };
    setSt((o) => ({ ...o, result: r, pick: pk }));
    setMsg(null); // its figures are on the result card
  };

  const addTo3d = () => {
    const name = `${(survey?.name || "FDEM").replace(/\.[^.]+$/, "")} (1D models)`;
    const { rows, noZ, every } = modelPoints(resultStations, result, { pick: result.from === "workbench" ? null : pick, src: name, aboveDoi });
    if (!rows.length) { setMsg({ info: false, text: tr("No points to draw: the soundings have no ground elevation.") }); return; }
    setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
    updateGeophysSurvey(name, { method: "em1d_cond", units: SURVEY_METHODS.em1d_cond.units });
    setMsg({ info: true, text: [tr("{n} points in 3D as the point survey \"{name}\", coloured by log₁₀ conductivity (mS/m), at each layer's middle below the ground.", { n: rows.length.toLocaleString(), name }), aboveDoi ? tr("Only above each sounding's depth of investigation.") : "", every > 1 ? tr("One sounding in {k} drawn, to keep the points near {max} (all of them stay in the section here).", { k: every, max: (100000).toLocaleString() }) : "", noZ ? tr("{n} sounding(s) without a ground elevation were left out.", { n: noZ }) : ""].filter(Boolean).join(" ") });
  };
  const inThreeD = (layers?.geophys_pts || []).some((r) => /\(1D models\)$/.test(surveyKey(r)));

  const room = useRoom(423, 300, 8), ksSection = useMemo(() => ksLine.map((o) => o.k), [ksLine]), here = ksLine.findIndex((o) => o.j === selJ);
  const data = survey?.data?.length > 0, eca = survey?.kind === "eca", unit = eca ? "mS/m" : "ppm", base = data ? defaults(survey) : null;
  const long = ksLine.length ? dist[ksSection[ksSection.length - 1]] - dist[ksSection[0]] : 0, other = st.reference && st.reference !== result ? st.reference : null; // the reference is indexed by sounding
  const freqs = [...new Set((survey?.coils || []).map((c) => c.freq))], khz = (f) => `${+(f / 1000).toFixed(2)} kHz`;
  const chi = (result?.chi || []).filter(Number.isFinite), doi = (result?.doi || []).filter(Number.isFinite), ltr = (x) => <bdi dir="ltr">{x}</bdi>, under = (v) => ltr(`${Math.round((100 * chi.filter((c) => c <= v).length) / chi.length)} %`), fit = chi.length ? percentile(chi, 0.5) : null;
  const notes = st.notes || [], plain = [...notes.filter((n) => !n.heed), ...(st.raw ? [{ text: () => tr("{r} readings averaged into {n} soundings, one per {m} m of path.", { r: st.raw.readings.n.toLocaleString(), n: (survey.data?.length || 0).toLocaleString(), m: s.spacing }) }] : [])], howMany = tr("{n} soundings", { n: (survey?.stations?.x?.length || 0).toLocaleString() });
  const setCoil = (i, patch) => setSt((o) => ({ ...o, survey: { ...o.survey, coils: o.survey.coils.map((q, k) => (k === i ? { ...q, ...patch } : q)) } }));
  const plus = eca ? tr("plus (mS/m)") : tr("plus (ppm)"), perPath = acrossLabel(tr("One sounding per (m of path)")), openText = tr("Open soundings (CSV or Workbench .xyz)…"), [, pathUnit] = splitUnit(acrossLabel(tr("Sounding spacing (m)")));
  const dataCard = <>
    {survey && <div className="cp-chips"><Chip>{howMany}</Chip><Chip>{survey.source}</Chip>{data && <Chip title={eca ? tr("apparent conductivity, mS/m") : tr("in-phase and quadrature, ppm")}>{unit}</Chip>}</div>}
    {data && <div aria-label={tr("FDEM inversion settings")} role="group" className="cp-body">
      <div className="tl-field" data-need="coils"><span>{tr("Coil pairs")}{freqs.length === 1 && <> · <bdi dir="ltr">{khz(freqs[0])}</bdi></>}</span>
        <div style={{ display: "grid", gridTemplateColumns: eca && freqs.length === 1 ? "1fr 1fr" : "1fr", gap: "5px 8px" }}>
          {survey.coils.map((c, i) => (
            <div key={i} style={{ display: "flex", flexWrap: "wrap", gap: "3px 10px" }}>
              <label className="cp-tick" style={{ flex: 1 }}><input type="checkbox" checked={!!c.use} onChange={(e) => setCoil(i, { use: e.target.checked })} /><bdi dir="ltr">{`${c.geom} ${c.sep} m${freqs.length > 1 ? `, ${khz(c.freq)}` : ""}`}</bdi></label>
              {!eca && <label className="cp-tick" title={tr("Use the in-phase too (only if the data were levelled)")}><input type="checkbox" checked={!!c.inphase} onChange={(e) => setCoil(i, { inphase: e.target.checked })} />{tr("in-phase")}</label>}
            </div>))}
        </div>
      </div>
      <div className="tl-pair" data-need="height">
        <UnitBox label={tr("Sensor height (m)")} title={tr("Sensor height above the ground (m)")} min={0} step={0.05} value={s.height} placeholder={tr("required")} onChange={(v) => set({ height: (v == null ? "" : String(v)) })} />
        {st.raw && <label className="tl-field" title={perPath}><span>{splitUnit(perPath)[0]}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty min={0.1} step={0.5} value={s.spacing} aria-label={acrossLabel(tr("Sounding spacing (m)"))} onChange={(t) => { const v = (t == null ? "" : String(t)); setSt((o) => ({ ...o, ...resampled(o.raw, o.survey, v), settings: { ...o.settings, spacing: v }, result: null, pick: null })); }} /><i>{pathUnit}</i></div></label>}
      </div>
    </div>}
    {notes.filter((n) => n.heed).map((n, i) => <div key={i} className="cp-warn">{n.text()}</div>)}
    {plain.length > 0 && <div className="cp-note">{plain[0].text()}{plain.length > 1 && <MoreFold style={{ marginBottom: 0, lineHeight: 1.2 }}>{plain.slice(1).map((n, i) => <div key={i}>{n.text()}</div>)}</MoreFold>}</div>}
    <Squares items={[{ id: "open", Icon: Upload, label: survey ? tr("Open…") : openText, title: openText, disabled: busy, onClick: () => fileRef.current?.click() }]} />
    <input ref={fileRef} type="file" accept=".csv,.xyz,.txt" multiple style={{ display: "none" }} onChange={(e) => { openFiles(e.target.files); e.target.value = ""; }} />
  </>;
  const small = (label, box) => <div className="tl-box"><NumberInput allowEmpty aria-label={label} title={label} {...box} /></div>;
  const { title, sub } = titleAndSub(tr("FDEM 1D (DUALEM, GEM-2)"));

  // TASKS.csv #5779 (group 14) — cards in place of the three steps: the soundings and the errors, which close to one line after a run; the run's figures and the points for the
  // 3D view under them; the section over the picked sounding in the main area.
  return (
    <>
      <TaskPaneHeader title={title} sub={sub} helpId="fdem-1d" icon={Layers} tone="model" onClose={onClose} />
      <CardPane id="fdem" label={tr("FDEM 1D")}
        message={msg && !msg.run ? (msg.level ? <PaneMsg msg={msg} /> : { text: msg.text, level: msg.info ? "info" : "error" }) : null}
        steps={[
          { key: "data", label: tr("Soundings"), name: survey?.name, body: dataCard, sum: survey && <>{howMany}{data && <> · {tr("{n} coil pairs", { n: used.length })} · <bdi dir="ltr">{fmt(Number(s.height))} m</bdi></>}</> },
          ...(data ? [{ key: "fit", label: tr("Errors"), sum: <bdi dir="ltr">{`±${s.errRel || 0} % + ${s.errAbs || 0} ${unit}`}</bdi>, body: (<div className="tl-pair">
            <UnitBox label={tr("Of the reading (%)")} title={tr("Errors: % of the reading")} min={0} max={100} step={1} value={s.errRel} onChange={(v) => set({ errRel: (v == null ? "" : String(v)) })} />
            <label className="tl-field" title={tr("Absolute error")}><span>{splitUnit(plus)[0]}</span><div className="tl-box" dir="ltr"><NumberInput allowEmpty aria-label={plus} min={0} value={s.errAbs} onChange={(v) => set({ errAbs: (v == null ? "" : String(v)) })} /><i>{unit}</i></div></label>
          </div>) }] : []),
        ]}
        action={data ? { label: tr("Invert"), onClick: run, disabled: busy, icon: <Play size={14} /> } : null}
        result={result && ksLine.length > 0 ? { key: result, body: (<>
          {result.from === "workbench" && <div>{tr("Aarhus Workbench's models.")}</div>}
          <PanelFigures tiles={[fit != null && [tr("Misfit, median"), fmt(fit), tr("1 = fits the errors"), fit > 2 ? "high" : fit > 1.05 ? "some" : null, [tr("Error-weighted RMS"), result.seconds != null && tr("Inverted {n} soundings in {s} s.", { n: chi.length.toLocaleString(), s: result.seconds })].filter(Boolean).join(". ")], doi.length > 0 && [tr("DOI, median"), ltr(`${fmt(percentile(doi, 0.5))} m`), null, null, tr("Depth of investigation")],
            fit != null && [tr("Soundings at 2 or less"), under(2)], fit != null && [tr("Soundings at 1 or less"), under(1)]]} />
          {result.dropped > 0 && <div className="cp-warn">{tr("{n} reading(s) at or below 0 mS/m were left out: apparent conductivity is fitted in log terms.", { n: result.dropped.toLocaleString() })}</div>}
        </>) } : null}
        fineTune={<>
          {result && ksLine.length > 0 && <div className="tl-card">
            <label className="cp-tick"><input type="checkbox" checked={aboveDoi} onChange={(e) => setAboveDoi(e.target.checked)} />{tr("Only above the depth of investigation")}</label>
            <button className="gs-btn gs-btn--block" type="button" onClick={addTo3d} style={{ justifyContent: "center", marginBottom: 0 }}>{inThreeD ? tr("Replace the models in 3D") : tr("Add the models to 3D")}</button>
            <div className="cp-note">{tr("The depth of investigation is the depth above which 80% of the data's sensitivity lies: an approximation, not Aarhus Workbench's calibrated DOI.")}</div>
          </div>}
          {data && <AdvancedFold summary={tr("Fine-tune…")} data-fine-tune="fdem" note={tr("layers, tie, every Nth")} changes={changedOf([["Number of layers", Number(s.n), base.n], ["First layer thickness (m)", Number(s.first), base.first], ["Depth of the last layer (m)", Number(s.bottom), base.bottom], ["Tie to the neighbouring soundings", s.lateral, base.lateral], ["Invert every Nth sounding", s.every, base.every]])}><div className="cp-body">
            <div className="tl-field"><span>{tr("Layers / first thickness (m) / to depth (m)")}</span><div className="cp-three">
              {small(tr("Number of layers"), { min: 2, max: 40, value: s.n, onChange: (v) => set({ n: (v == null ? "" : String(v)) }) })}
              {small(tr("First layer thickness (m)"), { min: 0.01, step: 0.05, value: s.first, onChange: (v) => set({ first: (v == null ? "" : String(v)) }) })}
              {small(tr("Depth of the last layer (m)"), { min: 0.5, step: 0.5, value: s.bottom, onChange: (v) => set({ bottom: (v == null ? "" : String(v)) }) })}
            </div></div>
            <PickBox label={tr("Tie to the neighbouring soundings")} value={s.lateral} onChange={(v) => set({ lateral: Number(v) })} options={TIES.map((t) => [t.v, tr(t.label)])} />
            <label className="tl-field"><span>{tr("Invert every Nth sounding")}</span><div className="tl-box" dir="ltr"><NumberInput min={1} step={1} value={s.every} aria-label={tr("Invert every Nth sounding")} onChange={(v) => set({ every: Math.round(v) })} /></div></label>
            <div className="cp-note">{tr("{n} soundings to invert.", { n: Math.ceil(survey.data.length / Math.max(1, s.every || 1)).toLocaleString() })}</div>
          </div></AdvancedFold>}
          {busy && progress && <div style={{ display: "flex", gap: 6, alignItems: "center" }}><div className="cp-note" role="status" style={{ flex: 1 }}>{progress?.message || tr("Working…")}{progress?.etaS != null ? " " + tr("About {s} s left.", { s: progress.etaS }) : ""}</div><button className="gs-btn" type="button" onClick={() => abort.current?.abort()}>{tr("Cancel")}</button></div>}
          {why.shown}
        </>} />
      {result && ksLine.length > 0 && <InResultArea slot={resultSlot} wide view={tr("Plots")} id="fdem" of={result}
        head={<><b>{tr("Section")}</b>
          {lines.length > 1 && <Stepper text={`${tr("Line")} ${line}`} name={tr("FDEM line")} value={line} options={lines.map((l) => [l, l])} onPick={(v) => { setLineKey(lines.find((l) => String(l) === v)); setSel(null); }} before={lines.indexOf(line) > 0} after={lines.indexOf(line) < lines.length - 1} onStep={(d) => { setLineKey(lines[lines.indexOf(line) + d]); setSel(null); }} prev={tr("Previous")} next={tr("Next")} />}
          <span>{tr("{n} soundings", { n: ksLine.length.toLocaleString() })} · <bdi dir="ltr">{across(fmt(long))}</bdi></span></>}><div className="cp-main" data-tiles="" data-fdem-plots="">
        <div className="tl-card">
          <PlotHead title={tr("Conductivity")}><Gap /><ColourScale ramp={RAMP} lo={(range.below ? "≤ " : "") + fmt(10 ** range.lo)} hi={`${(range.above ? "≥ " : "") + fmt(10 ** range.hi)} mS/m`} /></PlotHead>
          <Section dist={dist} ks={ksSection} result={sectionResult} range={range} selected={idx[selJ]} onPick={(k) => setSel(idx.indexOf(k))} h={Math.round(room * 0.58)} />
          <div>{tr("Black: the depth of investigation; paler below it. Click for a sounding.")}</div>
        </div>
        {selJ != null && <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          <div className="tl-card" style={{ flex: "2 1 250px", minWidth: 0 }}>
            <PlotHead title={<Stepper text={tr("Sounding {n}", { n: idx[selJ] + 1 })} before={here > 0} after={here < ksLine.length - 1} onStep={(d) => setSel(ksLine[here + d].j)} prev={tr("Previous")} next={tr("Next")} />}><span>{tr("misfit {c}", { c: fmt(result.chi?.[selJ]) })} · {tr("ground {z} m", { z: fmt(resultStations?.z?.[idx[selJ]]) })}{!Number.isFinite(result.doi?.[selJ]) && " · DOI –"}</span>{other && <KeyMark color={REF} dashed>Aarhus Workbench</KeyMark>}</PlotHead>
            <ModelPlot result={result} other={other} j={selJ} k={idx[selJ]} h={Math.round(room * 0.42)} />
          </div>
          {data && <div className="tl-card" style={{ flex: "3 1 330px", minWidth: 0 }}>
            <PlotHead title={tr("Readings and model")}><Gap /><KeyMark color="#222" dot>{tr("reading")}</KeyMark><KeyMark color={MODEL}>{tr("model")}</KeyMark></PlotHead>
            <ReadingsPlot result={result} j={selJ} k={idx[selJ]} survey={survey} used={used} h={Math.round(room * 0.42)} />
          </div>}
        </div>}
      </div></InResultArea>}
    </>
  );
}

// a result's rows (one per inverted sounding) laid out by survey sounding: the section reads by survey index
function reindex(a, idx, stations) {
  if (!a) return null;
  const out = new Array(stations?.x?.length || 0).fill(null);
  idx.forEach((k, j) => { out[k] = a[j]; });
  return out;
}
