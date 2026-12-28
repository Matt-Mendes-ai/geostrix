// TASKS.csv #5948 (style A) — the Filter step of Maps › GeoTIFF / GXF (#4087): the grid, one of eleven filters and its own values, and the radiometric ternary image. RasterModule runs them.
import React from "react";
import { t as tr } from "../lib/i18n.js";
import { madeByIdw } from "../lib/eulerPlace.js"; // TASKS.csv #5602
import { magneticsFromName } from "../lib/filterDefault.js"; // TASKS.csv #2862
import { SURVEY_METHODS } from "../lib/geophysSurveys.js"; // TASKS.csv #2557 — the method's label
import { rasterMethodOf, filterBlockedBy, ternaryChoices, fieldFilterNeedsMethod, rasterUnitOf } from "../lib/rasterMethod.js"; // TASKS.csv #2557; #2835; #2837
import MoreFold from "./MoreFold.jsx";
import { PickBox, UnitBox } from "./tileParts.jsx";
import { Note, NumBox, Over, Switch } from "./tileRows.jsx";

const GRAVITY_UNIT_RE = /^(mgal|µgal|μgal|ugal)$/i; // TASKS.csv #2947 — gridFilters.js GRAVITY_UNITS (that module loads on first use, so the form keeps its own copy)
const text = (v) => (v == null ? "" : String(v));
const filters = () => [
  ["rtp", tr("Reduction to the pole (RTP)")], ["rtpa", tr("RTP for low latitudes (amplitude-corrected)")] /* TASKS.csv #1988 */, ["rte", tr("Reduction to the equator (RTE)")],
  ["vd1", tr("First vertical derivative (1VD)")], ["tilt", tr("Tilt derivative")], ["as", tr("Analytic signal (3D)")], ["upward", tr("Upward continuation")],
  ["tiltdepth", tr("Tilt-depth (contact depths)")] /* TASKS.csv #808 */, ["worms", tr("Worms (edges at several heights)")] /* TASKS.csv #1988 */, ["euler", tr("Euler deconvolution (source depths)")] /* TASKS.csv #1985 */,
  ["spectrum", tr("Power spectrum depths + matched filter")]];
const explain = () => ({ rtp: tr("For total-field magnetics, assuming induced magnetization (remanence breaks it). Unstable below ≈ 20° inclination: use RTP for low latitudes, RTE, tilt or analytic signal there."),
  rtpa: tr("RTP with amplitude from a steeper inclination (MacLeod, Jones & Dai 1993), stable near the magnetic equator. Same positions and shapes as RTP, lower amplitudes. Assumes induced magnetization."), // #1988
  rte: tr("Reduction to the equator (Leu 1982), stable at any inclination. Magnetic bodies show as lows elongated along the declination; flip the colour ramp to read highs."),
  euler: tr("Euler depth and position in sliding windows (Reid et al. 1990) on an RTP or gravity grid. Structural index = source shape; the window should span an anomaly (blank: 10 cells). The first run starts the engine."),
  worms: tr("Edges at doubling heights of upward continuation (Hornby et al. 1999): crests of the horizontal gradient. Run it on gravity, or on an RTP grid with the box ticked."), vd1: tr("Sharpens shallow sources; also amplifies noise."), tiltdepth: tr("Depth to the top of contacts along the tilt's zero contour, 1 / its horizontal gradient (Salem et al. 2007). For an RTP grid and near-vertical contacts; depth is below the sensor."), spectrum: tr("Radially averaged power spectrum: each straight segment's slope gives the mean depth of a group of sources (Spector & Grant 1970). Deep and shallow segments are fitted for you; a matched filter splits the grid."), tilt: tr("Angle between vertical and horizontal gradients (±90°); zero-crossings trace source edges whatever the depth or amplitude."), as: tr("Peaks over source edges regardless of magnetization direction — the honest choice where remanence breaks RTP."), upward: tr("Smooths out shallow sources to show the deeper / regional field; the height is metres above the grid's observation level.") });

// fr: the grid chosen; filterable: the ones to choose from; filt / setFilt: the filter and its values; fillIgrf(fr): the field from IGRF-14; assume: "It is a magnetic or gravity field", ticked per raster
export function FilterCard({ fr, filterable, rasters, geophysSurveys, setFilterFor, filt, setFilt, fillIgrf, assumeField, setAssumeField }) {
  if (!fr) return <div className="tl-card"><Note>{tr("No grid to filter yet.")}</Note></div>;
  const put = (patch) => setFilt((p) => ({ ...p, ...patch })), method = rasterMethodOf(fr, geophysSurveys), why = filterBlockedBy(filt.kind, method); /* #2557 */
  const pole = filt.kind === "rtp" || filt.kind === "rtpa" || filt.kind === "rte";
  return (
    <div className="tl-card">
      <PickBox label={tr("Grid")} title={fr.name} value={fr.id} onChange={setFilterFor} options={filterable.map((x) => [x.id, x.name])} />
      <PickBox label={tr("Filter")} name={tr("Grid filter")} value={filt.kind} onChange={(kind) => put({ kind })} options={filters()} />
      {filt.kind === "rtp" && magneticsFromName(fr, rasterMethodOf(fr, geophysSurveys)) && <Note>{tr("Opened on RTP: taken as magnetics from its name. Choose another filter above if it is not.")}</Note>}{/* #2862 */}
      {pole && (<>
        <div className="tl-pair">
          <UnitBox label={tr("Inclination °")} value={filt.inclination} onChange={(v) => put({ inclination: text(v), igrfSource: null })} aria-label={tr("Field inclination")} />
          <UnitBox label={tr("Declination ° (true)")} value={filt.declination} onChange={(v) => put({ declination: text(v), igrfSource: null })} aria-label={tr("Field declination, true north")} />
        </div>
        {/* TASKS.csv #2561 — I and D from IGRF-14 for the survey date */}
        <Over label={tr("Survey date")} as="div"><div className="mp-beside">
          <input type="date" className="tl-in" value={filt.date} onChange={(e) => put({ date: e.target.value })} aria-label={tr("Survey date (for IGRF)")} />
          <button className="gs-btn tl-btn" type="button" onClick={() => fillIgrf(fr)}>{tr("Fill from IGRF-14")}</button>
        </div></Over>
        {filt.igrfSource && <Note>{tr("Source: {source}", { source: filt.igrfSource })}</Note>}
      </>)}
      {filt.kind === "rtpa" && <Over label={tr("Amplitude inclination ° (blank: 20° or the field's own if steeper)")}>
        <NumBox allowEmpty min={0} max={90} value={filt.amplitudeInclination} onChange={(v) => put({ amplitudeInclination: text(v) })} aria-label={tr("Amplitude-correction inclination")} /></Over>}
      {filt.kind === "euler" && (<>
        <PickBox label={tr("Structural index")} value={filt.si} onChange={(si) => put({ si })} options={[["0", tr("SI 0: magnetic contact")], ["1", tr("SI 1: magnetic dyke, sill or thin-sheet edge")], ["2", tr("SI 2: magnetic pipe; gravity sphere")], ["3", tr("SI 3: magnetic sphere (dipole)")]]} />
        <UnitBox label={tr("Window (m)")} min={0} value={filt.window} onChange={(v) => put({ window: text(v) })} aria-label={tr("Euler window size")} />
        {madeByIdw(fr, rasters) && <Note warn>{tr("IDW grids make depths too shallow: use minimum curvature.")}</Note>}{/* TASKS.csv #5602 */}
      </>)}
      {filt.kind === "worms" && <Switch label={tr("Magnetic RTP grid: integrate it first (pseudo-gravity)")} checked={!!filt.integrate} onChange={(e) => put({ integrate: e.target.checked })} />}
      {(filt.kind === "vd1" || filt.kind === "as") && GRAVITY_UNIT_RE.test(String(rasterUnitOf(fr) || "").trim()) && ( /* TASKS.csv #2947 — a gravity derivative's unit */
        <PickBox label={tr("Derivative in")} name={tr("Unit of the gravity derivative")} value={filt.gravPer || "km"} onChange={(gravPer) => put({ gravPer })} options={[["km", tr("per kilometre (as published)")], ["m", tr("per metre")], ["E", tr("Eötvös")]]} />
      )}
      {filt.kind === "upward" && <UnitBox label={tr("Height (m)")} min={1} value={filt.height} onChange={(v) => put({ height: text(v) })} aria-label={tr("Upward continuation height")} />}
      {/* #4087 — what the filter does and assumes, behind its More */}
      <MoreFold style={{ marginBottom: 0 }}><Note>{explain()[filt.kind]}</Note></MoreFold>
      {why && <Note>{why === "magnetic" ? tr("\"{name}\" is {method}: reducing to the pole or equator only suits a magnetic field (gravity is already vertical). Use the derivatives, continuation, worms or Euler.", { name: fr.name, method: tr(SURVEY_METHODS[method].label) }) : tr("\"{name}\" is {method}: these filters assume a magnetic or gravity field (a potential field), which this grid is not.", { name: fr.name, method: tr(SURVEY_METHODS[method].label) })}</Note>}
      {!method && fieldFilterNeedsMethod(filt.kind) && (<>{/* TASKS.csv #2835 / #2842 */}
        <div className="tl-caution">{tr("\"{name}\" has no method set. Set 'This grid is' on its card, or tick to run anyway: this filter assumes a magnetic or gravity field, not EM, radiometric or IP.", { name: fr.name })}</div>
        <Switch label={tr("It is a magnetic or gravity field")} checked={!!assumeField[fr.id]} onChange={(e) => setAssumeField((p) => ({ ...p, [fr.id]: e.target.checked }))} />
      </>)}
    </div>
  );
}

// TASKS.csv #375 — the radiometric ternary image, from three grids (#2559: opening it fills each channel known from one import)
export function TernaryCard({ gridRasters, geophysSurveys, tern, setTern, onOpen, onBuild }) {
  return (
    <MoreFold className="tl-card mp-more" summary={tr("Radiometric ternary image (K-eTh-eU)…")} style={{ marginBottom: 0 }} onToggle={(e) => { if (e.currentTarget.open) onOpen(); }}>
      <div className="mp-part">
        {[["k", "K (red)"], ["th", tr("eTh (green)")], ["u", tr("eU (blue)")]].map(([key, label]) => {
          const all = ternaryChoices(gridRasters, key, (x) => rasterMethodOf(x, geophysSurveys)); // #2557
          return <PickBox key={key} label={label} name={tr("{label} grid", { label })} value={tern[key]} onChange={(v) => setTern((p) => ({ ...p, [key]: v }))}
            options={[["", tr("Choose a grid…")], ...all.map(({ raster: g, other }) => [g.id, other ? tr("{name} (not radiometric)", { name: g.name }) : g.name])]} />;
        })}
        <button className="gs-btn gs-btn--block tl-btn" type="button" onClick={onBuild}>{tr("Build the ternary image")}</button>
      </div>
    </MoreFold>
  );
}
