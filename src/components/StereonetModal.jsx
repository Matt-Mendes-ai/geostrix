import React, { useEffect, useMemo, useState } from "react";
import { Download } from "./icons.js";
import { findOriQualityLayer, oriQualityIndex, filterByQuality, qualityLevels, qualityNote } from "../lib/oriQuality.js"; // TASKS.csv #1545
import { projectPole, projectLowerHemisphere, greatCirclePoints, fisherStats, kambContourGrid, roseDiagramBins, DEFAULT_TERZAGHI_MAX_WEIGHT, fabricShape, withNumericAttitude, roseCut } from "../lib/stereonet.js"; // withNumericAttitude: #5014; roseCut: #5009
import { useFoldOffer } from "../lib/viewer/foldOffer.js"; // TASKS.csv #5251
import { foldTrend } from "../lib/foldTrend.js"; // TASKS.csv #5251
import { azPrinted } from "../lib/dipText.js"; // TASKS.csv #5257 — azimuths read 0-359.9, never 360.0
import { netZoom } from "../lib/stereonetZoom.js"; // TASKS.csv #2971
import { colorForStructure, PALETTES } from "../lib/layers.js";
import { typeKeyOf, typeEntries } from "../lib/stereonetTypes.js"; // TASKS.csv #1440
import { TREND_MIN_PICKS, TREND_MAX_ALPHA95 } from "../lib/stereonetGroups.js"; // TASKS.csv #3845
import { pointInBoundary } from "../lib/pointInPolygon.js"; // TASKS.csv #3843
import { keepWhere, classEntries, areaEntries, keepPick, trendLabel, stereonetTrendName, surfacePicksOf, trendWeighted /* #5010 */, selectionLine, plottedTypes /* #5015 */ } from "../lib/stereonetGroups.js"; // TASKS.csv #3843
import { saveFile } from "../lib/desktop.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import AdvancedFold from "./AdvancedFold.jsx"; // TASKS.csv #5779
import DialogHelpCard from "./DialogHelpCard.jsx";
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { exportSvgMarkup } from "../lib/svgExport.js"; // TASKS.csv #1089 — font, size, no UI chrome
import { stereonetFurniture } from "../lib/figureFurniture.js"; // TASKS.csv #1068
import { betaReferenceCounts } from "../lib/coreOrientation.js"; // TASKS.csv #2055
import { pointInDomain } from "../lib/viewer/faultSide.js"; // TASKS.csv #5671
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926 — '0,05' and '0.05' both read
import { localDate } from "../lib/localDate.js"; // TASKS.csv #5871
const deg1 = (v) => (Number.isFinite(Number(v)) ? +Number(v).toFixed(1) : v); // TASKS.csv #1238 — alpha/beta picks carry full double precision

// TASKS.csv #141 — stereonet QC for structure picks (Leapfrog-specialist audit finding: dip/azimuth
// picks feed the anisotropy and structural-surface tools with no way to actually LOOK at the population
// of orientations first — a pole-plot/great-circle net is how a structural geologist normally checks
// "is this trend I'm about to feed the interpolator actually representative, or am I about to fit a
// surface to a couple of outliers." Lower-hemisphere, lets a geologist toggle equal-area (Schmidt, the
// standard for density-honest pole plots) vs equal-angle (Wulff), poles vs great circles vs both, and
// filter/color by structure type (fault, shear, contact, etc. — whatever's actually in the Structure
// layer) using the SAME colorForStructure the rest of the app already uses for that layer, so a color
// here means the same thing it does everywhere else in GeoStrix.
//
// Originally shipped WITHOUT density contouring (a first-pass pole/great-circle plot already answered
// the audit finding's core complaint). The Kamb contouring follow-up flagged in that first pass is now
// in (TASKS.csv #141 follow-up, "Density contours" checkbox below) — see kambContourGrid in
// stereonet.js for the method and the CONTOUR_LEVELS comment below for what the colours mean.
// TASKS.csv #278 — a rose diagram (circular frequency histogram of strike/dip-direction) is the
// stereonet's standard companion, and is added here as a second VIEW of the same population rather
// than a separate modal: every control on the right (structure type, spatial domain, Terzaghi) and
// every statistic applies identically to both, so splitting them into two windows would just mean
// setting the same filters twice and comparing across windows by memory.
// TASKS.csv #281 — `domains`/`domainFilter` add a SPATIAL filter alongside the existing type filter.
// Both are optional props: the modal still works standalone with picks alone (domainFilter absent =
// the domain control simply isn't offered), so nothing here depends on the caller having a scene.
// TASKS.csv #4073, #5779 — on the shared StepDialog, as one screen: source, type and plot along the top, the net, its reading beside it; the filters are in Fine-tune.
export default function StereonetModal({ picks: downholePicks, surfacePicks: surfacePicksIn = [], surfaceSets = null, onClose, onUseAsTrend, domains = [], domainFilter = null, customLayers = [], locate = null }) { // customLayers: TASKS.csv #1545
  const surfacePicks = useMemo(() => (surfaceSets ? surfacePicksOf(surfaceSets) : surfacePicksIn), [surfaceSets, surfacePicksIn]); // TASKS.csv #3843 - from the structure sets: class and area kept
  const foldOffer = useFoldOffer(); // TASKS.csv #5251 — the fold trend on offer (or just used): its axial plane and axis are drawn
  const [view, setView] = useState("stereonet"); // TASKS.csv #278 — "stereonet" | "rose"
  const [projection, setProjection] = useState("equalArea");
  const [showPoles, setShowPoles] = useState(true);
  const [showCircles, setShowCircles] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");
  const [qualityMax, setQualityMax] = useState(""); // TASKS.csv #1545 — "" = any orientation-line quality
  const oriLayer = useMemo(() => findOriQualityLayer(customLayers), [customLayers]);
  const qIndex = useMemo(() => (oriLayer ? oriQualityIndex(oriLayer) : null), [oriLayer]);
  const [domainId, setDomainId] = useState(""); // TASKS.csv #281 — "" = whole property
  const [showMean, setShowMean] = useState(true); // TASKS.csv #236
  const [zoomData, setZoomData] = useState(false); // TASKS.csv #2971 — the net rescaled to the poles (flat-lying beds sit in its inner few degrees)
  const [showContours, setShowContours] = useState(false); // TASKS.csv #141 follow-up (Kamb density)
  const [terzaghiOn, setTerzaghiOn] = useState(false); // TASKS.csv #280
  const [roseMode, setRoseMode] = useState("strike"); // TASKS.csv #278
  const [roseBin, setRoseBin] = useState(10); // TASKS.csv #278
  const [roseMinDip, setRoseMinDip] = useState(0); // TASKS.csv #1444 — strikes of steep planes only (0 = all)
  // TASKS.csv #428 — outcrop measurements (Geophysics > Surface structures) on the same net. #1440 — they carry the file's own
  // type text, so core "Bedding" and outcrop "Bedding" are one type (counted by source); with Both, outcrop poles are open.
  // TASKS.csv #5254 — beside a fold trend offer, whose axis comes from the core and the outcrop bedding, both sets (outcrop poles open)
  const [source, setSource] = useState(downholePicks.length ? (foldOffer && surfacePicks.length ? "both" : "downhole") : "surface");
  // TASKS.csv #5014 — each reading's dip and direction as numbers once (a text "45" plotted its pole at 45180 while the mean read 45)
  const picks = useMemo(() => [...(source === "downhole" ? downholePicks : source === "surface" ? surfacePicks : [...downholePicks, ...surfacePicks])].map(withNumericAttitude), [source, downholePicks, surfacePicks]);
  // TASKS.csv #2389 (review #2325, WA uranium) — nothing from either source: say where structure data comes from, as the Structures
  // pane and the Downhole plot do, instead of an empty net beside 'Mean orientation needs at least 2 picks'
  const noData = !downholePicks.length && !surfacePicks.length;
  const betaRefs = useMemo(() => betaReferenceCounts(picks), [picks]); // #2055 — the source shown (picks is declared above, filtered below)

  const typeList = useMemo(() => typeEntries(picks), [picks]); // #1440 — [{ key, label, core, outcrop }]
  const types = useMemo(() => typeList.map((t) => t.key), [typeList]);
  const labelOf = useMemo(() => new Map(typeList.map((t) => [t.key, t.label])), [typeList]);
  const colorOf = (p) => colorForStructure(labelOf.get(typeKeyOf(p)) ?? p.value); // one colour per type, whichever source
  const both = source === "both";
  // TASKS.csv #3843 - the Structure type list also offers a class ('Vein (all) 71': Vein + Vein Zone), and the readings' own area (the Zone column of the file) cuts the net to one prospect
  const classList = useMemo(() => classEntries(picks), [picks]);
  const areaList = useMemo(() => areaEntries(picks), [picks]);
  const [areaFilter, setAreaFilter] = useState("all");
  useEffect(() => { if (areaFilter !== "all" && !areaList.some((a) => a.key === areaFilter)) setAreaFilter("all"); }, [areaList, areaFilter]);
  // #1440 — a Source change keeps the chosen type when the new source has it
  useEffect(() => { if (typeFilter !== "all" && !types.includes(typeFilter) && !classList.some((c) => c.key === typeFilter)) setTypeFilter("all"); }, [types, typeFilter, classList]);

  // TASKS.csv #281 (structural-geology specialist review): the stereonet filtered by structure TYPE but
  // never by spatial DOMAIN, so on a property with two genuinely different structural domains (two fault
  // blocks with different fabric trends, say) the mean/Fisher/Kamb outputs silently averaged populations
  // that should never have been combined — and the result looked perfectly respectable, which is what
  // made it dangerous. This reuses the EXACT domain machinery the GemPy orientation feed already uses
  // (ViewerModule's filterRowsByDomain, TASKS.csv #89/#231) via the injected `domainFilter` callback,
  // rather than inventing a second, subtly-different definition of "inside a domain" for structural QC.
  // Applied BEFORE the type filter so the count readouts below describe the same subset the plot draws.
  const domainScoped = useMemo(() => {
    if (!domainId || !domainFilter) return picks;
    // Domains are defined against drillhole traces; outcrop readings have no hole, so a domain filter
    // keeps downhole picks only (stated next to the Source selector).
    return domainFilter(picks.filter((p) => !p.outcrop), domainId, pointInDomain);
  }, [picks, domainId, domainFilter]);

  // TASKS.csv #3843 — only the readings the 3D view shows now, and/or those inside one of the project's boundaries (locate: from the 3D view)
  const [viewOnly, setViewOnly] = useState(false), [boundaryId, setBoundaryId] = useState("");
  const boundary = useMemo(() => (locate?.boundaries || []).find((b) => b.id === boundaryId)?.polylines || null, [locate, boundaryId]);
  const placed = useMemo(() => keepWhere(domainScoped, locate && { inView: viewOnly ? locate.inView : null, boundary, collarXY: locate.collarXY }, pointInBoundary), [domainScoped, locate, viewOnly, boundary]);
  const typed = useMemo(() => (typeFilter === "all" && areaFilter === "all" ? placed : placed.filter((p) => keepPick(p, typeFilter, areaFilter))), [placed, typeFilter, areaFilter]); // #3843: a class and an area
  const keyList = useMemo(() => { const on = new Set(typed.map(typeKeyOf)); return typeList.filter((t) => on.has(t.key)); }, [typed, typeList]); // #4261 — the types of the picks on the net
  const qualityRes = useMemo(() => filterByQuality(typed, qualityMax === "" ? NaN : Number(qualityMax), qIndex), [typed, qualityMax, qIndex]); // #1545
  const filtered = qualityRes.kept;

  // TASKS.csv #280 — Terzaghi option object, shared by every statistic below so the stereonet, the
  // contours, the rose and the numeric readout can never disagree about which correction is in force.
  // A pick can only be weighted if it carries its hole's attitude at its own depth (holeAz/holeDip,
  // supplied by the caller) — offering the control at all is therefore gated on the data supporting it.
  const canTerzaghi = useMemo(() => picks.some((p) => p.holeAz != null && p.holeDip != null && !isNaN(p.holeAz) && !isNaN(p.holeDip)), [picks]);
  const terzaghi = useMemo(
    () => (terzaghiOn && canTerzaghi ? { enabled: true, maxWeight: DEFAULT_TERZAGHI_MAX_WEIGHT } : null),
    [terzaghiOn, canTerzaghi]
  );

  // TASKS.csv #236 — mean vector / Fisher statistics over whatever subset is currently filtered in,
  // so switching Structure type recomputes for just that population (which is the useful thing: the
  // mean of "all faults + all bedding together" is meaningless, the mean of one set is not).
  const stats = useMemo(() => fisherStats(filtered, { terzaghi }), [filtered, terzaghi]);
  // TASKS.csv #1108 (review #1016) — picks with no dip or dip direction (alpha only, no beta) are in the type list and
  // filters but are not drawn and not in the statistics; the header said "1203/1203" while 849 were plotted
  const plotted = useMemo(() => filtered.filter((p) => !(p.dip == null || p.azimuth == null || isNaN(p.dip) || isNaN(p.azimuth))).length, [filtered]);
  // TASKS.csv #1551 (review #1497, Lawyers) — '2,761 have no dip direction (alpha only, no beta)' counted 2,397 alpha-only picks,
  // 363 with no angle at all and 1 beta-only together: each reason on its own
  const unplotted = useMemo(() => {
    const n = { alphaOnly: 0, betaOnly: 0, noAngles: 0, noDipDir: 0, other: 0 }, fin = (v) => v != null && v !== "" && Number.isFinite(Number(v));
    for (const p of filtered) {
      if (fin(p.dip) && fin(p.azimuth)) continue;
      const a = fin(p.alpha), b = fin(p.beta);
      if (a && !b) n.alphaOnly++; else if (b && !a) n.betaOnly++; else if (!a && !b) (fin(p.dip) ? n.noDipDir++ : n.noAngles++); else n.other++;
    }
    return n;
  }, [filtered]);

  // TASKS.csv #141 follow-up — Kamb density grid over the SAME filtered subset the poles/circles/mean
  // use, and in the SAME projection, so a contour band sits exactly under the poles that produced it.
  // Only computed while the checkbox is on (the grid is ~1.4M dot products for a 600-pick layer — a
  // few ms, but there's no reason to spend them when nothing's drawn).
  const contour = useMemo(
    () => (showContours && view === "stereonet" ? kambContourGrid(filtered, { gridSize: CONTOUR_GRID, projection, terzaghi }) : null),
    [filtered, projection, showContours, view, terzaghi]
  );

  // TASKS.csv #278 — rose bins, only computed while that view is showing. #5009 — a dip cut-off is one set (cut) for the petals and the saved
  // figure's counts, mean and weighting
  const cut = useMemo(() => (view === "rose" ? roseCut(filtered, roseMinDip, terzaghi) : null), [view, filtered, roseMinDip, terzaghi]);
  const rose = useMemo(
    () => (view === "rose" ? roseDiagramBins(cut ? cut.rows : filtered, { binSizeDeg: roseBin, mode: roseMode, terzaghi }) : null),
    [filtered, cut, view, roseBin, roseMode, terzaghi]
  );
  // TASKS.csv #4782 — horizontal planes are in neither rose (a 'Dips of at least' filter has its own count, #2270)
  const roseFlat = view === "rose" && !(roseMinDip > 0) ? filtered.filter((p) => p.dip === 0 && Number.isFinite(p.azimuth)).length : 0;

  // TASKS.csv #279 — the girdle ("possible fold") interpretation already fired below but stopped
  // there, even though fisherStats' eigendecomposition had already computed the fold axis. This is the
  // same shape test that drives that message, hoisted so both the readout and the plotted β symbol use
  // one definition of "this population is a girdle" and can never disagree about whether to show it.
  // TASKS.csv #425 — Woodcock K/C (lib/stereonet.js fabricShape) instead of s1 - s2 < 0.12, which was
  // only reached after a "s1 > 0.65 = tight cluster" check and so called open folds tight clusters.
  const fabric = stats ? fabricShape(stats.s1, stats.s2, stats.s3, stats.n) : null; // #713 n: too few picks to judge
  const isGirdle = fabric?.shape === "girdle";
  // TASKS.csv #3379 — a mean the readout itself rates 'at the level of random planes' is not offered as a structural trend (it was, behind a
  // confirm only reached by clicking): disabled with the reason, as for pooled types and girdles
  const tooFew = !!stats && (stats.n < TREND_MIN_PICKS || stats.alpha95 > TREND_MAX_ALPHA95) && !isGirdle; // TASKS.csv #3845 - two readings give a cone of 180 deg: not a trend to model
  const noTrend = (!!stats?.noPreferred && !isGirdle) || tooFew;
  const pooledTypes = typeFilter === "all" && types.length > 1; // TASKS.csv #1827

  const SIZE = 420, PAD = 24, R = SIZE / 2 - PAD, CX = SIZE / 2, CY = SIZE / 2;
  // TASKS.csv #2971 — 'Zoom to the data': k scales the net so the farthest pole sits near the edge, with dip rings of its own
  const zoom = useMemo(() => (zoomData && view === "stereonet" ? netZoom(filtered.filter((p) => Number.isFinite(p.dip) && Number.isFinite(p.azimuth)).map((p) => projectPole(p.azimuth, p.dip, projection)), projection) : null), [zoomData, view, filtered, projection]);
  const K = zoom ? zoom.k : 1;
  const toSvg = (p) => ({ x: CX + p.x * R * K, y: CY - p.y * R * K }); // net y+ = north = up on screen, so flip for SVG's y-down

  const svgRef = React.useRef(null);
  const exportSvg = () => {
    const svgEl = svgRef.current;
    if (!svgEl) return;
    // TASKS.csv #1068 — the caption and keys the dialog shows beside the net, drawn under it in the file
    const furniture = stereonetFurniture({ view, projection, roseMode, roseBin, roseMinDip, plotted: cut ? cut.plotted : plotted, filtered: cut ? cut.rows.length : filtered.length, total: picks.length, source, typeFilter,
      domainName: domainId ? (domains.find((d) => d.id === domainId) || {}).name || domainId : "", stats: cut ? cut.stats : stats, shape: (cut ? cut.fabric : fabric)?.shape, showMean, roseN: rose?.n, roseFlat, 
      contour: showContours && view === "stereonet" ? contour : null, contourLevels: CONTOUR_LEVELS, contourColors: CONTOUR_COLORS,
      selection: selectionLine({ area: areaFilter, boundary: (locate?.boundaries || []).find((b) => b.id === boundaryId) || null, viewOnly: viewOnly && !!locate?.inView, qualityMax: oriLayer ? qualityMax : "", qualityLayer: oriLayer?.name }), // #5015
      types: plottedTypes(cut ? cut.rows : filtered, typeList).map((t) => ({ label: t.label, color: colorForStructure(t.label) })), date: localDate() });
    const content = exportSvgMarkup(svgEl, { furniture }).markup;
    saveFile({ suggestedName: view === "rose" ? "rose-diagram.svg" : "stereonet.svg", filters: [{ name: "SVG", extensions: ["svg"] }], content, encoding: "text" });
  };

  // TASKS.csv #5779 (Matt, 2026-12-26: "Build as drawn") — one screen: what is plotted along the top, the net, what it says beside it, the rest in Fine-tune.
  // #1448; #1551 — each reason a kept pick is not on the net, apart
  const why = [unplotted.alphaOnly && tr("{n} alpha only (no beta)", { n: unplotted.alphaOnly.toLocaleString() }), unplotted.noAngles && tr("{n} with no angles", { n: unplotted.noAngles.toLocaleString() }), unplotted.betaOnly && tr("{n} beta only (no alpha)", { n: unplotted.betaOnly.toLocaleString() }), unplotted.noDipDir && tr("{n} with a dip but no dip direction", { n: unplotted.noDipDir.toLocaleString() }), unplotted.other && tr("{n} whose angles could not be converted", { n: unplotted.other.toLocaleString() })].filter(Boolean).join(", ");
  const heading = view === "rose" ? tr("Rose diagram") : tr("Stereonet");
  const help = <DialogHelpCard page="stereonet" lines={[
    tr("Lower hemisphere. Each point is a plane's pole: clusters are a consistent trend; scatter flags unreliable picks before they go into the anisotropy or structural-surface tools."),
    tr("Unshaded = no denser than random. Higher σ = a tighter, more significant cluster."),
    tr("Rose: petal AREA is proportional to frequency (radius scales as √count), so a petal twice as long holds four times the picks."),
  ]} />;
  const w = { type: tr("Structure type"), area: tr("Area / zone"), quality: tr("Orientation quality ≤"), domain: tr("Structural domain"), inView: tr("Only readings in the view"), inside: tr("Inside a boundary"), tz: tr("Terzaghi correction"), proj: tr("Projection") }; // each name once
  const domainName = domainId ? (domains.find((d) => d.id === domainId) || {}).name || domainId : "";
  // what differs from the usual, on the closed fold: a filter is never out of sight
  const changed = [projection !== "equalArea" && w.proj, oriLayer && qualityMax !== "" && w.quality, areaFilter !== "all" && w.area, viewOnly && locate?.inView && w.inView, boundary && w.inside, domainName && `${w.domain} ${domainName}`, terzaghi && w.tz].filter(Boolean);
  const topRow = (
    <div style={{ display: "flex", gap: "8px 12px", flexWrap: "wrap", alignItems: "flex-end", flexShrink: 0 }}>
      <label style={{ ...rowLabel, width: 176 }}>{tr("Source")}<select value={source} onChange={(e) => setSource(e.target.value)} style={sel} aria-label={tr("Measurement source")}>
          <option value="downhole" disabled={!downholePicks.length}>{tr("Downhole ({n})", { n: downholePicks.length })}</option>
          <option value="surface" disabled={!surfacePicks.length}>{tr("Outcrop ({n})", { n: surfacePicks.length })}</option>
          <option value="both" disabled={!downholePicks.length || !surfacePicks.length}>{tr("Both")}</option>
        </select></label>
      <label style={{ ...rowLabel, width: 170 }}>{w.type}<select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={sel}>
          <option value="all">{tr("All types")}</option>
          {typeList.map((t) => <option key={t.key} value={t.key}>{both && t.core && t.outcrop ? tr("{type}: {core} core + {outcrop} outcrop", { type: t.label, core: t.core, outcrop: t.outcrop }) : both && t.outcrop ? tr("{type} (outcrop)", { type: t.label }) : t.label}</option>)}
          {classList.map((c) => <option key={c.key} value={c.key}>{tr("{type} (all {n})", { type: c.label, n: c.n })}</option>)}{/* TASKS.csv #3843 */}
        </select></label>
      {/* TASKS.csv #278 — plot selector. Both views read the same filtered population. */}
      <label style={{ ...rowLabel, width: 140 }}>{tr("Plot")}<select value={view} onChange={(e) => setView(e.target.value)} style={sel}>
          <option value="stereonet">{tr("Stereonet")}</option>
          <option value="rose">{tr("Rose diagram")}</option>
        </select></label>
      {view === "rose" ? (
        <>
          <label style={{ ...rowLabel, width: 170 }} title={tr("Strike is bidirectional (040 is also 220), so its rose is symmetric, the usual convention for planar fabrics. Dip direction points downhill, so its rose is not mirrored.")}>{tr("Rose measures")}<select value={roseMode} onChange={(e) => setRoseMode(e.target.value)} style={sel}>
              <option value="strike">{tr("Strike (bidirectional)")}</option>
              <option value="dipdir">{tr("Dip direction (0-360°)")}</option>
            </select></label>
          <label style={rowLabel}>{tr("Bin size")}<select value={roseBin} onChange={(e) => setRoseBin(Number(e.target.value))} style={sel}>
              {[5, 10, 15, 20, 30].map((b) => <option key={b} value={b}>{b}°</option>)}
            </select></label>
          {/* TASKS.csv #1444 — near-flat planes have no meaningful strike: on Silvertip the 14° bedding filled the strike rose */}
          <label style={{ ...rowLabel, width: 120 }} title={tr("Count only planes dipping at least this much: a near-flat plane's strike is poorly defined and can swamp a strike rose. 0 counts every plane.")}>{tr("Dips of at least (°)")}
            <NumberInput min={0} max={89} step={5} value={roseMinDip} onChange={(v) => setRoseMinDip(v)} style={sel} aria-label={tr("Minimum dip for the rose")} />
          </label>
        </>
      ) : (
        <div role="group" aria-label={tr("Plot")} style={{ display: "flex", gap: 7, flexWrap: "wrap", alignItems: "center", minHeight: 32 }}>
          {[[tr("Poles"), showPoles, setShowPoles], [tr("Great circles"), showCircles, setShowCircles], [tr("Mean"), showMean, setShowMean],
            [tr("Density"), showContours, setShowContours, tr("Kamb (1959) density contours: shades the net by how much more crowded each spot is than a random spread of the same number of poles")],
            [tr("Zoom"), zoomData, setZoomData, tr("Rescale the net so the poles fill it, with rings of equal dip: for flat-lying beds whose poles sit near the centre.")] /* TASKS.csv #2971 */,
          ].map(([name, on, set, tip]) => <button key={name} data-btn-own="" type="button" className="gs-chip" aria-pressed={on} title={tip} onClick={() => set(!on)}>{name}</button>)}
        </div>
      )}
    </div>
  );
  const fineTune = (
    <div style={{ display: "flex", gap: "0 14px", flexWrap: "wrap", alignItems: "baseline", flexShrink: 0 }}>
      <AdvancedFold data-fine-tune="stereonet" style={{ marginBottom: 0, maxWidth: "100%" }} changes={changed} summary={changed.length ? tr("Fine-tune…") : tr("Fine-tune… (projection, domain, area, Terzaghi)")}>
        <div style={{ display: "flex", gap: "8px 14px", flexWrap: "wrap", alignItems: "flex-end" }}>
          <label style={{ ...rowLabel, width: 170, opacity: view === "rose" ? 0.6 : 1 }}>{w.proj}<select value={projection} disabled={view === "rose"} onChange={(e) => setProjection(e.target.value)} style={sel}>
              <option value="equalArea">{tr("Equal-area (Schmidt)")}</option>
              <option value="equalAngle">{tr("Equal-angle (Wulff)")}</option>
            </select></label>
          {oriLayer && ( // TASKS.csv #1545 — the orientation-line quality logged as an interval table (Lawyers' OriCore 1 / 2 / 3)
            <label style={{ ...rowLabel, width: 150 }} title={tr("The layer \"{name}\" logs orientation-line quality per interval; picks in an interval above this quality are left out. Picks with no logged quality are kept.", { name: oriLayer.name })}>{w.quality}<select value={qualityMax} onChange={(e) => setQualityMax(e.target.value)} style={sel} aria-label={w.quality}>
                <option value="">{tr("Any quality")}</option>
                {qualityLevels(qIndex).map((q) => <option key={q} value={q}>{q}</option>)}
              </select></label>
          )}
          {areaList.length > 0 && ( /* TASKS.csv #3843 - the Zone / Area column of the structure file */
            <label style={{ ...rowLabel, width: 150 }}>{w.area}<select value={areaFilter} onChange={(e) => setAreaFilter(e.target.value)} style={sel} aria-label={tr("Area of the readings")}>
              <option value="all">{tr("All areas")}</option>
              {areaList.map((a) => <option key={a.key} value={a.key}>{`${a.key} (${a.n})`}</option>)}
            </select></label>
          )}
          {/* TASKS.csv #281 — spatial-domain filter. Only offered when the caller actually supplied domains and a filter (i.e. from the 3D viewer, where a
              domain has a meaning); the same domains the Modelling tab's tools use, so "Fault block A" means one thing app-wide. */}
          {domainFilter && domains.length > 0 && (
            <label style={{ ...rowLabel, width: 160 }} title={tr("Plot only the picks inside one structural domain (the Modelling tab's domains). Mixing two domains into one mean or contour gives a confident-looking but meaningless trend.")}>{w.domain}<select aria-label={tr("Model domain")} value={domainId} onChange={(e) => setDomainId(e.target.value)} style={sel}>
                <option value="">{tr("Whole property")}</option>
                {domains.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </select></label>
          )}
          {(locate?.boundaries || []).length > 0 && ( /* TASKS.csv #3843 — only what is in the window / inside a boundary */
            <label style={{ ...rowLabel, width: 150 }}>{w.inside}<select value={boundaryId} onChange={(e) => setBoundaryId(e.target.value)} style={sel} aria-label={tr("Boundary the readings are inside")}>
              <option value="">{tr("Anywhere")}</option>
              {locate.boundaries.map((b) => <option key={b.id} value={b.id}>{b.name || b.id}</option>)}
            </select></label>
          )}
          {locate && <label style={tick} title={tr("Only the readings whose collar or outcrop point is in the 3D view's window now (a ground point at the scene's level)")}>
            <input type="checkbox" checked={viewOnly} onChange={(e) => setViewOnly(e.target.checked)} />{w.inView}</label>}
          {/* TASKS.csv #280 — Terzaghi sampling-bias correction. Disabled (with an explanatory title) when no pick carries its hole's attitude, since the
              correction is undefined without it. */}
          <label style={{ ...tick, color: canTerzaghi ? "#55606e" : "#a8b0ba", cursor: canTerzaghi ? "pointer" : "default" }}
            title={canTerzaghi
              ? tr("Terzaghi (1965) correction: a hole under-samples structures near-parallel to it, so each drillhole pick is weighted by 1/sin(alpha); this can change which set dominates. Outcrop readings keep weight 1; with both shown, drillhole weights are scaled to average 1.")
              : tr("Needs each pick's hole attitude at its own depth (collar + survey data for the holes these picks came from).")}>
            <input type="checkbox" checked={terzaghiOn && canTerzaghi} disabled={!canTerzaghi} onChange={(e) => setTerzaghiOn(e.target.checked)} />{w.tz}</label>
        </div>
        {oriLayer && qualityMax !== "" && <div style={{ ...small, marginTop: 6 }}>{qualityNote(qualityRes, qualityMax, tr)}</div>}
        {(betaRefs.top + betaRefs.bottom) > 0 && <div role="note" style={{ ...warn, marginTop: 6 }}>{[betaRefs.bottom && tr("{n} of these picks were oriented from alpha / beta, beta from the {ref}-of-hole line, as chosen on import. From the other line each would plot elsewhere, by tens of degrees for some.", { n: betaRefs.bottom.toLocaleString(), ref: tr("bottom") }), betaRefs.top && tr("{n} of these picks were oriented from alpha / beta, beta from the {ref}-of-hole line, as chosen on import. From the other line each would plot elsewhere, by tens of degrees for some.", { n: betaRefs.top.toLocaleString(), ref: tr("top") })].filter(Boolean).join(" ")}</div>}{/* #2055 */}
        {terzaghi && stats && stats.terzaghi && stats.terzaghi.applied && (
          <div style={{ ...warn, marginTop: 6 }}>
            {tr("{weighted} of {n} pick(s) weighted{v}.", { weighted: stats.terzaghi.weighted, n: stats.n, v: stats.terzaghi.unweighted ? tr("; {unweighted} left at weight 1 (no hole attitude)", { unweighted: stats.terzaghi.unweighted }) : "" })}{" "}
            {tr("Effective n = {nEff}", { nEff: stats.nEff.toFixed(1) })} {tr("(k/α95 use this, not the raw count)")}
            {/* TASKS.csv #574 — mixed drillhole + outcrop set: say how the two were balanced */}
            {stats.terzaghi.normalisedMixed && <div>{tr("Drillhole weights scaled to average 1, so the drillhole picks correct each other without outweighing the {unweighted} unweighted reading(s).", { unweighted: stats.terzaghi.unweighted })}</div>}
            {stats.terzaghi.cappedCount > 0 && <div>{tr("{cappedCount} pick(s) hit the ×{maxWeight} weight cap. Anything within {blindZoneDeg}° of parallel to its hole is in the blind zone — weighting cannot recover a set no hole ever crossed.", { cappedCount: stats.terzaghi.cappedCount, maxWeight: stats.terzaghi.maxWeight, blindZoneDeg: stats.terzaghi.blindZoneDeg.toFixed(1) })}</div>}
          </div>
        )}
      </AdvancedFold>
      {/* what the filters keep and what cannot be drawn, beside the closed fold */}
      {(filtered.length < picks.length || why || roseFlat > 0 || (view === "rose" && roseMinDip > 0)) && <span data-net-count="" style={{ fontSize: "var(--font-size-sm)", color: "#55606e" }}>
        {tr("{n} of {m} picks", { n: filtered.length.toLocaleString(), m: picks.length.toLocaleString() })}
        {why && ` · ${tr("not plotted: {why}", { why })}`}
        {/* TASKS.csv #2270 — what the rose counts once 'Dips of at least' is set (the header kept '85/85' at 60°) */}
        {roseFlat > 0 && <> {tr("· {n} flat omitted", { n: roseFlat.toLocaleString() })}</>}
        {view === "rose" && rose && roseMinDip > 0 && <> {tr("· the rose counts {n} of {m} plane(s): those dipping {d}° or more", { n: rose.n.toLocaleString(), m: plotted.toLocaleString(), d: roseMinDip })}</>}
      </span>}
    </div>
  );
  // TASKS.csv #1441, #3379, #1551 — one verdict per mean: none over pooled types (the line above says so) nor under 'No preferred orientation'
  const shape = !stats || pooledTypes || (stats.noPreferred && !isGirdle) ? null
    : isGirdle ? tr("Girdle — picks spread along a great circle (possible fold); a single mean plane is not meaningful, use the fold axis (β) below.")
    : fabric.shape === "cluster" ? (!(stats?.k >= 20) ? tr("Cluster — one dominant orientation, loosely defined (k {k}).", { k: Number.isFinite(stats?.k) ? stats.k.toFixed(1) : "?" }) : tr("Tight cluster — a single dominant orientation."))
    : fabric.shape === "few" ? tr("Too few picks to judge the shape (under 4) — the mean plane is only as good as these picks.")
    : fabric.shape === "weak" ? tr("Weak / no preferred orientation — treat this mean with caution.")
    : stats?.k < 5 ? tr("Weak clustering (k {k}): a broad set, spread about 45° or more around the mean.", { k: stats.k.toFixed(1) }) /* #1551 */
    : tr("Moderate clustering.");
  const chip = (name, value, tip) => <span className="ge-stat" title={tip}>{name} <b><bdi dir="ltr">{value}</bdi></b></span>;
  // the net before the figures: a type with no colour yet takes the next one as it is first drawn, so the key must not ask before the poles
  const net = (view === "rose" ? (
              <RoseDiagram svgRef={svgRef} rose={rose} size={SIZE} pad={PAD} />
            ) : (
            <svg ref={svgRef} width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ background: "#fbfbfc", border: "1px solid #d9dce1", borderRadius: 8 }}>
              {/* TASKS.csv #141 follow-up — Kamb density contours, drawn FIRST so poles, great circles,
                  grid lines and the mean overlay all stay legible on top. Rendered as a filled grid of
                  small cells (one per kambContourGrid node) colour-banded at CONTOUR_LEVELS rather than
                  traced isolines: same information a geologist reads off a contoured net (where the
                  fabric concentrates, and how strongly), with none of the marching-squares edge cases
                  that make isoline tracing fragile at the primitive. Clipped to the net boundary so the
                  straddle cells kambContourGrid keeps along the edge don't paint outside the circle.
                  Cells below the first level (2σ — "no more crowded than random") are left unpainted,
                  which is the standard convention: contouring starts where the density becomes
                  meaningful, and the blank background IS the information for the rest of the net. */}
              {contour && (
                <>
                  <defs><clipPath id="stereonet-net-clip"><circle cx={CX} cy={CY} r={R} /></clipPath></defs>
                  <g clipPath="url(#stereonet-net-clip)" shapeRendering="crispEdges" opacity={0.78}>
                    {contour.values.map((v, idx) => {
                      if (v == null || v < CONTOUR_LEVELS[0]) return null;
                      const cellNet = 2 / contour.gridSize;
                      const i = idx % contour.gridSize, j = Math.floor(idx / contour.gridSize);
                      const c = toSvg({ x: -1 + (i + 0.5) * cellNet, y: -1 + (j + 0.5) * cellNet });
                      const px = cellNet * R * K; // K: #2971
                      return <rect key={`kc_${idx}`} x={c.x - px / 2} y={c.y - px / 2} width={px + 0.4} height={px + 0.4} fill={contourColor(v)} />;
                    })}
                  </g>
                </>
              )}
              {/* primitive circle (net boundary) */}
              <circle cx={CX} cy={CY} r={R} fill="none" stroke="#8a5555" strokeWidth={1.5} />
              {/* N/S/E/W cross-hairs + labels */}
              <line x1={CX} y1={CY - R} x2={CX} y2={CY + R} stroke="#d9dce1" strokeWidth={1} />
              <line x1={CX - R} y1={CY} x2={CX + R} y2={CY} stroke="#d9dce1" strokeWidth={1} />
              {/* 10/20 deg equal-area grid rings for eyeballing plunge, decorative only (not a full net) */}
              {!zoom && [30, 60].map((plungeRing) => {
                const rr = (projection === "equalAngle" ? Math.tan((Math.PI / 4) - (plungeRing * Math.PI / 180) / 2) : Math.SQRT2 * Math.sin((Math.PI / 4) - (plungeRing * Math.PI / 180) / 2)) * R;
                return <circle key={plungeRing} cx={CX} cy={CY} r={rr} fill="none" stroke="#e7e9ec" strokeWidth={1} />;
              })}
              {zoom && zoom.rings.map((g) => ( /* TASKS.csv #2971 — rings of equal dip in the zoomed net, labelled */
                <g key={`zr_${g.dip}`}>
                  <circle cx={CX} cy={CY} r={g.r * R * K} fill="none" stroke="#d3d7dd" strokeWidth={1} strokeDasharray="3 3" />
                  <text x={CX + g.r * R * K * Math.SQRT1_2 + 2} y={CY - g.r * R * K * Math.SQRT1_2 - 2} fontSize={10} fill="#8a939e">{`${g.dip}°`}</text>
                </g>
              ))}

              <text x={CX} y={CY - R - 6} textAnchor="middle" fontSize={11} fill="#55606e">N</text>
              <text x={CX} y={CY + R + 14} textAnchor="middle" fontSize={11} fill="#55606e">S</text>
              <text x={CX + R + 10} y={CY + 4} textAnchor="middle" fontSize={11} fill="#55606e">E</text>
              <text x={CX - R - 10} y={CY + 4} textAnchor="middle" fontSize={11} fill="#55606e">{tr("W")}</text>

              <defs><clipPath id="stereonet-zoom-clip"><circle cx={CX} cy={CY} r={R} /></clipPath></defs>
              <g clipPath={zoom ? "url(#stereonet-zoom-clip)" : undefined}>{/* TASKS.csv #2971 — the zoomed data kept inside the net */}
              {showCircles && filtered.map((p, i) => {
                if (p.dip == null || p.azimuth == null || isNaN(p.dip) || isNaN(p.azimuth)) return null;
                const pts = greatCirclePoints(p.azimuth, p.dip, projection, 48).map(toSvg);
                const d = pts.map((pt, j) => `${j === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`).join(" ");
                const color = colorOf(p);
                return <path key={`gc_${i}`} d={d} fill="none" stroke={color} strokeWidth={1} opacity={0.6} />;
              })}

              {showPoles && filtered.map((p, i) => {
                if (p.dip == null || p.azimuth == null || isNaN(p.dip) || isNaN(p.azimuth)) return null;
                const pt = toSvg(projectPole(p.azimuth, p.dip, projection));
                const color = colorOf(p), open = both && p.outcrop; // #1440 — filled = core, open = outcrop
                return <circle key={`pole_${i}`} cx={pt.x} cy={pt.y} r={3.2} fill={open ? "#ffffff" : color} stroke={open ? color : "#1a2028"} strokeWidth={open ? 1.4 : 0.5} opacity={0.9}>
                  <title>{tr("{v} — dip {dip}° / dipdir {azimuth}°{v2}", { v: p.value || tr("(unlabeled)"), dip: deg1(p.dip), azimuth: azPrinted(p.azimuth), v2: p.hole_id ? ` (${p.hole_id} @ ${p.depth}m)` : p.outcrop && Number.isFinite(p.x) && Number.isFinite(p.y) ? ` (${p.station ? `${p.station}, ` : ""}${Math.round(p.x)} E, ${Math.round(p.y)} N)` /* #2971 */ : "" })}</title>
                </circle>;
              })}

              {/* TASKS.csv #236 — mean orientation overlay. Drawn LAST so it sits on top of the pole
                  population it summarizes. The mean plane's own great circle is drawn alongside the
                  mean pole because a geologist reads the plane, not the pole, when deciding whether a
                  trend is right — showing only the pole would make them do that conversion by eye. */}
              {showMean && stats && (() => {
                const mp = toSvg(projectPole(stats.meanDipDir, stats.meanDip, projection));
                const gc = greatCirclePoints(stats.meanDipDir, stats.meanDip, projection, 64).map(toSvg);
                const gcd = gc.map((pt, j) => `${j === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`).join(" ");
                return (
                  <g>
                    <path d={gcd} fill="none" stroke="#c0392b" strokeWidth={2} strokeDasharray="5 3" opacity={0.95}>
                      <title>{tr("Mean plane — dip {meanDip}° / dipdir {meanDipDir}°", { meanDip: stats.meanDip.toFixed(1), meanDipDir: azPrinted(stats.meanDipDir) })}</title>
                    </path>
                    <circle cx={mp.x} cy={mp.y} r={5.5} fill="#c0392b" stroke="#ffffff" strokeWidth={1.5}>
                      <title>{tr("Mean pole — trend {meanTrend}° / plunge {meanPlunge}°", { meanTrend: azPrinted(stats.meanTrend), meanPlunge: stats.meanPlunge.toFixed(1) })}</title>
                    </circle>
                  </g>
                );
              })()}

              {/* TASKS.csv #279 — fold (β) axis overlay, drawn only when the population is actually a
                  girdle. Two things are plotted, because a geologist reads them together: the best-fit
                  GIRDLE great circle (the π-circle the poles spread along) and the β axis itself (its
                  pole — the fold axis). Deliberately a different colour and a square marker so it can
                  never be confused with the round red mean pole: on a girdle population the "mean"
                  plane is close to meaningless, and the β axis is the number that actually matters. */}
              {showMean && stats && isGirdle && (() => {
                const gc = greatCirclePoints(stats.girdleDipDir, stats.girdleDip, projection, 64).map(toSvg);
                const gcd = gc.map((pt, j) => `${j === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`).join(" ");
                const bp = toSvg(projectLowerHemisphere(stats.betaTrend, stats.betaPlunge, projection));
                return (
                  <g>
                    <path d={gcd} fill="none" stroke="#7d3c98" strokeWidth={1.8} opacity={0.9}>
                      <title>{tr("Best-fit girdle (π-circle) — dip {girdleDip}° / dipdir {girdleDipDir}°", { girdleDip: stats.girdleDip.toFixed(1), girdleDipDir: azPrinted(stats.girdleDipDir) })}</title>
                    </path>
                    <rect x={bp.x - 5} y={bp.y - 5} width={10} height={10} fill="#7d3c98" stroke="#ffffff" strokeWidth={1.5} transform={`rotate(45 ${bp.x} ${bp.y})`}>
                      <title>{tr("Fold (β) axis — trend {betaTrend}° / plunge {betaPlunge}°", { betaTrend: azPrinted(stats.betaTrend), betaPlunge: stats.betaPlunge.toFixed(1) })}</title>
                    </rect>
                  </g>
                );
              })()}
              {/* TASKS.csv #5251 — the fold trend on offer: its axial plane (dashed) and its axis (a ring), as the Strat. stack pane has them set; green, apart from the red mean and the purple girdle */}
              {view !== "rose" && foldOffer && (() => {
                const ft = foldTrend(foldOffer.axis, { axialDip: foldOffer.axialDip, side: foldOffer.side });
                const d = greatCirclePoints(ft.dipAzimuth, ft.dip, projection, 64).map(toSvg).map((pt, j) => `${j === 0 ? "M" : "L"} ${pt.x.toFixed(2)} ${pt.y.toFixed(2)}`).join(" ");
                const ap = toSvg(projectLowerHemisphere(foldOffer.axis.trend, foldOffer.axis.plunge, projection));
                return (
                  <g data-fold-trend>
                    <path d={d} fill="none" stroke="#117a65" strokeWidth={1.8} strokeDasharray="6 3" />
                    <circle cx={ap.x} cy={ap.y} r={7} fill="none" stroke="#117a65" strokeWidth={2} />
                  </g>
                );
              })()}
              </g>
              {/* TASKS.csv #1721 — the pole plot's empty state (the rose had one): what is missing, and why the picks there are not drawn */}
              {plotted === 0 && (
                <g fontSize={11} fill="#65717e" textAnchor="middle">
                  <text x={CX} y={CY - 6}>{picks.length ? tr("No picks with a valid dip / dip direction") : noData ? tr("No structure picks or outcrop measurements yet") : source === "surface" ? tr("No outcrop measurements yet") : tr("No downhole structure picks yet")}</text>
                  {noData && <text x={CX} y={CY + 12}>{tr("Downhole: StrixViewer › Add layer › Structure planes.")}</text>}
                  {noData && <text x={CX} y={CY + 28}>{tr("Outcrop: Geological Mapping › Outcrop structures.")}</text>}
                  {unplotted.alphaOnly > 0 && <text x={CX} y={CY + 12}>{tr("{n} alpha only (no beta): a plane needs both angles to be oriented", { n: unplotted.alphaOnly.toLocaleString() })}</text>}
                </g>
              )}
            </svg>
            ));
  const reading = (
    <div style={{ flex: "0 0 316px", minHeight: 0, overflow: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
      {pooledTypes && stats && <div style={warn}>{tr("{n} types pooled: pick one for a mean that describes one set.", { n: types.length })}</div>}{/* TASKS.csv #1207 — bedding, veins and faults are not one population */}
      {domainId && source !== "downhole" && <div style={warn}>{tr("domain filter: downhole only")}</div>}
      {/* TASKS.csv #236 — mean vector / Fisher statistics readout. This was the Stereonet's own original justification (#141/#178): letting a geologist check
          numerically, not just by eye, whether a trend is representative before feeding it to the anisotropy/structural tools. See stereonet.js's fisherStats
          for why this uses the orientation-tensor (eigenvector) method rather than naive vector averaging. */}
      {stats ? (
        <>
          <div style={card} title={`${tr("Mean orientation (n={n})", { n: stats.n })}: ${tr("(dip/dipdir)")}, ${tr("pole")} ${tr("(plunge/trend)")}`}>
            <div style={small}>{tr("Mean plane")}</div>
            <div style={big}><bdi dir="ltr">{stats.meanDip.toFixed(1)}° / {azPrinted(stats.meanDipDir)}°</bdi></div>
            <div style={{ fontSize: "var(--font-size-sm)", color: "#55606e" }}>{tr("pole")} <bdi dir="ltr">{stats.meanPlunge.toFixed(1)}° → {azPrinted(stats.meanTrend)}°</bdi></div>
          </div>
          {/* TASKS.csv #279 — the fold axis whenever the picks are a girdle, as a trend/plunge line (the number a geologist takes into the field or into a
              section orientation) plus the best-fit girdle plane it is the pole to. */}
          {isGirdle && (
            <div style={card} title={tr("The line the folding rotates about: the pole to the best-fit girdle. For a cylindrical fold this, not the mean plane, is the orientation to use.")}>
              <div style={small}>{tr("Fold axis (β)")}</div>
              <div style={big}><bdi dir="ltr">{stats.betaPlunge.toFixed(1)}° → {azPrinted(stats.betaTrend)}°</bdi></div>
              <div style={{ fontSize: "var(--font-size-sm)", color: "#55606e" }} title={tr("The great circle the poles spread along (the π-circle), given as a plane.")}>{tr("girdle")} <bdi dir="ltr">{stats.girdleDip.toFixed(1)}° / {azPrinted(stats.girdleDipDir)}°</bdi></div>
            </div>
          )}
          {stats.noPreferred && ( /* TASKS.csv #1066 — no k / α95 cone for a population random planes would match */
            <div style={warn} title={tr("Random planes give k ≈ 2 with this method, and their α95 shrinks as picks are added, so a small cone here does not mean a well-known trend. Flagged when k is below 3 or Bingham's test cannot reject a uniform spread (5 %).")}>{tr("No preferred orientation (k = {k}, at the level of random planes) — no confidence cone given.", { k: stats.k.toFixed(1) })}</div>
          )}
          <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "#1a2028" }}>
            {!stats.noPreferred && chip("k", stats.k === Infinity ? "∞" : stats.k.toFixed(1), tr("Fisher concentration parameter — higher means a tighter cluster. Rule of thumb: >100 very tight, 20-100 well defined, <10 poorly defined."))}
            {!stats.noPreferred && chip("α95", `${stats.alpha95.toFixed(1)}°`, tr("95% confidence cone half-angle about the mean direction. Smaller is better — this is the real 'how well do I know this trend' number."))}
            {chip("S", `${stats.s1.toFixed(2)} / ${stats.s2.toFixed(2)} / ${stats.s3.toFixed(2)}`, `${tr("Normalized eigenvalues of the orientation tensor. S1 near 1: one tight cluster. S1≈S2 >> S3: a girdle (picks along a great circle, as on a fold). All near 0.33: no preferred orientation.")} ${tr("Woodcock shape K = {K} (< 1 girdle, > 1 cluster), strength C = {C}", { K: fabric.K.toFixed(2), C: fabric.C.toFixed(1) })}`)}
          </div>
          {shape && <div style={{ fontSize: "var(--font-size-sm)", color: "#55606e", lineHeight: 1.4 }}>{shape}</div>}
        </>
      ) : noData ? null /* #2389 */ : (
        <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e", lineHeight: 1.4 }}>{tr("Mean orientation needs at least 2 picks with a valid dip and dip direction.")}</div>
      )}
      {/* TASKS.csv #141 follow-up — contour legend. Levels are in standard deviations (σ) above the density a UNIFORM/random spread of the same n poles would
          give — the Kamb convention every standard stereonet package uses, so the numbers here read the same as in Stereonet / OSXStereonet / Orient: 2σ is
          the conventional "worth drawing" threshold; a well-defined fabric typically peaks somewhere between ~4σ (broad) and 10σ+ (tight). */}
      {showContours && view === "stereonet" && (contour ? (
        <>
          <div style={card} title={`${tr("Kamb density (σ above uniform)")} ${tr("· counting circle {countingAngleDeg}° (n={n})", { countingAngleDeg: contour.countingAngleDeg.toFixed(1), n: contour.n })}`}>
            <div style={small}>{tr("Peak density")}</div>
            <div style={big}><bdi dir="ltr">{contour.maxSigma.toFixed(1)}σ</bdi></div>
            <div dir="ltr" style={{ display: "flex", gap: 3, marginTop: 4 }}>
              {CONTOUR_LEVELS.map((lv, k) => (
                <div key={lv} style={{ flex: 1, textAlign: "center" }} title={k === CONTOUR_LEVELS.length - 1 ? `≥ ${lv}σ` : `${lv} – ${CONTOUR_LEVELS[k + 1]}σ`}>
                  <div style={{ height: 7, background: CONTOUR_COLORS[k], opacity: 0.78 }} />
                  <div style={{ ...small, marginTop: 1 }}>{k === CONTOUR_LEVELS.length - 1 ? `${lv}+` : lv}</div>
                </div>
              ))}
            </div>
          </div>
          {/* TASKS.csv #276 — small-n reliability caveat. Kamb's σ is a ratio against the density expected from a UNIFORM spread of the SAME n, so it happily
              reports a strong-looking peak from a handful of picks. The contours are still drawn — a geologist may well be looking at all the data that exists —
              but the number of picks behind them has to be visible next to the peak σ, not something the reader has to go and count. */}
          {contour.n < 20 && <div style={warn}><b>{tr("Low sample count (n={n}).", { n: contour.n })}</b>{" "}{tr("Kamb σ is measured against a random spread of the same n, so {v} even a strong-looking peak can come from two or three similar readings. Treat the contours as indicative only.", { v: contour.n < 10 ? tr("at this few picks") : tr("below about 15–20 picks") })}</div>}
        </>
      ) : (
        <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e" }}>{tr("Density contours need at least 3 picks with a valid dip and dip direction.")}</div>
      ))}
      {zoom && <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e", lineHeight: 1.35 }}>{tr("Zoomed: the edge of the net is a dip of {d}°", { d: zoom.edgeDip })}</div>}
      {view === "rose" && (rose
        ? <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)", color: "#1a2028" }}>{chip(tr("Longest petal"), `${rose.maxCount.toFixed(rose.maxCount % 1 ? 1 : 0)}${terzaghi ? tr(" (weighted)") : ""}`)}{chip("n", rose.n)}</div>
        : <div style={{ fontSize: "var(--font-size-sm)", color: "#65717e" }}>{tr("A rose diagram needs at least one pick with a valid dip and dip direction.")}</div>)}
      {view !== "rose" && (keyList.length > 1 || both || (showMean && stats)) && ( /* #1444 — a rose is one colour; #4261 (#4256 (8)) — the key names the types plotted, not every type the picks hold */
        <div style={{ display: "flex", flexWrap: "wrap", gap: "4px 12px", fontSize: "var(--font-size-sm)", color: "#1a2028" }}>
          {keyList.length > 1 || both ? keyList.map((t) => <KeyDot key={t.key} color={colorForStructure(t.label)}><bdi>{t.label}</bdi></KeyDot>) : null}
          {showMean && stats && <KeyDot color="#c0392b">{tr("Mean pole")}</KeyDot>}
          {both && <span style={{ color: "#55606e" }}>{tr("Filled poles: core; open poles: outcrop")}</span>}
        </div>
      )}
    </div>
  );
  const screen = (
    <div style={{ flex: 1, minHeight: 0, display: "flex", flexDirection: "column", gap: 10 }}>
      {topRow}
      <div style={{ flex: "1 1 0", minHeight: 300 /* a short window scrolls instead of flattening the net */, display: "flex", gap: 14 }}>
        <div className="gs-figure-fill" dir="ltr" style={{ flex: "1 1 0", minWidth: 0, minHeight: 0 }}>{net}</div>
        {reading}
      </div>
      {fineTune}
    </div>
  );
  const nothing = view === "rose" ? !rose : plotted === 0; // #1721 — nothing drawn, nothing to export
  const addTrend = onUseAsTrend && stats && (
    <button type="button"
      onClick={() => { if (noTrend) return; onUseAsTrend({ azimuth: stats.meanDipDir, dip: stats.meanDip, terzaghi: trendWeighted(stats), name: stereonetTrendName({ terzaghi: trendWeighted(stats), dip: stats.meanDip, azimuth: stats.meanDipDir, label: trendLabel({ typeLabel: classList.find((c) => c.key === typeFilter)?.label ?? labelOf.get(typeFilter) ?? (types.length === 1 ? labelOf.get(types[0]) : null), area: areaFilter === "all" ? null : areaFilter, n: stats.n, k: stats.k, outcropOnly: filtered.every((p) => p.outcrop) }) }) }); }} // #1066; terzaghi: #1446 — the trend's name says which mean
      disabled={isGirdle || pooledTypes || noTrend} // pooledTypes: TASKS.csv #1827 — a mean over several structure types is no one orientation; noTrend: #3379
      className="gs-btn"
      title={pooledTypes ? tr("Disabled: this mean pools {n} structure types (faults, veins, bedding…), which is not one orientation. Pick one structure type first.", { n: types.length }) : tooFew ? tr("Disabled: {n} reading(s) with a 95 % cone of {a}° are too few or too scattered to call a trend (at least {min} readings and a cone of {max}° or less). Add readings, or pick the type or area with more.", { n: stats.n, a: stats.alpha95.toFixed(0), min: TREND_MIN_PICKS, max: TREND_MAX_ALPHA95 }) /* #3845 */ : noTrend ? (picks.every((p) => p.outcrop) ? tr("Disabled: these picks show no preferred orientation (k = {k}, at the level of random planes), so their mean plane is not a trend to model. Pick one structure type or one area first.", { k: stats.k.toFixed(1) }) : tr("Disabled: these picks show no preferred orientation (k = {k}, at the level of random planes), so their mean plane is not a trend to model. Filter to fewer holes or one domain first.", { k: stats.k.toFixed(1) })) /* #3379; the outcrop wording: #3845 */ : isGirdle ? tr("Disabled: this population is a girdle (a fold), so its mean plane is not a real orientation. Filter to one fold limb first.") : tr("Add this mean plane as a new structural trend (Modelling tab > Trends): the plane only — pitch 90° (down dip) and ratios 3 : 2 : 1, to edit there")}
    >{tr("Add as trend")}</button>
  );
  const steps = [{ key: "plot", label: heading, render: () => screen, hint: nothing ? tr("Nothing is plotted, so there is nothing to export.") : "", footer: addTrend,
    primary: { label: <><Download size={12} />{" "}{tr("Export SVG")}</>, onClick: exportSvg, disabled: nothing } }];
  return <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint cancelLabel={tr("Close")} help={help} width="min(1120px, 95vw)" panelStyle={{ height: "min(90vh, 900px)" }} />;
}
const KeyDot = ({ color, children }) => <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><span style={{ width: 9, height: 9, borderRadius: 5, background: color, flexShrink: 0 }} />{children}</span>;

// TASKS.csv #278 — rose diagram renderer. Deliberately the same 420px square, same compass labelling
// and same export path as the stereonet, so switching between the two views doesn't feel like moving to
// a different tool. Each petal is drawn as a true annular wedge (an arc, not a triangle) because a rose
// petal's whole point is that its AREA encodes frequency — a triangular approximation would understate
// wide bins and overstate narrow ones, quietly breaking the equal-area property roseDiagramBins' √count
// radius scaling exists to provide. Reference rings sit at 25/50/75/100% of the longest petal's RADIUS,
// which in count terms is 6.25/25/56.25/100% — labelled with the counts themselves so nobody has to do
// that conversion in their head.
function RoseDiagram({ svgRef, rose, size, pad }) {
  const R = size / 2 - pad, CX = size / 2, CY = size / 2;
  // Compass bearing -> SVG point. Bearing 0 is north (up, -y in SVG); bearings run clockwise.
  const pt = (bearingDeg, r) => {
    const a = (bearingDeg * Math.PI) / 180;
    return { x: CX + r * Math.sin(a), y: CY - r * Math.cos(a) };
  };
  const wedge = (fromDeg, toDeg, r) => {
    if (r <= 0) return null;
    const p0 = pt(fromDeg, r), p1 = pt(toDeg, r);
    const large = Math.abs(toDeg - fromDeg) > 180 ? 1 : 0;
    // sweep-flag 1: SVG's positive-angle direction with y flipped is clockwise on screen, which is the
    // direction increasing compass bearing runs.
    return `M ${CX} ${CY} L ${p0.x.toFixed(2)} ${p0.y.toFixed(2)} A ${r.toFixed(2)} ${r.toFixed(2)} 0 ${large} 1 ${p1.x.toFixed(2)} ${p1.y.toFixed(2)} Z`;
  };
  return (
    <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ background: "#fbfbfc", border: "1px solid #d9dce1", borderRadius: 8 }}>
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <circle key={f} cx={CX} cy={CY} r={R * f} fill="none" stroke={f === 1 ? "#8a5555" : "#e7e9ec"} strokeWidth={f === 1 ? 1.5 : 1} />
      ))}
      {[0, 45, 90, 135].map((a) => {
        const p0 = pt(a, R), p1 = pt(a + 180, R);
        return <line key={a} x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#e7e9ec" strokeWidth={1} />;
      })}
      {rose && rose.bins.map((b, i) => {
        const d = wedge(b.from, b.to, b.radius * R);
        if (!d) return null;
        return (
          <path key={`rp_${i}`} d={d} fill="#2f6fe0" fillOpacity={0.55} stroke="#1f4e9e" strokeWidth={0.7}>
            <title>{`${String(Math.round(b.from)).padStart(3, "0")}–${String(Math.round(b.to)).padStart(3, "0")}°: ${b.count % 1 ? b.count.toFixed(1) : b.count}${rose.bidirectional ? tr(" (bidirectional)") : ""}`}</title>
          </path>
        );
      })}
      {/* Ring labels in COUNTS, not radius fractions — the radius is √-scaled, so a ring at half the
          radius is a quarter of the peak count and reading it as "half" would be wrong. */}
      {rose && [0.5, 1].map((f) => (
        <text key={`rl_${f}`} x={pt(15, R * f).x + 3} y={pt(15, R * f).y - 2} fontSize={10} fill="#65717e">{/* #1444 — clear of the N */}
          {(rose.maxCount * f * f).toFixed(rose.maxCount * f * f % 1 ? 1 : 0)}
        </text>
      ))}
      <text x={CX} y={CY - R - 6} textAnchor="middle" fontSize={11} fill="#55606e">N</text>
      <text x={CX} y={CY + R + 14} textAnchor="middle" fontSize={11} fill="#55606e">S</text>
      <text x={CX + R + 10} y={CY + 4} textAnchor="middle" fontSize={11} fill="#55606e">E</text>
      <text x={CX - R - 10} y={CY + 4} textAnchor="middle" fontSize={11} fill="#55606e">{tr("W")}</text>
      {!rose && <text x={CX} y={CY} textAnchor="middle" fontSize={11} fill="#65717e">{tr("No picks with a valid dip / dip direction")}</text>}
    </svg>
  );
}

// TASKS.csv #141 follow-up — density contour bands. CONTOUR_LEVELS are the lower edges of each band in
// Kamb σ units (standard deviations above the density a uniform/random spread of the same number of
// poles would give — see kambContourGrid in stereonet.js for the derivation). A 2σ interval starting
// at 2σ is the conventional Kamb contour spacing (it's what Allmendinger's Stereonet defaults to);
// anything at/above the top level saturates into the last band. Colours are the app's own viridis
// ramp (PALETTES.viridis, layers.js) — perceptually uniform and colourblind-safe, the same convention
// the geophysics grids already use, and it happens to have exactly one anchor per band. Grid resolution
// is a fixed 48×48 over the net (cells ≈ 8px at the modal's 420px net — fine enough to read as a
// smooth contour, coarse enough that even a 600-pick layer recomputes in a few ms).
const CONTOUR_LEVELS = [2, 4, 6, 8, 10, 12];
const CONTOUR_COLORS = PALETTES.viridis.colors;
const CONTOUR_GRID = 48;
const contourColor = (sigma) => {
  let k = 0;
  while (k < CONTOUR_LEVELS.length - 1 && sigma >= CONTOUR_LEVELS[k + 1]) k++;
  return CONTOUR_COLORS[k];
};

// TASKS.csv #4073 — the figure and what is read off it keep their own colours (theme.js's header: this file is excluded from the token migration).
const rowLabel = { fontSize: "var(--font-size-xs)", color: "#55606e", display: "flex", flexDirection: "column", gap: 2 };
const tick = { display: "flex", alignItems: "center", gap: 6, minHeight: 32, fontSize: "var(--font-size-sm)", color: "#55606e" };
const sel = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 6, padding: "5px 6px", minHeight: 32, boxSizing: "border-box", width: "100%", color: "#1a2028", fontSize: "var(--font-size-base)" };
const card = { background: "#ffffff", border: "1px solid #d9dce1", borderRadius: 8, padding: "8px 12px", color: "#1a2028" };
const small = { fontSize: "var(--font-size-xs)", color: "#55606e" };
const big = { fontSize: "var(--font-size-lg)", fontWeight: 700 };
const warn = { background: "#fdf6ec", border: "1px solid #e6d3b3", borderRadius: 8, padding: "7px 11px", fontSize: "var(--font-size-sm)", color: "#6b4e20", lineHeight: 1.4 };
