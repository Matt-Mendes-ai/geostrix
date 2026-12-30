import { failedNotice } from "../lib/failedNotice.js"; // TASKS.csv #5288
import PaneMsg from "./PaneMsg.jsx"; // TASKS.csv #5288
import React, { useEffect, useMemo, useRef, useState } from "react";
import SourceCrsField from "./SourceCrsField.jsx"; // TASKS.csv #488
import { Upload, Trash2 } from "./icons.js";
import ImageTiePointCanvas, { ZoomRow } from "./ImageTiePointCanvas.jsx"; // TASKS.csv #4317 — zoom / pan / drag points, as the section georeferencer (#632)
import StepDialog, { stepDialogStyles } from "./StepDialog.jsx"; // TASKS.csv #4073 — the shared step shell (Escape and the focus trap, #238)
import { useLeaveGuard } from "../lib/leaveGuard.js"; // TASKS.csv #5397
import { fitAffine, residuals, georeferenceImage, collarControlXY } from "../lib/georef.js"; // collarControlXY: TASKS.csv #1763
import { useStore } from "../lib/store.jsx"; // TASKS.csv #1763 — the project's collars
import { reprojectXY, getProj4Def, getProj4DefSync, isMetricProjectedEpsg } from "../lib/reproject.js"; // TASKS.csv #290; metric: #1628
import { activateOnKey } from "../lib/a11y.js"; // TASKS.csv #238 — Enter/Space on clickable non-button elements
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786 — messages in the interface language
import { mineSourceOf, isMineSource, mineChoiceToProject, mineChoiceFromProject, mineSourceSentence } from "../lib/mineGrid.js"; // TASKS.csv #2684
import { tieOf, fileToLocal, localToWorld } from "../lib/localGridTie.js"; // TASKS.csv #6050
import { tiedNote, keptNote } from "../lib/boundaryImport.js"; // TASKS.csv #6050
import { requestProjectCrs } from "../lib/projectCrsRequest.js"; // TASKS.csv #6050
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { acrossLabel } from "../lib/metreUnits.js"; // TASKS.csv #5340

// TASKS.csv #129 — QGIS-specialist audit finding: "there's no way to georeference an ungeoreferenced
// scanned map ... the way QGIS's Georeferencer does with manual control points." This is that tool:
// load a plain image (a scanned assessment-report map or claim sketch — PNG, JPG, or a TIFF decoded by geotiff.js since
// TASKS.csv #1855), click
// points on it, type the matching real-world X/Y for each, and once >=3 non-collinear points are
// placed the image is resampled into an axis-aligned world-space raster (see georef.js's
// georeferenceImage — the same "forward-project corners for a bbox, inverse-sample per pixel" shape
// reprojectGrid already uses) and handed back via onImport, same shape RasterModule's
// other importers produce ({name, bbox, dataUrl}).

// TASKS.csv #290 (QGIS-specialist review) — the control-point table had no CRS field: typed X/Y were
// assumed to already be in the project's EPSG. But the real use case for this tool is a SCANNED
// HISTORIC MAP (a BC assessment-report figure), and those very often print only latitude/longitude or
// an older datum's grid. Collar import has had a Source CRS field since #120/#205; this is the same
// idea for tie points, reprojecting each one into the project EPSG before the affine fit rather than
// after, so RMSE and the residual column stay in project units and mean what they say.
// Low severity by design — a wildly wrong CRS shows up immediately as a terrible RMSE rather than
// silently — but "immediately visible" isn't the same as "correctable", and it wasn't correctable.
export default function GeoreferencerModal({ onImport, onClose, projectEpsg }) {
  const [img, setImg] = useState(null); // { bitmap, width, height, dataUrl } | null
  const [points, setPoints] = useState([]); // [{id, px, py, x, y, hole?}]
  const leave = useLeaveGuard(onClose, points.length > 0, { message: () => tr("Close and lose the points you placed?"), name: tr("Georeferencer") }); // TASKS.csv #5397
  const { collars = [], project } = useStore(); // #1763; project: #2684
  const holes = useMemo(() => collars.filter((c) => c?.hole_id != null && Number.isFinite(c.x) && Number.isFinite(c.y)).sort((a, b) => String(a.hole_id).localeCompare(String(b.hole_id), undefined, { numeric: true })), [collars]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const fileInput = useRef(null);

  // TASKS.csv #1628 (review #1497, Lawyers) — the result is named after the file (every scan was 'Georeferenced scan')
  const [fileStem, setFileStem] = useState("");
  const loadImage = async (file) => {
    setError(null);
    setFileStem(String(file?.name || "").replace(/\.[^.]+$/, ""));
    if (/\.tiff?$/i.test(file.name)) { // TASKS.csv #1855 — decoded by geotiff.js, as the GeoTIFF import does
      try {
        const { decodeTiffImage } = await import("../lib/raster.js");
        const t = await decodeTiffImage(file);
        setImg({ bitmap: t.canvas, width: t.width, height: t.height });
        setPoints([]);
      } catch (err) { setError(failedNotice(tr("Couldn't read the image."), err)); }
      return;
    }
    const url = URL.createObjectURL(file);
    const bitmap = new window.Image();
    bitmap.onload = () => {
      setImg({ bitmap, width: bitmap.naturalWidth, height: bitmap.naturalHeight });
      setPoints([]);
      URL.revokeObjectURL(url);
    };
    bitmap.onerror = () => { setError(tr("Couldn't load this image: PNG, JPG or TIFF only.")); URL.revokeObjectURL(url); };
    bitmap.src = url;
  };

  // TASKS.csv #4317 (a user, via LinkedIn: "we cannot zoom in or zoom out to pick up the right point") — a whole map sheet shown at 700 px put
  // several source pixels under one screen pixel; the points are now placed on #632's zoomable canvas, in fractional source pixels
  const addPoint = (px, py) => setPoints((p) => [...p, { id: `cp_${Date.now()}_${p.length}`, px, py, x: "", y: "" }]);

  const updatePoint = (id, patch) => setPoints((p) => p.map((pt) => (pt.id === id ? { ...pt, ...patch } : pt)));
  const removePoint = (id) => setPoints((p) => p.filter((pt) => pt.id !== id));

  // TASKS.csv #290 — "" means "already in the project's CRS" (the previous, only behavior).
  const [cpEpsg, setCpEpsg] = useState(""); // #488 — "" = same as project (any listed CRS, chosen by name)
  // TASKS.csv #2684 — 'Local mine grid (no CRS)': the points are read on the project's mine grid and brought in through its tie before the fit
  const mineChoice = useMemo(() => mineSourceOf(project), [project]), cpMine = isMineSource(cpEpsg);
  const needsReproject = !cpMine && !!cpEpsg && !!projectEpsg && Number(cpEpsg) !== Number(projectEpsg);
  const degreesIn = (c) => /\+proj=longlat/.test(getProj4DefSync(c) || "");
  // TASKS.csv #6050 — projectEpsg is null while the project has no CRS (never the placeholder). A CRS named for the points then asks for the project's, once, and so does an
  // import of points with none named; put off, the numbers stay as typed. A local grid is not asked: its tie, when it has one, brings a named CRS in
  const named = !cpMine && !!cpEpsg, tie = projectEpsg ? null : tieOf(project), viaTie = named && !!tie, kept = named && !projectEpsg && !tie;
  const unset = project?.crsSet === false && !project?.localGrid, asked = useRef(false), [, defsRead] = useState(0);
  useEffect(() => { if (tie) getProj4Def(Number(tie.epsg)).then(() => defsRead((n) => n + 1)); }, [tie]); // a registry code loads on demand (#834)
  const chooseCp = async (c) => {
    setCpEpsg(c);
    if (!c || isMineSource(c) || !unset || asked.current) return;
    asked.current = true; await getProj4Def(Number(c));
    requestProjectCrs(tr("No CRS is set for this project."), null, degreesIn(c) ? null : Number(c), { what: "points" });
  };
  const isGeographicCp = named && Number(cpEpsg) !== Number(projectEpsg) && degreesIn(cpEpsg);
  // Set when a CRS was asked for but can't be used — surfaced in the UI instead of silently falling
  // back to "assume project coordinates", which is exactly the failure this row is about.
  const crsError = needsReproject && !getProj4DefSync(cpEpsg)
    ? `EPSG:${cpEpsg} isn't one GeoStrix can reproject — control points are being used as-is (i.e. assumed to already be in EPSG:${projectEpsg}).`
    : needsReproject && !getProj4DefSync(projectEpsg)
      ? `This project's own EPSG:${projectEpsg} isn't one GeoStrix can reproject to — control points are being used as-is.`
      : null;

  const usablePoints = (() => {
    const parsed = points.filter((p) => p.x !== "" && p.y !== "" && Number.isFinite(Number(p.x)) && Number.isFinite(Number(p.y)))
      .map((p) => ({ ...p, x: Number(p.x), y: Number(p.y) }));
    if (cpMine) { const T = mineChoiceToProject(mineChoice, projectEpsg); return T ? parsed.map((p) => { const [x, y] = T(p.x, p.y); return Number.isFinite(x) && Number.isFinite(y) ? { ...p, x, y } : p; }) : parsed; } // #2684
    if (viaTie) return parsed.flatMap((p) => { const l = fileToLocal(tie, p.x, p.y, cpEpsg); return l ? [{ ...p, ...l }] : []; }); // #6050
    if (!needsReproject || crsError) return parsed;
    // Reprojected BEFORE the fit (not after), so the affine transform, its RMSE and the per-point
    // residual column below are all expressed in the project's own world units.
    return parsed.map((p) => { const t = reprojectXY(p.x, p.y, cpEpsg, projectEpsg); return t ? { ...p, x: t.x, y: t.y } : p; });
  })();

  // #2684 — a collar's X / Y on the mine grid (its project coordinates taken back through the tie)
  const mineCollarXY = (c) => {
    const F = mineChoiceFromProject(mineChoice, projectEpsg);
    if (!F || !Number.isFinite(c?.x) || !Number.isFinite(c?.y)) return null;
    const [x, y] = F(c.x, c.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x: String(+x.toFixed(3)), y: String(+y.toFixed(3)) } : null;
  };
  const fit = useMemo(() => {
    if (usablePoints.length < 3) return null;
    try { return fitAffine(usablePoints); } catch { return null; }
  }, [usablePoints]);

  const fitResiduals = useMemo(() => (fit ? residuals(fit, usablePoints) : null), [fit, usablePoints]);
  const rmse = fitResiduals ? Math.sqrt(fitResiduals.reduce((s, r) => s + r.error ** 2, 0) / fitResiduals.length) : null;

  const doImport = async () => {
    if (!img || !fit) return;
    setBusy(true);
    setError(null);
    try {
      const { askCrsForRows, isPlace } = await import("../modules/viewer/importPipelineCrs.js");
      if (unset && !asked.current && !cpEpsg && isPlace(usablePoints)) { // #6050
        asked.current = true;
        if (await askCrsForRows({ file: fileStem, headers: [], rows: [], points: usablePoints.map((p) => ({ x: p.x, y: p.y })) }) === undefined) return; // another project is shown
      }
      const srcCanvas = document.createElement("canvas");
      srcCanvas.width = img.width; srcCanvas.height = img.height;
      const sctx = srcCanvas.getContext("2d");
      sctx.drawImage(img.bitmap, 0, 0);
      const imageData = sctx.getImageData(0, 0, img.width, img.height);
      const result = georeferenceImage(imageData, img.width, img.height, fit);
      const outCanvas = document.createElement("canvas");
      outCanvas.width = result.outW; outCanvas.height = result.outH;
      const octx = outCanvas.getContext("2d");
      octx.putImageData(new ImageData(result.data, result.outW, result.outH), 0, 0);
      onImport({ name: fileStem ? `${fileStem} (georeferenced)` : "Georeferenced scan", bbox: result.bbox, dataUrl: outCanvas.toDataURL("image/png") }); // #1628
    } catch (err) {
      setError(failedNotice(tr("Couldn't georeference the image."), err));
    } finally {
      setBusy(false);
    }
  };

  const outlierWarn = rmse > 0 && fitResiduals.some((r) => r.error > rmse * 3);
  // TASKS.csv #5779 (group 11, approved as drawn 2026-12-26) — one screen: the picture as large as the window allows, and beside it the points with their error and the RMSE,
  // which follow each point placed. The pixel of a point is its number's tooltip; the long explanations are in the Help card
  const heading = tr("Georeferencer");
  const help = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-text)", marginBottom: 4 }}>{heading}</summary>
      <div style={note}>{tr("Load a scanned map or claim sketch (PNG / JPG / TIFF), click points on it, and type the matching real-world coordinates for each.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{holes.length > 0 ? tr("Click on the image to add a point, then pick the collar it shows, or enter its known real-world X/Y here.") : tr("Click on the image to add a point, then enter its known real-world X/Y here.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Scroll to zoom, drag to pan, drag a point to move it.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Points in another CRS are reprojected to the project's CRS before the fit, so the errors are in project units.")}</div>
      <div style={{ ...note, marginTop: 6 }}>{tr("Exact fit: three points always fit this transform exactly, so they cannot show an error. Add a fourth point to check the others.")}</div>
    </details>
  );
  const screen = () => (
    <div style={{ flex: "1 1 100%", height: "100%", minWidth: 0, minHeight: 0, display: "flex", gap: 16 }}>{/* the picture stays; the column beside it scrolls */}
      {img ? (
        <ImageTiePointCanvas image={img} points={points} fill onAdd={addPoint} onMove={(id, px, py) => updatePoint(id, { px, py })}
          end={<button type="button" className="gs-btn gs-btn--sm" onClick={() => fileInput.current.click()}>{tr("Choose another…")}</button>} />
      ) : (
        <div style={{ flex: "1 1 0", minWidth: 0, display: "flex", flexDirection: "column", gap: 7 }}>
          <ZoomRow off />
          <div style={{ flex: 1, minHeight: 160, border: "1px dashed var(--color-border-light)", borderRadius: 6, display: "flex", flexDirection: "column", gap: 10, alignItems: "center", justifyContent: "center", color: "var(--color-text-muted)" }}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) loadImage(f); }}>
            <Upload size={30} />
            <button type="button" className="gs-btn" onClick={() => fileInput.current.click()}>{tr("Load image (PNG / JPG / TIFF)…")}</button>
          </div>
        </div>
      )}
      <input ref={fileInput} type="file" accept=".png,.jpg,.jpeg,.tif,.tiff" style={{ display: "none" }} onChange={(e) => { const f = e.target.files[0]; if (f) loadImage(f); e.target.value = ""; }} />
      <div style={{ flex: "0 0 clamp(424px, 34vw, 440px)", minWidth: 0, minHeight: 0, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
        {/* TASKS.csv #290 — control-point CRS. Defaults to "same as project" */}
        <SourceCrsField near
          label={tr("Control points are in")} value={cpEpsg} onChange={(c) => chooseCp(c === "" ? "" : String(c))} mineGrid={mineChoice /* #2684 */}
          defaultText={projectEpsg ? `${tr("the project's CRS")} · EPSG:${projectEpsg}` : tr("the project's coordinates") /* #6073: it has no CRS */}
          title={tr("The CRS of the coordinates printed on the scanned map (e.g. WGS 84, BC Albers); they are reprojected to the project's CRS before the fit.")}
        />
        {cpMine && mineChoice?.kind !== "local" && ( /* #2684 */
          <div style={{ fontSize: "var(--font-size-sm)", color: mineChoice?.kind === "tie" ? "var(--color-text-secondary)" : "var(--color-warn-text)" }}>{mineSourceSentence(mineChoice, projectEpsg).trim()}</div>
        )}
        {needsReproject && !crsError && <div style={note}>{tr("Reprojected EPSG:{cpEpsg} → EPSG:{projectEpsg} before the fit.", { cpEpsg, projectEpsg })}</div>}
        {crsError && <div style={warnBox}>{crsError}</div>}
        {viaTie && <div style={note}>{sentence(tiedNote(cpEpsg, tie.epsg))}</div>}
        {kept && <div style={warnBox}>{sentence(keptNote(cpEpsg))}</div>}
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
          <span className="ge-stat">{tr("Points")} <b>{points.length}</b></span>
          {fit && fitResiduals.length > 3 && <span className="ge-stat">RMSE <b>{isMetricProjectedEpsg(projectEpsg) ? `${rmse.toFixed(2)} m` : tr("{rmse} project units", { rmse: rmse.toFixed(2) })}</b></span>}
        </div>
        {fit && fitResiduals.length === 3 && <div style={note}>{tr("Exact fit: add a fourth point to check the error.")}</div>}{/* #1628 — an affine has 6 unknowns: three points fit it exactly, whatever they are */}
        {points.length === 0 ? (
          <div style={note}>{holes.length > 0 ? tr("Click the image, then pick a collar or type X / Y.") : tr("Click the image, then type X / Y.")}</div>
        ) : (
          <div style={{ overflow: "auto", flex: "0 1 auto", minHeight: 150 }}>
        <table style={{ borderCollapse: "collapse", fontSize: "var(--font-size-sm)", width: "100%" }}>
          <thead><tr><th style={th}>#</th>{holes.length > 0 && <th style={th}>{tr("Collar")}</th>}<th style={th}>{isGeographicCp ? tr("Longitude") : tr("World X")}</th><th style={th}>{isGeographicCp ? tr("Latitude") : tr("World Y")}</th><th style={{ ...th, textAlign: "end" }}>{acrossLabel(tr("Error (m)"))}</th><th style={th}></th></tr></thead>
          <tbody>
            {points.map((p, i) => {
              const r = fitResiduals?.find((rr) => rr.id === p.id);
              return (
                <tr key={p.id}>
                  <td style={td} title={`${tr("Pixel")} ${p.px}, ${p.py}`}>{i + 1}</td>
                  {holes.length > 0 && ( /* TASKS.csv #1763 — a collar the scan shows fills X / Y (in the control points' CRS) */
                    <td style={td}><select value={p.hole ?? ""} aria-label={tr("Collar at control point {n}", { n: i + 1 })} style={{ ...numInput, width: 92 }}
                      onChange={(e) => { const c = holes.find((h) => String(h.hole_id) === e.target.value); const xy = c ? (cpMine ? mineCollarXY(c) : kept ? null : viaTie ? collarControlXY(localToWorld(tie, c.x, c.y), { cpEpsg, projectEpsg: tie.epsg, reproject: reprojectXY, geographic: isGeographicCp }) : collarControlXY(c, { cpEpsg, projectEpsg, reproject: reprojectXY, geographic: isGeographicCp })) : null; /* mine: #2684 */ updatePoint(p.id, xy ? { hole: e.target.value, ...xy } : { hole: "" }); }}>
                      <option value="">{tr("(typed)")}</option>
                      {holes.map((h) => <option key={h.hole_id} value={String(h.hole_id)}>{h.hole_id}</option>)}
                    </select></td>
                  )}
                  <td style={td}><NumberInput allowEmpty value={p.x === "" ? null : p.x} onChange={(v) => updatePoint(p.id, { x: v == null ? "" : String(v), hole: "" })} style={numInput} aria-label={tr("Easting")} /></td>
                  <td style={td}><NumberInput allowEmpty value={p.y === "" ? null : p.y} onChange={(v) => updatePoint(p.id, { y: v == null ? "" : String(v), hole: "" })} style={numInput} aria-label={tr("Northing")} /></td>
                  <td style={{ ...td, textAlign: "end", fontVariantNumeric: "tabular-nums", color: r && r.error > (rmse || 0) * 2 ? "var(--color-danger-alt)" : "var(--color-text)" }}>{r && fitResiduals.length > 3 ? r.error.toFixed(2) : "—" /* #1628 — no error to show with three points */}</td>
                  <td style={td}><Trash2 aria-label={tr("Remove this control point")} title={tr("Remove this control point")} role="button" tabIndex={0} onKeyDown={activateOnKey} size={12} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={() => removePoint(p.id)} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
          </div>
        )}
        {/* a point far off the others stays seen, with what to check */}
        {fit && outlierWarn && <div style={warnBox}>{tr("One or more points has a much larger error than the rest — double-check its pixel click and typed coordinates.")}</div>}
      </div>
    </div>
  );
  const hint = !img ? tr("Load an image.") : usablePoints.length < 3 ? tr("Need at least 3 points with valid coordinates to fit a transform.") : "";
  const steps = [{ key: "points", label: heading, primary: { label: busy ? tr("Georeferencing…") : tr("Import"), onClick: doImport, disabled: !fit || busy }, hint, render: screen }];
  return <StepDialog title={heading} onClose={leave} steps={steps} at={0} onAt={() => {}} inlineHint help={help} error={error ? <PaneMsg msg={error} /> : null} width="min(1240px, 95vw)" panelStyle={{ height: "min(720px, 90vh)" }} />;
}

const sentence = (s) => `${s.charAt(0).toUpperCase()}${s.slice(1)}.`;
const { note, warn: warnBox } = stepDialogStyles;
const th = { position: "sticky", top: 0, background: "var(--color-bg)", zIndex: 1, padding: "4px 6px", color: "var(--color-text-secondary)", fontWeight: 500, textAlign: "start", borderBottom: "1px solid var(--color-border)" };
const td = { padding: "4px 6px", color: "var(--color-text)" };
const numInput = { width: 80, background: "var(--color-bg)", border: "1px solid var(--color-border)", borderRadius: 5, padding: "4px 6px", color: "var(--color-text)", fontSize: "var(--font-size-sm)" };
