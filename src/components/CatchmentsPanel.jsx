// TASKS.csv #845 — catchments of stream-sediment sites from the project terrain, Hawkes' dilution correction, the
// drainage ranking and the follow-up reaches (lib/hydrology.js, lib/catchments.js). One sample type at a time. The
// terrain is routed once per terrain in a worker (lib/hydrologyClient.js); everything else recomputes instantly.
// TASKS.csv #4070 (Geochem panes) — on the shared step shell (StepDialog): Sites (the sample type, the element, snapping, the stream size), Anomaly (the
// background, the anomaly rule, the catchment geology) and Ranking (the table; Show catchments on the map, the gold primary, with the other layers and the
// exports beside it). Without terrain it is one step that says so. How productivity is worked and what a follow-up reach is moved into the Help card.
import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useEffect, useMemo, useState } from "react";
import { gradeUnitLabel } from "../lib/geochemColumns.js"; // TASKS.csv #3749 — g/t for a precious metal stored in ppm, in the labels
import { Download } from "./icons.js";
import { useStore } from "../lib/store.jsx";
import { requestModuleAction } from "../lib/menuRequests.js"; // TASKS.csv #4042
import { routeTerrainAsync } from "../lib/hydrologyClient.js";
import { analyseCatchments, catchmentImage, streamNetwork, followUpGpx, catchmentBands, streamMediaOf, DEFAULT_CATCHMENT_OPTS } from "../lib/catchments.js";
import { pointTransform } from "../lib/reproject.js";
import { exportCrs, exportXY, gridBandsToWorld, tiedExportNote } from "../lib/tiedExport.js"; // TASKS.csv #1021; a tied local grid: #2322
import { gridToGeoTIFF, nodeGridGeometry, saveGeoTIFF } from "../lib/gridExport.js"; // TASKS.csv #854
import { makeValueGrid } from "../lib/raster.js";
import { f32ToB64 } from "../lib/inversion.js";
import { saveFile } from "../lib/desktop.js";
import { backdropProps, sel, th, td } from "../lib/modalStyles.js";
import { t as tr } from "../lib/i18n.js";
import { toExportCsv, crsCell } from "../lib/tabular.js"; // TASKS.csv #1022 — every exported CSV: all columns, formula cells escaped; crsCell: #1064
import { catchmentRows } from "../lib/tableExports.js"; // TASKS.csv #1083
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap)
import { arrMax } from "../lib/arrayStats.js"; // TASKS.csv #4624 — no Math.min / Math.max spread over a growing array
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

const fmt = (v, d = 2) => (v == null || !Number.isFinite(v) ? "—" : Math.abs(v) >= 100 ? Math.round(v).toLocaleString() : Math.abs(v) >= 1 || v === 0 ? v.toFixed(d) : v.toPrecision(Math.max(2, d))); // small values (Cu in %) keep their digits

export default function CatchmentsPanel({ onClose }) {
  const { surfaceSamples, surfaceElements, terrain, mapLayers = [], geochemThresholds = [], addRaster, addBoundary, project } = useStore();
  const units = useMemo(() => Object.fromEntries(surfaceElements.map((e) => [e.symbol, e.unit])), [surfaceElements]);
  // TASKS.csv #4192 — only samples taken from a stream: a rock chip is a piece of one outcrop and does not carry a catchment, so its "productivity" and "follow-up reach" mean nothing
  // (199 rock chips were ranked as stream sediments when the project held no stream sample, the old fallback to every medium). With none, step 1 says so.
  const media = useMemo(() => streamMediaOf(surfaceSamples), [surfaceSamples]);
  const [opts, setOpts] = useState(() => ({ ...DEFAULT_CATCHMENT_OPTS, medium: media[0] || "stream sediment", symbol: surfaceElements.find((e) => e.symbol === "Cu")?.symbol || surfaceElements[0]?.symbol || null }));
  const set = (p) => setOpts((o) => ({ ...o, ...p }));
  const [route, setRoute] = useState(null);
  const [status, setStatus] = useState(null);
  const [msg, setMsg] = useState(null);
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (!terrain) return;
    let alive = true;
    setStatus("routing");
    const t0 = performance.now();
    routeTerrainAsync(terrain).then((r) => { if (alive) { setRoute(r); setStatus({ ms: Math.round(performance.now() - t0) }); } }).catch((e) => alive && setStatus({ failed: failedNotice(tr("Couldn't route the terrain."), e) }));
    return () => { alive = false; };
  }, [terrain]);
  const a = useMemo(() => (route && opts.symbol && media.length ? analyseCatchments(surfaceSamples, route, terrain, opts, { units, thresholds: geochemThresholds, mapLayers }) : null), [route, media, surfaceSamples, terrain, opts, units, geochemThresholds, mapLayers]);
  const polyLayers = mapLayers.filter((l) => l.geomType === "polygon" && l.features?.length);
  const lithoLayer = polyLayers.find((l) => String(l.id) === String(opts.lithoLayer));
  const unit = units[opts.symbol] || "ppm";

  const showCatchments = () => {
    const img = catchmentImage(a), c = document.createElement("canvas");
    c.width = img.width; c.height = img.height;
    c.getContext("2d").putImageData(new ImageData(img.data, img.width, img.height), 0, 0);
    const [x0, y0, x1, y1] = terrain.bbox, hx = a.g.dx / 2, hy = a.g.dy / 2; // node grid -> pixel edges
    // TASKS.csv #851 — the productivity (or, without one, the class) rides along as the raster's values (#326 grid, block-
    // averaged like an imported GeoTIFF) so the Evidence overlay can use the ranked catchments as an evidence layer
    const { g, cls, prod } = cellBands(), band = prod.some(Number.isFinite) ? prod : cls;
    const vg = makeValueGrid(band, g.nx, g.ny, g.x0, g.yTop, g.dx, g.dy, (v) => !Number.isFinite(v));
    let valid = 0; for (let i = 0; i < vg.values.length; i++) if (Number.isFinite(vg.values[i])) valid++;
    addRaster({ name: `Catchments: ${opts.symbol} in ${opts.medium} (${a.thresholdLabel})`, bbox: [x0 - hx, y0 - hy, x1 + hx, y1 + hy], dataUrl: c.toDataURL("image/png"), drapeMode: "terrain", opacity: 0.8, grid: { ...vg, values: f32ToB64(vg.values), valid } });
    setMsg(tr("Added the catchments as a map layer: red = anomalous, orange = above background, blue = background. Values are the catchment {band}, used by Targeting evidence and GeoTIFF export.", { band: band === prod ? tr("productivity") : tr("class") }));
  };
  // class / site rank / productivity per terrain node: the GeoTIFF bands (#854) and the map raster's values (#851)
  const cellBands = () => {
    const g = nodeGridGeometry(terrain);
    return { g, ...catchmentBands(a, g.nx * g.ny) }; // #1017 — bands in lib, tested
  };
  const showStreams = () => {
    const lines = streamNetwork(route, terrain, a.minCells);
    // open lines (#408: boundaries without closedFlags are drawn closed), lifted clear of the terrain mesh
    addBoundary({ name: `Streams (over ${opts.minAreaKm2} km², Strahler order 1-${Math.max(0, arrMax(lines.map((l) => l.order)))})`, polylines: lines.map((l) => l.points.map(([x, y]) => ({ x, y }))), closedFlags: lines.map(() => false), lift: 4, color: "#2f7fc1", drapeMode: "terrain" });
    setMsg(tr("Added {n} stream links as lines draped on the terrain.", { n: lines.length }));
  };
  const showReaches = () => {
    const rs = a.results.filter((r) => r.reach?.length > 1);
    addBoundary({ name: `Follow-up reaches: ${opts.symbol} in ${opts.medium}`, polylines: rs.map((r) => r.reach.map(([x, y]) => ({ x, y }))), closedFlags: rs.map(() => false), lift: 6, color: "#d7301f", drapeMode: "terrain" });
    setMsg(tr("Added {n} follow-up reach(es) as lines.", { n: rs.length }));
  };
  // TASKS.csv #1021 — the coordinate system is asked for if it was never chosen, and a GPS file is never written with raw
  // x / y as latitude / longitude (when no transform to WGS 84 loads it says so instead)
  const exportGpx = async () => {
    const ex = await exportCrs(project); if (!ex) return; // #2322 — a tied local grid: through its tie
    const { epsg } = ex, T = pointTransform(epsg, 4326), P = exportXY(ex.tie);
    if (!T) { setMsg(tr("EPSG:{epsg} could not be converted to latitude / longitude, so no GPS file was written.", { epsg })); return; }
    saveFile({ suggestedName: `follow_up_${opts.symbol}.gpx`, threeD: false, filters: [{ name: "GPX", extensions: ["gpx"] }], content: followUpGpx(a, (x, y) => T(...P(x, y)), `Follow-up reaches: ${opts.symbol} in ${opts.medium}`) });
  };
  // TASKS.csv #854 — the catchment grid for QGIS: class / site rank / productivity per cell
  const exportTif = async () => {
    const ex = await exportCrs(project); if (!ex) return; // #1021; #2322 — a tied local grid: resampled through its tie
    const { epsg } = ex, { g, cls, rank, prod } = cellBands();
    saveGeoTIFF(`catchments_${opts.symbol}.tif`, gridToGeoTIFF({ ...gridBandsToWorld({ ...g, bands: [{ values: cls }, { values: rank }, { values: prod }] }, ex.tie), epsg }));
    setMsg(tr("GeoTIFF: band 1 = class (1 background, 2 above background, 3 anomalous), band 2 = site rank, band 3 = productivity; no data −9999; {epsg}.", { epsg: `EPSG:${epsg}` }) + tiedExportNote(ex.tie));
  };
  const exportCsv = () => saveFile({ suggestedName: `catchments_${opts.symbol}.csv`, filters: [{ name: "CSV", extensions: ["csv"] }], content: toExportCsv(catchmentRows(a, { symbol: opts.symbol, unit, crs: crsCell(project) })) }); // #1083 — rows in lib, tested

  // TASKS.csv #4042 — where new sites are planned
  const planLink = <button data-btn-own="" type="button" data-plan-stream-sites="" onClick={() => { onClose(); requestModuleAction("plan-stream-sites", { tab: "streams" }); }} style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: "var(--color-accent-dark)", fontSize: "var(--font-size-sm)", textDecoration: "underline", alignSelf: "flex-start" }}>{tr("Plan new sites: Plan survey › Stream sites")}</button>;
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{tr("Stream catchments")}</summary>
      <div style={note}>{tr("Catchments, dilution correction and drainage ranking for stream programs")}</div>
      {terrain
        ? <>
          <div style={{ ...note, marginTop: 6 }}>{tr("Productivity = (value − background) × catchment area (Hawkes 1976), in the element's unit · km². It assumes uniform erosion, over-corrects big catchments with lakes or flat valleys, and misses metals carried in solution.")}</div>
          <div style={{ ...note, marginTop: 6 }}>{tr("Follow-up reach: an anomalous site with none upstream; walk the channel above it, up to the next sites or the stream head. 'Anomalous upstream': the anomaly comes from further up.")}</div>
        </>
        : <div style={{ ...note, marginTop: 6 }}>{tr("Catchments need terrain: load a DEM or fetch SRTM / Copernicus over your sample area (Maps tab), or build one offline (Maps > Terrain > Terrain from points or contours…). High or Very high detail resolves small first-order catchments.")}</div>}
    </details>
  );
  const heading = tr("Stream catchments"); // the dialog's name, seen (not a tooltip)
  if (!terrain) {
    const one = [{ key: "terrain", label: tr("Terrain"), primary: { label: tr("Close"), onClick: onClose }, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={note}>{tr("Catchments need terrain: load or fetch one on the Maps tab.")}</div>
        {planLink}
      </div>
    ) }];
    return <StepDialog title={heading} onClose={onClose} steps={one} at={0} onAt={() => {}} help={help} width="min(560px, 94vw)" overlayProps={backdropProps(onClose)} />;
  }
  const routed = status === "routing" ? tr("Routing the terrain…") : route ? tr("Terrain {w} × {h} cells of {dx} × {dy} m, routed in {ms} ms; {f} cells filled.", { w: route.w, h: route.h, dx: Math.round(route.dx), dy: Math.round(route.dy), ms: status?.ms ?? "—", f: route.filledCells.toLocaleString() }) : "";
  const noRoute = !route && !status?.failed ? tr("Routing the terrain…") : "";
  const routeError = status?.failed ? <PaneMsg msg={status.failed} /> : null; // #5288 — in the dialog's error slot
  const steps = [
    { key: "sites", label: tr("Sites"), primary: { label: tr("Next: anomaly"), disabled: !route || !media.length }, hint: noRoute, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {!media.length && <div role="status" style={note}>{tr("No stream samples.")}</div>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={ctl}>{tr("Sample type")}<select value={opts.medium} onChange={(e) => set({ medium: e.target.value })} style={{ ...sel, display: "block", marginTop: 4 }}>{media.map((m) => <option key={m} value={m}>{tr(m)}</option>)}</select></label>
          <label style={ctl}>{tr("Element")}<select value={opts.symbol || ""} onChange={(e) => set({ symbol: e.target.value })} style={{ ...sel, display: "block", marginTop: 4 }}>{surfaceElements.map((e) => <option key={e.symbol} value={e.symbol}>{e.symbol} ({gradeUnitLabel(e.symbol, e.unit)})</option>)}</select></label>
          <label style={ctl}>{acrossLabel(tr("Snap sites within (m)"))}<NumberInput min="0" step="10" value={opts.snapM} onChange={(n) => set({ snapM: n })} style={{ ...sel, display: "block", marginTop: 4, width: 90 }} /></label>
          <label style={ctl}>{tr("Streams from (km²)")}<NumberInput min="0.01" step="0.1" value={opts.minAreaKm2} onChange={(n) => set({ minAreaKm2: n })} style={{ ...sel, display: "block", marginTop: 4, width: 90 }} /></label>
        </div>
        {route && <div style={note}>{routed}</div>}
      </div>
    ) },
    { key: "anomaly", label: tr("Anomaly"), primary: { label: tr("Next: ranking"), disabled: !a }, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={ctl}>{tr("Background")}<select value={opts.background} onChange={(e) => set({ background: e.target.value })} style={{ ...sel, display: "block", marginTop: 4 }}><option value="median">{tr("Median of the sites")}</option><option value="value">{tr("A value")}</option></select></label>
          {opts.background === "value" && <label style={ctl}>{unit}<NumberInput min="0" allowEmpty value={opts.backgroundValue ?? null} onChange={(n) => set({ backgroundValue: n || null })} style={{ ...sel, display: "block", marginTop: 4, width: 90 }} /></label>}
          <label style={ctl}>{tr("Anomalous from")}<select value={opts.anomalyFrom} onChange={(e) => set({ anomalyFrom: e.target.value })} style={{ ...sel, display: "block", marginTop: 4 }}><option value="saved">{tr("Saved threshold (Geochem > Thresholds)")}</option><option value="percentile">{tr("A percentile")}</option></select></label>
          {opts.anomalyFrom === "percentile" && <label style={ctl}>{tr("Percentile")}<NumberInput min="50" max="99.9" step="1" value={opts.percentile} onChange={(n) => set({ percentile: n })} style={{ ...sel, display: "block", marginTop: 4, width: 70 }} /></label>}
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={ctl}>{tr("Catchment geology (optional)")}<select value={opts.lithoLayer || ""} onChange={(e) => set({ lithoLayer: e.target.value || null, lithoField: null })} style={{ ...sel, display: "block", marginTop: 4, maxWidth: 170 }}><option value="">{tr("— none —")}</option>{polyLayers.map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}</select></label>
          {lithoLayer && <label style={ctl}>{tr("Unit field")}<select value={opts.lithoField || ""} onChange={(e) => set({ lithoField: e.target.value || null })} style={{ ...sel, display: "block", marginTop: 4 }}><option value="">—</option>{(lithoLayer.fields || []).map((f) => <option key={f} value={f}>{f}</option>)}</select></label>}
        </div>
      </div>
    ) },
    { key: "ranking", label: tr("Ranking"), primary: { label: tr("Show catchments on the map"), onClick: showCatchments, disabled: !a }, render: () => (
      <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 12 }}>
        {a && (
          <>
            <div style={note}>{tr("{n} {medium} sites; background {bg} {unit} ({how}); anomalous from {thr} {unit} ({rule}).", { n: a.results.length, medium: tr(opts.medium), bg: fmt(a.background), unit, how: opts.background === "value" ? tr("your value") : tr("median of the sites"), thr: fmt(a.threshold), rule: a.thresholdLabel })}</div>
            {a.notes.map((n) => <div key={n.text} style={{ ...note, color: "var(--color-warn-text)" }}>{tr(n.text, n.params)}</div>)}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" className="gs-btn" onClick={showStreams}>{tr("Add the stream network")}</button>
              <button type="button" className="gs-btn" onClick={showReaches} disabled={!a.results.some((r) => r.reach?.length > 1)}>{tr("Add follow-up reaches")}</button>
              <button type="button" className="gs-btn" style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={exportGpx} disabled={!a.results.some((r) => r.anomalous)}><Download size={14} />GPX</button>
              <button type="button" className="gs-btn" style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={exportCsv}><Download size={14} />CSV</button>
              <button type="button" className="gs-btn" style={{ display: "flex", alignItems: "center", gap: 6 }} onClick={exportTif} title={tr("The catchment grid as a GeoTIFF for QGIS")}><Download size={14} />GeoTIFF</button>
            </div>
            {msg && <div role="status" style={{ ...note, color: "var(--color-text)" }}>{msg}</div>}
            <div style={{ overflow: "auto", maxHeight: 380 }}>
              <table style={tbl}>
                <thead><tr><th style={th}>{tr("Rank")}</th><th style={{ ...th, textAlign: "start" }}>{tr("Site")}</th><th style={th}>{opts.symbol} ({gradeUnitLabel(opts.symbol, unit)})</th><th style={th}>{tr("Catchment km²")}</th><th style={th}>{tr("Own km²")}</th><th style={th}>{tr("Order")}</th><th style={th}>{tr("Productivity")}</th><th style={th}>{tr("Follow-up reach")}</th>{lithoLayer && opts.lithoField && <th style={{ ...th, textAlign: "start" }}>{tr("Catchment geology")}</th>}</tr></thead>
                <tbody>{[...a.results].sort((x, y) => (x.rank ?? 1e9) - (y.rank ?? 1e9)).map((r) => (
                  <tr key={r.k} style={{ color: r.placed ? undefined : "var(--color-text-muted)" }}>
                    <td style={td}>{r.rank ?? "—"}</td>
                    <td style={{ ...td, textAlign: "start" }}>{r.sample_id || `#${r.k + 1}`}</td>
                    <td style={{ ...td, color: r.anomalous ? "var(--color-danger-fg)" : undefined, fontWeight: r.anomalous ? 600 : 400 }}>{fmt(r.value, 3)}</td>
                    <td style={td}>{r.placed ? fmt(r.areaKm2) : tr("not placed")}</td>
                    <td style={td}>{r.placed ? fmt(r.ownKm2) : ""}</td>
                    <td style={td}>{r.order || "—"}</td>
                    <td style={td}>{fmt(r.productivity)}</td>
                    <td style={td}>{r.reachM ? `${Math.round(r.reachM).toLocaleString()} m` : r.anomalous ? tr("anomalous upstream") : ""}</td>
                    {lithoLayer && opts.lithoField && <td style={{ ...td, textAlign: "start" }}>{r.lith ? r.lith.slice(0, 2).map((l) => `${l.unit} ${l.pct.toFixed(0)}%`).join(", ") : ""}</td>}
                  </tr>
                ))}</tbody>
              </table>
            </div>
            {planLink}
          </>
        )}
      </div>
    ) },
  ];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={at} onAt={setAt} help={help} error={routeError} width="min(1100px, 96vw)" overlayProps={backdropProps(onClose)} />;
}

const ctl = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" };
const note = { fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)", lineHeight: 1.45 };
const tbl = { borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" };
