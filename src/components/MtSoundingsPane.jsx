// TASKS.csv #1989 — the Geophysics tab's MT / AMT soundings: EDI files read into a survey (lib/edi.js), each station's
// apparent-resistivity and phase curves, a line's pseudosection, and the Niblett–Bostick points under the stations drawn in
// 3D as a point survey. A first look in depth, not an inversion: the contractor's 2D / 3D model still goes through Block models.
import React, { useEffect, useMemo, useRef, useState } from "react";
import { TaskPaneHeader } from "./Ribbon.jsx";
import { Waves, Upload } from "./icons.js";
import { parseEdi, ediStations, bostickPoints, mtSurveyName, mergeStations, uniqueStationIds, lineOrder, sortLines } from "../lib/edi.js";
import { reprojectXY, crsName } from "../lib/reproject.js";
import { useAskCrs } from "../modules/viewer/useAskCrs.js"; // TASKS.csv #6051
import { useStore } from "../lib/store.jsx"; // TASKS.csv #3931 — projectLoading / whenProjectLoaded
import { useLatestCallback } from "../lib/useLatestCallback.js"; // TASKS.csv #3931
import { gridPlacer, untiedPlace } from "../lib/gridImport.js"; // TASKS.csv #5304 — a local mine grid: through its tie
import { adoptImportCrs } from "../lib/adoptCrs.js"; // TASKS.csv #4966 — the project's CRS only when it is set
import { SURVEY_METHODS, surveyKey } from "../lib/geophysSurveys.js";
import { t as tr } from "../lib/i18n.js";
import { describeError, runFailure } from "../lib/describeError.js"; // TASKS.csv #5351
import PaneMsg from "./PaneMsg.jsx";
import CardPane, { Chip, FoldCard, titleAndSub } from "./CardPane.jsx"; // TASKS.csv #5779 — cards in place of #4070's steps
import { PickBox, Squares } from "./tileParts.jsx";
import { Segmented } from "./toolParts.jsx";
import InResultArea from "./InResultArea.jsx"; // TASKS.csv #1199 — the plots in the main area
import { ColourScale, Frame, Gap, GRID, KeyMark, Plot, PlotHead, Stepper, TICK, decades, useRoom, useWidth } from "./soundingParts.jsx";
import { useKeptPane, scopeOf } from "../lib/keptState.js"; // the import's report stays with the project
import { across } from "../lib/metreUnits.js"; // TASKS.csv #5366
import { zongeKind, zongeRefusal, zongeStations, csAvgToSoundings } from "../lib/zonge.js"; // TASKS.csv #4076 — Zonge CSAMT averages
import { percentile, arrMin, arrMax } from "../lib/arrayStats.js"; // #1114

const SERIES = { xy: { color: "#2f6db5", width: 4.6 }, yx: { color: "#c0392b", width: 3 }, det: { color: "#222222", width: 1.2 } }; // wide under narrow: where two curves agree, both show
// low resistivity (a conductor) hot, high cold, the way MT sections are read; for phase the ramp runs the other way round
const RAMP = ["#b2182b", "#ef8a62", "#fddbc7", "#d1e5f0", "#67a9cf", "#2166ac"];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
function rampColour(t) {
  const u = Math.min(1, Math.max(0, Number.isFinite(t) ? t : 0)) * (RAMP.length - 1), i = Math.min(RAMP.length - 2, Math.floor(u)), f = u - i;
  const a = hex(RAMP[i]), b = hex(RAMP[i + 1]);
  return `rgb(${a.map((v, k) => Math.round(v + (b[k] - v) * f)).join(",")})`;
}
const fmt = (v) => (Math.abs(v) > 0 && Math.abs(v) < 0.01 ? v.toExponential(0) : Number(v.toPrecision(2)).toLocaleString()); // 1/7,500 s is 1e-4, not 0
const periodText = (v) => (v < 0.01 && v >= 0.0009 ? String(+v.toPrecision(1)) : fmt(v));

// one station's apparent resistivity (kind "rho") or phase against period
function CurvePlot({ s, kind, h }) {
  const [box, w] = useWidth(400), rho = kind === "rho", pl = 48, pr = 8, pt = 6, pb = rho ? 10 : 36;
  const keys = ["xy", "yx", "det"].filter((k) => (rho ? s.rho[k] : s.phs[k])), lp = s.freqs.map((f) => -Math.log10(f));
  const x0 = Math.min(...lp), x1 = Math.max(...lp), lr = rho ? keys.flatMap((k) => s.rho[k].filter((v) => v > 0).map(Math.log10)) : [];
  if (rho && !lr.length) return <div className="cp-note">{tr("This station has no apparent resistivity above zero.")}</div>;
  const y0 = rho ? Math.floor(Math.min(...lr)) : 0, y1 = rho ? Math.max(y0 + 1, Math.ceil(Math.max(...lr))) : 90;
  const sx = (v) => pl + ((v - x0) / ((x1 - x0) || 1)) * (w - pl - pr), sy = (v) => pt + ((y1 - Math.min(y1, Math.max(y0, v))) / (y1 - y0)) * (h - pt - pb);
  const at = (v) => (rho ? (v > 0 ? sy(Math.log10(v)) : null) : Number.isFinite(v) ? sy(v) : null);
  return (
    <Plot boxRef={box} w={w} h={h} label={tr("Apparent resistivity and phase against period at {station}", { station: s.id })}>
      {(rho ? decades(y0, y1, fmt) : [0, 45, 90].map((d) => [d, `${d}°`])).map(([d, text]) => <g key={d}><line x1={pl} x2={w - pr} y1={sy(d)} y2={sy(d)} stroke={GRID} /><text x={pl - 5} y={sy(d) + 4} textAnchor="end">{text}</text></g>)}
      {decades(x0, x1, periodText).map(([d, text], i, all) => <g key={d}><line x1={sx(d)} x2={sx(d)} y1={pt} y2={h - pb} stroke={GRID} />{!rho && <text x={sx(d)} y={h - pb + 15} textAnchor={i === all.length - 1 && sx(d) > w - 24 ? "end" : "middle"}>{text}</text>}</g>)}
      {!rho && <text x={(pl + w - pr) / 2} y={h - 4} textAnchor="middle">s</text>}
      {keys.map((k) => { const p = (rho ? s.rho : s.phs)[k].map((v, i) => [sx(lp[i]), at(v)]).filter((q) => q[1] != null); return <g key={k} data-curve={k}><polyline points={p.map((q) => q.join(",")).join(" ")} fill="none" stroke={SERIES[k].color} strokeWidth={SERIES[k].width} />{p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={SERIES[k].width / 2 + 0.9} fill={SERIES[k].color} />)}</g>; })}
      <Frame x={pl} y={pt} w={w - pl - pr} h={h - pt - pb} />
    </Plot>
  );
}

function Pseudosection({ ordered, comp, quantity, selected, onPick, h }) {
  const [box, w] = useWidth(560), pl = 48, pr = 8, pt = 6, pb = 40;
  const cells = [], allV = [];
  const lpAll = ordered.flatMap(({ s }) => s.freqs.map((f) => Math.log10(1 / f)));
  if (!ordered.length || !lpAll.length) return null;
  const y0 = arrMin(lpAll), y1 = arrMax(lpAll), dMax = ordered[ordered.length - 1].d || 1;
  const sx = (d) => pl + (d / dMax) * (w - pl - pr), sy = (v) => pt + ((v - y0) / ((y1 - y0) || 1)) * (h - pt - pb);
  ordered.forEach(({ s, d }, i) => {
    const a = i ? (d + ordered[i - 1].d) / 2 : d - (ordered[1] ? (ordered[1].d - d) / 2 : 50), b = i < ordered.length - 1 ? (d + ordered[i + 1].d) / 2 : d + (i ? (d - ordered[i - 1].d) / 2 : 50);
    const vals = quantity === "phase" ? s.phs[comp] : s.rho[comp]?.map((v) => (v > 0 ? Math.log10(v) : NaN));
    if (!vals) return;
    const lp = s.freqs.map((f) => Math.log10(1 / f)), into = (v) => Math.min(y1, Math.max(y0, v));
    lp.forEach((p, j) => {
      const up = j ? (p + lp[j - 1]) / 2 : p - (lp[1] != null ? (lp[1] - p) / 2 : 0.1), dn = j < lp.length - 1 ? (p + lp[j + 1]) / 2 : p + (j ? (p - lp[j - 1]) / 2 : 0.1);
      const [t0, t1] = [Math.min(up, dn), Math.max(up, dn)];
      cells.push({ s, x: sx(Math.max(0, a)), x2: sx(Math.min(dMax, b)), y: sy(into(t0)), y2: sy(into(t1)), v: vals[j] });
      allV.push(vals[j]);
    });
  });
  const phase = quantity === "phase", [lo, hi] = phase ? [0, 90] : [percentile(allV, 0.02), percentile(allV, 0.98)]; // the 2-98 % stretch
  const t = (v) => (phase ? 1 - (v - lo) / (hi - lo || 1) : (v - lo) / (hi - lo || 1));
  // the stations' distances, as many as have room between the first and the last
  let used = sx(0) + 14; const end = `${fmtDist(dMax)}`, last = w - pr - end.length * 7 - 14;
  const shown = ordered.map(({ d }, i) => { const x = sx(d), half = fmtDist(d).length * 3.5; if (!i || i === ordered.length - 1 || x - half < used + 8 || x + half > last) return false; used = x + half; return true; });
  return (<>
    <PlotHead title={phase ? tr("Phase") : tr("Apparent resistivity")}><span>{comp === "det" ? tr("Determinant") : comp}</span><Gap /><ColourScale ramp={phase ? [...RAMP].reverse() : RAMP} lo={phase ? "0°" : fmt(10 ** lo)} hi={phase ? "90°" : `${fmt(10 ** hi)} Ω·m`} /></PlotHead>
    <Plot boxRef={box} w={w} h={h} label={tr("Pseudosection: stations along the line against period")} cursor="pointer">
      {cells.map((c, k) => <rect key={k} x={c.x} y={c.y} width={Math.max(0.5, c.x2 - c.x + 0.4)} height={Math.max(0.5, c.y2 - c.y + 0.4)} fill={Number.isFinite(c.v) ? rampColour(t(c.v)) : "#eeeeee"} onClick={() => onPick(c.s.id)}><title>{`${c.s.id}: ${Number.isFinite(c.v) ? (phase ? `${c.v.toFixed(1)}°` : `${fmt(10 ** c.v)} Ω·m`) : "—"}`}</title></rect>)}
      <Frame x={pl} y={pt} w={w - pl - pr} h={h - pt - pb} />
      {decades(y0, y1, periodText).map(([d, text]) => <g key={d}><line x1={pl - 4} x2={pl} y1={sy(d)} y2={sy(d)} stroke={TICK} /><text x={pl - 6} y={sy(d) + 4} textAnchor="end">{text}</text></g>)}
      <text x={12} y={(pt + h - pb) / 2} textAnchor="middle">s</text>
      {ordered.map(({ s, d }, i) => { const on = s.id === selected; return <g key={s.id}><line x1={sx(d)} x2={sx(d)} y1={h - pb} y2={h - pb + (on ? 9 : 5)} stroke={on ? "#111" : TICK} strokeWidth={on ? 3 : 1} />{shown[i] && <text x={sx(d)} y={h - pb + 22} textAnchor="middle">{fmtDist(d)}</text>}</g>; })}
      <text x={pl} y={h - pb + 22}>0</text>
      {ordered.length > 1 && <text x={w - pr} y={h - pb + 22} textAnchor="end">{across(end)}</text>}
    </Plot>
  </>);
}
const fmtDist = (d) => Math.round(d).toLocaleString();

export default function MtSoundingsPane({ layers, setLayers, geophysSurveys, updateGeophysSurvey, project, setEpsg, projectIsEmpty, pendingFiles = null, onPendingDone = null, onClose, resultSlot = null }) {
  const [msg, setMsg] = useState(null);
  const [report, setReport] = useKeptPane(scopeOf(useStore()?.getProjectToken?.()), "mt.report", null); // what the last import read, on the Soundings card: { survey, say() -> { units, lines, placed } }, said in the language on screen
  const [filesOpen, setFilesOpen] = useState(null); // the Soundings card, opened or closed by the user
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
  const { projectLoading, whenProjectLoaded } = useStore() || {}, asking = useAskCrs(project);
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
    const ask = asking();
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
      if (crs.adopted) setEpsg(crs.adopted);
      const chosen = first ? null : await ask(files[0].name, parsed.filter((e) => e.xy).map((e) => e.xy)); // #6051 — CSAMT stations in X / Y
      if (chosen === undefined) return;
      const target = chosen || crs.target;
      const onto = first ? await gridPlacer(project, 4326) : null; // #5304
      const toXY = (lon, lat) => (onto ? onto.place?.(lon, lat) ?? null : reprojectXY(lon, lat, 4326, target));
      const name = mtSurveyName(parsed);
      const read = uniqueStationIds(ediStations(parsed, toXY)); // #4961
      const merged = mergeStations(geophysSurveys?.[name]?.mt?.stations, read.stations);
      const { rows, noPlace, outside } = bostickPoints(merged, name);
      setLayers((l) => ({ ...l, geophys_pts: [...(l.geophys_pts || []).filter((r) => surveyKey(r) !== name), ...rows] }));
      updateGeophysSurvey(name, { method: "mt_bostick", units: SURVEY_METHODS.mt_bostick.units, mt: { stations: merged, invariant: "det", epsg: target } });
      setSurveyName(name); setLineKey(null); setStationId("");
      const freqs = parsed.flatMap((e) => e.freqs), lo = arrMin(freqs), hi = arrMax(freqs), n = parsed.length, nFiles = files.length, held = merged.length, pts = rows.length, xy = parsed.some((e) => e.xy), unitKeys = [...new Set(parsed.map((e) => `${e.units}|${e.unitsFrom}`))]; // the report keeps these, not the files
      // TASKS.csv #5779 — what was read goes on the Soundings card, closed after an import; what needs attention stays in sight above the cards
      const unitsSaid = () => unitKeys.map((k) => {
        const [u, from] = k.split("|"), si = u === "SI" || from === "csamt";
        return { unit: si ? "SI" : "(mV/km)/nT", full: si ? tr("SI units (ohm)") : tr("field units, (mV/km)/nT"), said: from === "csamt" ? tr("SI, rebuilt from Zonge CSAMT apparent resistivity and phase (scalar Ex / Hy)") // #4076
          : from === "rho" ? tr("Impedances checked against the file's own apparent resistivity.") : from === "info" ? tr("Impedance units from the file's notes.") : tr("Impedance units: the EDI default.") };
      });
      const geo = parsed.filter((e) => Number.isFinite(e.lat) && Number.isFinite(e.lon)).length;
      setFilesOpen(false);
      setReport({ survey: name, say: () => { const kinds = unitsSaid(); return { units: [...new Map(kinds.map((k) => [k.unit, k.full]))],
        placed: pts ? tr("{pts} Niblett–Bostick point(s) under {st} station(s) are the point survey \"{name}\" in 3D, coloured by log₁₀ of the resistivity: approximate 1D depths, not an inversion.", { pts: pts.toLocaleString(), st: held - noPlace, name }) : "",
        lines: [
          n !== nFiles || held > n ? tr("Read {n} sounding(s) from {files} file(s), {lo} to {hi} Hz.", { n, files: nFiles, lo: fmt(lo), hi: fmt(hi) }) : "",
          held > n ? tr("The survey \"{name}\" now holds {n} stations.", { name, n: held }) : "",
          ...kinds.map((k) => (kinds.length > 1 ? `${k.unit}: ${k.said}` : k.said)),
          read.numbered.length ? tr("Repeated names numbered: {v}.", { v: read.numbered.slice(0, 4).join(", ") }) : "",
          onto ? (onto.place ? onto.note(geo).trim() : "") : first ? tr("Positions are the files' latitude and longitude, taken as WGS 84, in {crs}.", { crs: `${crsName(target) || "?"} (EPSG:${target})` }) : "",
          xy ? tr("CSAMT positions are the .stn's (or each station's $Rx.Center) as X / Y in {crs}: the files name no coordinate system.", { crs: `${crsName(target) || "?"} (EPSG:${target})` }) : "", // #4076
        ].filter(Boolean) }; } });
      const heed = [
        failed.length ? tr("Not read: {v}", { v: failed.slice(0, 4).join(" ") + (failed.length > 4 ? " …" : "") }) : "",
        onto && !onto.place ? untiedPlace() : noPlace ? tr("{n} station(s) have no latitude / longitude or no elevation: their curves are here, with no points in 3D.", { n: noPlace }) : "",
        outside ? tr("{n} reading(s) were left out of the depth transform: their phase is outside 0 to 90°.", { n: outside }) : "",
        ...parsed.flatMap((e) => e.warnings.map((wn) => `${e.id}: ${wn}`)).slice(0, 3),
        othersNote, // #2078
      ].filter(Boolean).join(" ");
      setMsg(heed ? { look: failed.length ? "error" : "warn", text: heed } : null);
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
  const listed = ordered.length ? ordered.map((o) => o.s) : stations, here = listed.indexOf(station), told = report?.survey === active ? report.say() : null;
  const count = (n) => (n === 1 ? tr("{n} station", { n }) : tr("{n} stations", { n: n.toLocaleString() }));
  const allF = stations.flatMap((s) => s.freqs), band = allF.length ? `${fmt(arrMin(allF))}–${fmt(arrMax(allF))} Hz` : "";
  const room = useRoom(358, 300, 40), long = ordered.length ? ordered[ordered.length - 1].d : 0;
  const { title } = titleAndSub(tr("MT / AMT soundings (.edi)"));
  const filesPart = <>
    <Squares items={[{ id: "import", Icon: Upload, label: busy ? tr("Reading…") : tr("Import EDI files…"), disabled: busy, onClick: () => fileRef.current?.click() }]} />
    <input ref={fileRef} type="file" accept=".edi,.avg,.stn" multiple style={{ display: "none" }} onChange={(e) => { importEdi(e.target.files); e.target.value = ""; }} />
  </>;
  // TASKS.csv #5779 (group 14) — cards in place of the two steps: the files (closed once they are in), what to show, and the depths drawn in 3D; the pseudosection and the
  // station's curves side by side in the main area. A viewer: no run, so no gold primary.
  return (
    <>
      <TaskPaneHeader title={title} sub={<small style={{ color: "var(--color-text-muted)" }}>EDI</small>} helpId="mt-soundings" icon={Waves} tone="data" onClose={onClose} />
      <CardPane id="mt" label={tr("MT / AMT")}
        message={msg ? (msg.level ? <PaneMsg msg={msg} /> : { text: msg.text, level: msg.look || (msg.info ? "info" : "error") }) : null}
        tabs={<FoldCard label={tr("Soundings")} sum={surveys.length && !(filesOpen ?? false) ? <>{surveys.length > 1 && <><bdi>{active}</bdi> · </>}{count(stations.length)}{band && <> · <bdi dir="ltr">{band}</bdi></>}</> : null} open={filesOpen ?? !surveys.length} onOpen={setFilesOpen}>
          {surveys.length > 1 && <PickBox label={tr("Survey")} name={tr("MT survey")} value={active} onChange={(v) => { setSurveyName(v); setLineKey(null); setStationId(""); }} options={surveys.map((k) => [k, k])} />}
          {surveys.length > 0 && <div className="cp-chips"><Chip>{count(stations.length)}</Chip>{band && <Chip><bdi dir="ltr">{band}</bdi></Chip>}{told?.units.map(([u, full]) => <Chip key={u} title={full}><bdi dir="ltr">{u}</bdi></Chip>)}</div>}
          {told?.lines.map((l, i) => <div key={i} className="cp-note">{l}</div>)}
          {!surveys.length && <div className="cp-note">{tr("No MT soundings yet.")}</div>}
          {filesPart}
        </FoldCard>}
        steps={surveys.length ? [{ key: "line", label: tr("Line"), head: false, open: "always", body: (<>
          <PickBox label={tr("Line")} name={tr("MT line")} value={line} onChange={(v) => { setLineKey(v); setStationId(""); }} options={lines.map((l) => [l, l || tr("(no line in the station names)")])} />
          <Segmented fill label={tr("Quantity")} name={tr("Pseudosection quantity")} value={quantity} onChange={setQuantity} options={[["rho", tr("Apparent resistivity")], ["phase", tr("Phase")]]} />
          <Segmented fill label={tr("Component")} name={tr("Impedance component")} value={compShown} onChange={setComp} options={[["det", tr("Determinant"), tr("Determinant (rotation-free)")], ["xy", "xy"], ["yx", "yx"]]} />
        </>) }] : []}
        after={surveys.length ? <div className="tl-card"><PlotHead title={tr("In the 3D view")}><Gap /><span className="cp-note" title={told?.placed || undefined}>{tr("{n} depth points", { n: pts.toLocaleString() })}</span></PlotHead>
          <div className="cp-note">{tr("The 3D depths are a Niblett–Bostick transform: a 1D estimate, wrong under a 3D body. Interpret the contractor's 2D / 3D inversion (Block models) instead.")}</div></div> : null} />
      {station && <InResultArea slot={resultSlot} wide view={tr("Plots")} id="mt" of={stations}
        head={<><b>{tr("Survey line")}{line && <> <bdi>{line}</bdi></>}</b><span>{count(listed.length)}{long > 0 && <> · <bdi dir="ltr">{across(fmtDist(long))}</bdi></>}</span></>}><div className="cp-main" data-tiles="" data-mt-plots="">
        <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
          {ordered.length > 0 && <div className="tl-card" style={{ flex: "4 1 330px", minWidth: 0 }}>
            <Pseudosection ordered={ordered} comp={compShown} quantity={quantity} selected={station.id} onPick={setStationId} h={room} />
            <div>{tr("Shallow (short periods) at the top. Click a column for its curves.")}</div>
          </div>}
          <div className="tl-card" style={{ flex: "3 1 290px", minWidth: 0 }}>
            <PlotHead title={<Stepper text={station.id} name={tr("MT station")} value={station.id} options={listed.map((s) => [s.id, s.id])} onPick={setStationId} before={here > 0} after={here < listed.length - 1} onStep={(d) => setStationId(listed[here + d].id)} prev={tr("Previous")} next={tr("Next")} />}><Gap />{["xy", "yx", "det"].filter((k) => station.rho[k]).map((k) => <KeyMark key={k} color={SERIES[k].color}>{k}</KeyMark>)}</PlotHead>
            <div>{tr("Apparent resistivity (Ω·m)")}</div>
            <CurvePlot s={station} kind="rho" h={Math.round(room * 0.47)} />
            <div>{tr("Phase")}</div>
            <CurvePlot s={station} kind="phase" h={Math.round(room * 0.33)} />
            <div>{tr("Elevation {z} m, {n} frequencies. Phase over 45°: more conductive with depth.", { z: Number.isFinite(station.z) ? Math.round(station.z).toLocaleString() : "?", n: station.freqs.length })}</div>
          </div>
        </div>
      </div></InResultArea>}
    </>
  );
}
