// TASKS.csv #1989 — the Geophysics tab's MT / AMT soundings: EDI files read into a survey (lib/edi.js), each station's
// apparent-resistivity and phase curves, a line's pseudosection, and the Niblett–Bostick points under the stations drawn in
// 3D as a point survey. A first look in depth, not an inversion: the contractor's 2D / 3D model still goes through Block models.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Waves, Upload } from "./icons.js";
import { parseEdi, ediStations, bostickPoints, mtSurveyName, mergeStations, uniqueStationIds, lineOrder, sortLines } from "../lib/edi.js";
import { reprojectXY, crsName } from "../lib/reproject.js";
import { useStore } from "../lib/store.jsx"; // TASKS.csv #3931 — projectLoading / whenProjectLoaded
import { useLatestCallback } from "../lib/useLatestCallback.js"; // TASKS.csv #3931
import { gridPlacer, untiedPlace } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { adoptImportCrs } from "../lib/adoptCrs.js"; // TASKS.csv #4966 — the project's CRS only when it is set
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { smallSel } from "../lib/sidebarStyles.js";
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5351
import PaneMsg from "./PaneMsg.jsx";
import StepPane from "./StepPane.jsx"; // TASKS.csv #4070 — the soundings as steps
import { zongeKind, zongeRefusal, zongeStations, csAvgToSoundings } from "../lib/zonge.js"; // TASKS.csv #4076 — Zonge CSAMT averages
import { percentile, arrMin, arrMax } from "../lib/arrayStats.js"; // #1114

const note = { fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const row = { display: "flex", alignItems: "center", gap: 6, justifyContent: "space-between", fontSize: "var(--font-size-sm)", marginBottom: 6 };
const SERIES = { xy: { color: "#2f6db5", label: "xy" }, yx: { color: "#c0392b", label: "yx" }, det: { color: "#222222", label: "det" } };
// low resistivity (a conductor) hot, high cold, the way MT sections are read; for phase the ramp runs the other way round
const RAMP = ["#b2182b", "#ef8a62", "#fddbc7", "#d1e5f0", "#67a9cf", "#2166ac"];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampColour(t) {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(u)), f = u - i;
  const a = hex(RAMP[i]), b = hex(RAMP[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
}
const fmt = (v) => (Math.abs(v) > 0 && Math.abs(v) < 0.01 ? v.toExponential(0) : Number(v.toPrecision(2)).toLocaleString()); // 1/7,500 s is 1e-4, not 0

function SoundingPlot({ s }) {
  // TASKS.csv #3900 T2 — the 10 px floor: both plots are drawn in the side panel at about 0.85 of their 300 units (256 px at the default width),
  // so their text is 12 units (10.2 px); the left margin widens for the longer labels, the bottom for the period's ticks and title
  const w = 300, pl = 58, pr = 8, pt = 8, h1 = 150, h2 = 90, gap = 22, pb = 30, h = pt + h1 + gap + h2 + pb;
  const keys = ["xy", "yx", "det"].filter((k) => s.rho[k]);
  const periods = s.freqs.map((f) => 1 / f), lp = periods.map(Math.log10);
  const x0 = Math.min(...lp), x1 = Math.max(...lp);
  const lr = keys.flatMap((k) => s.rho[k].filter((v) => v > 0).map(Math.log10));
  if (!lr.length) return <div style={note}>{tr("This station has no apparent resistivity above zero.")}</div>;
  const y0 = Math.floor(Math.min(...lr)), y1 = Math.max(y0 + 1, Math.ceil(Math.max(...lr)));
  const sx = (v) => pl + ((v - x0) / ((x1 - x0) || 1)) * (w - pl - pr);
  const sy = (v) => pt + h1 - ((v - y0) / (y1 - y0)) * h1;
  const top2 = pt + h1 + gap, sp = (v) => top2 + h2 - (Math.min(90, Math.max(0, v)) / 90) * h2;
  const path = (vals, yf, ok) => vals.map((v, i) => (ok(v) ? `${sx(lp[i])},${yf(v)}` : null)).filter(Boolean);
  const decades = []; for (let d = y0; d <= y1; d++) decades.push(d);
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("Apparent resistivity and phase against period at {station}", { station: s.id })} style={{ display: "block", background: "#fff", border: "1px solid var(--color-border)", borderRadius: 6 }}>
      <line x1={pl} y1={pt} x2={pl} y2={pt + h1} stroke="#94a1b0" /><line x1={pl} y1={pt + h1} x2={w - pr} y2={pt + h1} stroke="#94a1b0" />
      {decades.map((d) => <g key={d}><line x1={pl} x2={w - pr} y1={sy(d)} y2={sy(d)} stroke="#e3e7ec" /><text x={pl - 3} y={sy(d) + 4} fontSize="12" fill="#55606e" textAnchor="end">{fmt(10 ** d)}</text></g>)}
      <text x={12} y={pt + h1 / 2} fontSize="12" fill="#55606e" textAnchor="middle" transform={`rotate(-90 12 ${pt + h1 / 2})`}>{tr("Apparent resistivity (Ω·m)")}</text>
      {keys.map((k) => { const p = path(s.rho[k], (v) => sy(Math.log10(v)), (v) => v > 0); return <g key={k}><polyline points={p.join(" ")} fill="none" stroke={SERIES[k].color} strokeWidth={k === "det" ? 1.6 : 1} />{p.map((q, i) => { const [cx, cy] = q.split(","); return <circle key={i} cx={cx} cy={cy} r="1.6" fill={SERIES[k].color} />; })}</g>; })}
      <line x1={pl} y1={top2} x2={pl} y2={top2 + h2} stroke="#94a1b0" /><line x1={pl} y1={top2 + h2} x2={w - pr} y2={top2 + h2} stroke="#94a1b0" />
      {[0, 45, 90].map((d) => <g key={d}><line x1={pl} x2={w - pr} y1={sp(d)} y2={sp(d)} stroke="#e3e7ec" /><text x={pl - 3} y={sp(d) + 4} fontSize="12" fill="#55606e" textAnchor="end">{d}°</text></g>)}
      <text x={12} y={top2 + h2 / 2} fontSize="12" fill="#55606e" textAnchor="middle" transform={`rotate(-90 12 ${top2 + h2 / 2})`}>{tr("Phase")}</text>
      {keys.map((k) => { const p = path(s.phs[k], sp, (v) => Number.isFinite(v)); return <polyline key={k} points={p.join(" ")} fill="none" stroke={SERIES[k].color} strokeWidth={k === "det" ? 1.6 : 1} />; })}
      <text x={pl} y={h - pb + 14} fontSize="12" fill="#55606e">{fmt(10 ** x0)}</text>
      <text x={w - pr} y={h - pb + 14} fontSize="12" fill="#55606e" textAnchor="end">{fmt(10 ** x1)}</text>
      <text x={(pl + w - pr) / 2} y={h - 3} fontSize="12" fill="#55606e" textAnchor="middle">{tr("Period (s, log scale)")}</text>
      {keys.map((k, i) => <g key={k}><line x1={pl + 8 + i * 50} x2={pl + 22 + i * 50} y1={pt + 8} y2={pt + 8} stroke={SERIES[k].color} strokeWidth="2" /><text x={pl + 25 + i * 50} y={pt + 12} fontSize="12" fill="#55606e">{SERIES[k].label}</text></g>)}
    </svg>
  );
}

function Pseudosection({ ordered, comp, quantity, selected, onPick }) {
  const w = 300, pl = 58, pr = 8, pt = 8, ph = 170, pb = 30, h = pt + ph + pb + 22; // #3900: 12-unit text, as SoundingPlot
  const cells = [], allV = [];
  const lpAll = ordered.flatMap(({ s }) => s.freqs.map((f) => Math.log10(1 / f)));
  if (!ordered.length || !lpAll.length) return null;
  const y0 = arrMin(lpAll), y1 = arrMax(lpAll), dMax = ordered[ordered.length - 1].d || 1;
  const sx = (d) => pl + (d / dMax) * (w - pl - pr), sy = (v) => pt + ((v - y0) / ((y1 - y0) || 1)) * ph;
  ordered.forEach(({ s, d }, i) => {
    const a = i ? (d + ordered[i - 1].d) / 2 : d - (ordered[1] ? (ordered[1].d - d) / 2 : 50), b = i < ordered.length - 1 ? (d + ordered[i + 1].d) / 2 : d + (i ? (d - ordered[i - 1].d) / 2 : 50);
    const vals = quantity === "phase" ? s.phs[comp] : s.rho[comp]?.map((v) => (v > 0 ? Math.log10(v) : NaN));
    if (!vals) return;
    const lp = s.freqs.map((f) => Math.log10(1 / f));
    lp.forEach((p, j) => {
      const up = j ? (p + lp[j - 1]) / 2 : p - (lp[1] != null ? (lp[1] - p) / 2 : 0.1), dn = j < lp.length - 1 ? (p + lp[j + 1]) / 2 : p + (j ? (p - lp[j - 1]) / 2 : 0.1);
      const [t0, t1] = [Math.min(up, dn), Math.max(up, dn)];
      cells.push({ i, s, x: sx(Math.max(0, a)), x2: sx(Math.min(dMax, b)), y: sy(t0), y2: sy(t1), v: vals[j] });
      allV.push(vals[j]);
    });
  });
  const [lo, hi] = quantity === "phase" ? [0, 90] : [percentile(allV, 0.02), percentile(allV, 0.98)]; // the 2-98 % stretch
  const t = (v) => (quantity === "phase" ? 1 - (v - lo) / (hi - lo || 1) : (v - lo) / (hi - lo || 1));
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width="100%" role="img" aria-label={tr("Pseudosection: stations along the line against period")} style={{ display: "block", background: "#fff", border: "1px solid var(--color-border)", borderRadius: 6, cursor: "pointer" }}>
      {cells.map((c, k) => <rect key={k} x={c.x} y={c.y} width={Math.max(0.5, c.x2 - c.x)} height={Math.max(0.5, c.y2 - c.y)} fill={Number.isFinite(c.v) ? rampColour(t(c.v)) : "#eeeeee"} onClick={() => onPick(c.s.id)}><title>{`${c.s.id}: ${Number.isFinite(c.v) ? (quantity === "phase" ? `${c.v.toFixed(1)}°` : `${fmt(10 ** c.v)} Ω·m`) : "—"}`}</title></rect>)}
      {ordered.map(({ s, d }) => <line key={s.id} x1={sx(d)} x2={sx(d)} y1={pt + ph} y2={pt + ph + (s.id === selected ? 7 : 3)} stroke={s.id === selected ? "#111" : "#94a1b0"} strokeWidth={s.id === selected ? 2 : 1} />)}
      <text x={pl - 3} y={pt + 10} fontSize="12" fill="#55606e" textAnchor="end">{fmt(10 ** y0)}</text>
      <text x={pl - 3} y={pt + ph} fontSize="12" fill="#55606e" textAnchor="end">{fmt(10 ** y1)}</text>
      <text x={12} y={pt + ph / 2} fontSize="12" fill="#55606e" textAnchor="middle" transform={`rotate(-90 12 ${pt + ph / 2})`}>{tr("Period (s)")}</text>
      <text x={pl} y={pt + ph + 18} fontSize="12" fill="#55606e">0 m</text>
      <text x={w - pr} y={pt + ph + 18} fontSize="12" fill="#55606e" textAnchor="end">{Math.round(dMax).toLocaleString()} m</text>
      {RAMP.map((c, k) => <rect key={k} x={pl + 40 + k * 18} y={h - 14} width="18" height="8" fill={quantity === "phase" ? RAMP[RAMP.length - 1 - k] : c} />)}
      <text x={pl + 37} y={h - 6} fontSize="12" fill="#55606e" textAnchor="end">{quantity === "phase" ? "0°" : `${fmt(10 ** lo)} Ω·m`}</text>
      <text x={pl + 43 + RAMP.length * 18} y={h - 6} fontSize="12" fill="#55606e">{quantity === "phase" ? "90°" : `${fmt(10 ** hi)} Ω·m`}</text>
    </svg>
  );
}

export default function MtSoundingsPane({ layers, setLayers, geophysSurveys, updateGeophysSurvey, project, setEpsg, projectIsEmpty, pendingFiles = null, onPendingDone = null, onClose }) {
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const surveys = useMemo(() => Object.entries(geophysSurveys || {}).filter(([, m]) => m?.mt?.stations?.length).map(([k]) => k), [geophysSurveys]);
  const [surveyName, setSurveyName] = useState("");
  const active = surveys.includes(surveyName) ? surveyName : surveys[0] || "";
  const stations = geophysSurveys?.[active]?.mt?.stations || [];
  const lines = useMemo(() => sortLines([...new Set(stations.map((s) => s.line ?? ""))]), [stations]);
  const [lineKey, setLineKey] = useState(null);
  const line = lines.includes(lineKey) ? lineKey : lines[0] ?? "";
  const ordered = useMemo(() => lineOrder(stations.filter((s) => (s.line ?? "") === line)), [stations, line]);
  const [stationId, setStationId] = useState("");
  const station = ordered.find((o) => o.s.id === stationId)?.s || ordered[0]?.s || stations[0] || null;
  const [comp, setComp] = useState("det");
  const [quantity, setQuantity] = useState("rho");

  // TASKS.csv #3931 — files given while a project is coming forward (a tab switch expanding its tables) wait for it, then are read into THAT project
  // with its own CRS and contents (the import that did not wait saw an empty project and asked a blocking CRS question); the latest render's props
  // are used after the wait (importNow is a latest-callback)
  const { projectLoading, whenProjectLoaded } = useStore() || {};
  const importEdi = async (fileList) => {
    if (projectLoading && whenProjectLoaded) {
      const held = Array.from(fileList || []);
      setBusy(true); setMsg({ info: true, text: tr("The project is still loading: the EDI files are read when it has loaded.") });
      await whenProjectLoaded();
      setBusy(false);
      return importNow(held);
    }
    return importNow(fileList);
  };
  const importNow = useLatestCallback(async (fileList) => {
    // TASKS.csv #4076 — Zonge CSAMT averages (.avg) are read with the EDIs, placed by a .stn of the same pick (else each station's $Rx.Center)
    const all = Array.from(fileList || []), files = all.filter((f) => /\.(edi|avg)$/i.test(f.name)), stnFiles = all.filter((f) => /\.stn$/i.test(f.name));
    // TASKS.csv #2078 (review #2013, Woodjam) — a file that is not .edi was dropped without a word (the reviewer's 3050E.dat then reached the
    // drillhole importer): it is named, and a DC / IP .dat is sent to DC / IP
    const others = all.filter((f) => !/\.(edi|avg|stn)$/i.test(f.name));
    const othersNote = others.length ? tr("Not EDI files, not read here: {names}. MT / AMT reads .edi soundings; try a DC / IP line table in the DC / IP pane.", { names: others.slice(0, 4).map((f) => f.name).join(", ") + (others.length > 4 ? " …" : "") }) : "";
    if (!files.length) { if (othersNote) setMsg({ info: false, text: othersNote }); return; }
    setBusy(true);
    setMsg({ info: true, text: tr("Reading {n} EDI file(s)…", { n: files.length }) });
    await new Promise((r) => setTimeout(r, 0));
    try {
      const parsed = [], failed = [];
      const stations = new Map(); // #4076 — every .stn picked with the averages
      for (const f of stnFiles) for (const [k, v] of zongeStations(await f.text())) stations.set(k, v);
      for (const f of files) {
        try {
          const text = await f.text();
          if (/\.avg$/i.test(f.name)) { const no = zongeRefusal(text, f.name, "mt"); if (no) { failed.push(no); continue; } if (zongeKind(text) !== "csamt") { failed.push(tr("{name} is not a Zonge CSAMT average.", { name: f.name })); continue; } parsed.push(...csAvgToSoundings(text, f.name, stations).soundings); continue; }
          parsed.push(parseEdi(text, f.name));
        } catch (err) { failed.push(err.message); }
      }
      if (!parsed.length) { setMsg({ info: false, text: failed.join(" ") }); return; }
      const first = parsed.find((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon));
      const crs = await adoptImportCrs({ project, projectIsEmpty, declaredEpsg: first ? 4326 : null, fileName: files[0].name, at: first ? { lon: first.lon, lat: first.lat } : null }); // #4966 — never the placeholder
      if (!crs) return; // #5436 taken down
      const { adopted, target } = crs;
      if (adopted) setEpsg(adopted);
      const onto = first ? await gridPlacer(project, 4326) : null; // #5304
      const toXY = (lon, lat) => (onto ? onto.place?.(lon, lat) ?? null : reprojectXY(lon, lat, 4326, target));
      const name = mtSurveyName(parsed);
      const read = uniqueStationIds(ediStations(parsed, toXY)); // #4961
      const merged = mergeStations(geophysSurveys?.[name]?.mt?.stations, read.stations);
      const { rows, noPlace, outside } = bostickPoints(merged, name);
      setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
      updateGeophysSurvey(name, { method: "mt_bostick", units: SURVEY_METHODS.mt_bostick.units, mt: { stations: merged, invariant: "det", epsg: target } });
      setSurveyName(name); setLineKey(null); setStationId("");
      const freqs = parsed.flatMap((e) => e.freqs);
      const how = [...new Set(parsed.map((e) => `${e.units}|${e.unitsFrom}`))].map((k) => {
        const [u, from] = k.split("|");
        const unit = u === "SI" ? tr("SI units (ohm)") : tr("field units, (mV/km)/nT");
        if (from === "csamt") return tr("SI, rebuilt from Zonge CSAMT apparent resistivity and phase (scalar Ex / Hy)"); // #4076
        return from === "rho" ? tr("{unit}, checked against the file's own apparent resistivity", { unit }) : from === "info" ? tr("{unit}, as the file's notes say", { unit }) : tr("{unit}, the EDI standard's default", { unit });
      }).join("; ");
      setMsg({ info: !failed.length, text: [
        failed.length ? tr("Not read: {v}", { v: failed.slice(0, 4).join(" ") + (failed.length > 4 ? " …" : "") }) : "",
        tr("Read {n} sounding(s) from {files} file(s), {lo} to {hi} Hz; impedances in {how}.", { n: parsed.length, files: files.length, lo: fmt(arrMin(freqs)), hi: fmt(arrMax(freqs)), how }),
        merged.length > parsed.length ? tr("The survey \"{name}\" now holds {n} stations.", { name, n: merged.length }) : "",
        read.numbered.length ? tr("Repeated names numbered: {v}.", { v: read.numbered.slice(0, 4).join(", ") }) : "",
        rows.length ? tr("{pts} Niblett–Bostick point(s) under {st} station(s) are the point survey \"{name}\" in 3D, coloured by log₁₀ of the resistivity: approximate 1D depths, not an inversion.", { pts: rows.length.toLocaleString(), st: merged.length - noPlace, name }) : "",
        onto && !onto.place ? untiedPlace() : noPlace ? tr("{n} station(s) have no latitude / longitude or no elevation: their curves are here, with no points in 3D.", { n: noPlace }) : "",
        outside ? tr("{n} reading(s) were left out of the depth transform: their phase is outside 0 to 90°.", { n: outside }) : "",
        onto ? (onto.place ? onto.note(parsed.filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon)).length).trim() : "") : first ? tr("Positions are the files' latitude and longitude, taken as WGS 84, in {crs}.", { crs: `${crsName(target) || "?"} (EPSG:${target})` }) : "",
        parsed.some((e) => e.xy) ? tr("CSAMT positions are the .stn's (or each station's $Rx.Center) as X / Y in {crs}: the files name no coordinate system.", { crs: `${crsName(target) || "?"} (EPSG:${target})` }) : "", // #4076
        ...parsed.flatMap((e) => e.warnings.map((wn) => `${e.id}: ${wn}`)).slice(0, 3),
        othersNote, // #2078
      ].filter(Boolean).join(" ") });
    } catch (err) {
      setMsg(describeError(runFailure(tr("Couldn't import the EDI files."), err)));
    } finally {
      setBusy(false);
    }
  });
  // files dropped on the Geophysics tab arrive here once
  const seen = useRef(null);
  useEffect(() => {
    if (!pendingFiles?.length || seen.current === pendingFiles) return;
    seen.current = pendingFiles;
    importEdi(pendingFiles).finally(() => onPendingDone?.());
  }, [pendingFiles]); // importEdi reads the current props; it runs once per drop

  const pts = (layers?.geophys_pts || []).filter((r) => surveyKey(r) === active).length;
  // TASKS.csv #4076 — a scalar sounding (Zonge CSAMT: xy only) has no determinant: show the component the stations have, not an empty section
  const has = (k) => stations.some((s) => s.rho?.[k]);
  const compShown = has(comp) ? comp : has("xy") ? "xy" : has("yx") ? "yx" : comp;
  return (
    <>
      <TaskPaneHeader title={tr("MT / AMT soundings (.edi)")} helpId="mt-soundings" icon={Waves} tone="data" onClose={onClose} />
      {/* TASKS.csv #4070 (side 2, Matt's layout C) — the soundings as steps: 1 Line (survey, line, what to show, the pseudosection), 2 Station (its
          curves); the import report in the message slot. A viewer: no run, so no gold primary. */}
      <StepPane id="mt" label={tr("MT / AMT")}
        message={msg ? (msg.level ? <PaneMsg msg={msg} /> : { text: msg.text, level: msg.info ? "info" : "error" }) : null}
        steps={[
          { key: "line", label: tr("Line"), question: surveys.length ? tr("Which line?") : tr("Which soundings?"), body: (<>
      <button type="button" className="gs-btn gs-btn--block" disabled={busy} onClick={() => fileRef.current?.click()}><Upload size={14} />{busy ? tr("Reading…") : tr("Import EDI files…")}</button>
      <input ref={fileRef} type="file" accept=".edi,.avg,.stn" multiple style={{ display: "none" }} onChange={(e) => { importEdi(e.target.files); e.target.value = ""; }} />
      {!surveys.length ? <div style={note}>{tr("No MT soundings yet.")}</div> : (<>
          {surveys.length > 1 && (
            <label style={row}>{tr("Survey")}<select style={smallSel} value={active} aria-label={tr("MT survey")} onChange={(e) => { setSurveyName(e.target.value); setLineKey(null); setStationId(""); }}>{surveys.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
          )}
          <div style={{ ...note, marginBottom: 6 }}>{tr("{n} stations, {pts} depth points in 3D.", { n: stations.length, pts: pts.toLocaleString() })}</div>
          <label style={row}>{tr("Line")}<select style={smallSel} value={line} aria-label={tr("MT line")} onChange={(e) => { setLineKey(e.target.value); setStationId(""); }}>{lines.map((l) => <option key={l} value={l}>{l || tr("(no line in the station names)")}</option>)}</select></label>
          <div style={{ display: "flex", gap: 6, marginBottom: 6 }}>
            <select style={{ ...smallSel, flex: 1, minWidth: 0 }} value={quantity} aria-label={tr("Pseudosection quantity")} onChange={(e) => setQuantity(e.target.value)}>
              <option value="rho">{tr("Apparent resistivity")}</option>
              <option value="phase">{tr("Phase")}</option>
            </select>
            <select style={{ ...smallSel, flex: 1, minWidth: 0 }} value={compShown} title={tr("Determinant (rotation-free)")} aria-label={tr("Impedance component")} onChange={(e) => setComp(e.target.value)}>
              <option value="det">{tr("Determinant")}</option>
              <option value="xy">xy</option>
              <option value="yx">yx</option>
            </select>
          </div>
          <Pseudosection ordered={ordered} comp={compShown} quantity={quantity} selected={station?.id} onPick={setStationId} />
          <div style={{ ...note, margin: "4px 0 10px" }}>{tr("Shallow (short periods) at the top. Click a column for its curves.")}</div>
      </>)}
          </>) },
          ...(surveys.length ? [{ key: "station", label: tr("Station"), question: tr("Which station?"), body: (<>
          <label style={row}>{tr("Station")}<select style={smallSel} value={station?.id || ""} aria-label={tr("MT station")} onChange={(e) => setStationId(e.target.value)}>{(ordered.length ? ordered.map((o) => o.s) : stations).map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}</select></label>
          {station && <SoundingPlot s={station} />}
          {station && <div style={{ ...note, marginTop: 4 }}>{tr("Elevation {z} m, {n} frequencies. Phase over 45°: more conductive with depth.", { z: Number.isFinite(station.z) ? Math.round(station.z).toLocaleString() : "?", n: station.freqs.length })}</div>}
          <div style={{ ...note, marginTop: 8 }}>{tr("The 3D depths are a Niblett–Bostick transform: a 1D estimate, wrong under a 3D body. Interpret the contractor's 2D / 3D inversion (Block models) instead.")}</div>
          </>) }] : []),
        ]} />
    </>
  );
}
