// TASKS.csv #759 / #1807 / #3413 and the section work since — what a section window is sent: the holes, intervals, points and planes in its
// corridor, the legend, the block-model slices, the surface traces, the planned holes and their pierce points, the point surveys, and the
// modelled-unit backdrop (modelBackdropFor). TASKS.csv #3996 — moved out of ViewerModule.jsx as they were (its cap, and the startup bundle:
// loaded with the first section, with modelSection / sectionScatter / sectionLegend / piercePoints). c: the viewer's state, refs and helpers.
import { LAYER_META, colorForVoxelValue, isGreyed, bandOf } from "../../lib/layers.js";
import { alphaOnlyFan, sectionPriorFor, apparentDipOn } from "../../lib/sectionStructures.js"; // TASKS.csv #1130
import { assayLegendGroups, assayShownUnit, voxelLegendGroups, numericLayerLegendGroups, assayHue } from "../../lib/legendGroups.js";
import { sheetAssayFor } from "../../lib/sectionSheetAssay.js"; // TASKS.csv #5705
import { sectionBarSets, withAssayBarLook } from "../../lib/sectionBars.js"; // TASKS.csv #4002
import { barLanes } from "../../lib/customBars.js"; // TASKS.csv #4008 — the numeric custom layers drawn as bars (#4196: and their 0 / 1 columns)
import { pushAll } from "../../lib/arrayStats.js"; // TASKS.csv #5888 — a wide section holds more rows than one call takes
import { corridorRuns, mdInRuns, clipAssayToRuns } from "../../lib/sectionCorridor.js"; // TASKS.csv #499
import { corridorScatter } from "../../lib/sectionScatter.js"; // TASKS.csv #1807
import { plannedWidthOf } from "../../lib/plannedHoleWidth.js"; // TASKS.csv #4165
import { sectionCustomLegendItems } from "../../lib/customColour.js"; // TASKS.csv #2669
import { sectionNumericLegendItems } from "../../lib/sectionLegend.js"; // TASKS.csv #3413
import { numberLogsFor } from "../../lib/sectionNumberData.js"; // TASKS.csv #5356
import { isMarkedQcRow } from "../../lib/qaqcCore.js"; // #5356
import { piercePoints as surfacePierces } from "../../lib/piercePoints.js"; // TASKS.csv #1009
import { voxelCellShown, terrainGroundAt, groundPastEnds } from "../../lib/viewer/geomath.js"; // groundPastEnds: TASKS.csv #4612
import { sectionGrid, sameLine, unpackUnits, sectionPixels, blockSpacing, sectionZRange, slabUnitAt } from "../../lib/modelSection.js"; // TASKS.csv #759
import { clipSegment } from "../../lib/sectionPath.js"; // TASKS.csv #3678
import { unitAt } from "../../lib/modelCheck.js"; // TASKS.csv #356
import { plannedTrace } from "../../lib/plannedTrace.js"; // TASKS.csv #524
import { distToSegment } from "../../lib/sectionCorridor.js";
import { selectSectionTraces } from "../../lib/sectionHoles.js"; // TASKS.csv #5210
import { findOnTrace } from "../../lib/viewer/modelHelpers.js";
import { ABOVE_TOPS, notModelledText, notModelledShort } from "../../lib/aboveTops.js";
import { notice, asFailure } from "../../lib/notices.js";
import { noCollarsNotice } from "../../lib/noCollars.js";
import { t as tr } from "../../lib/i18n.js";
import { compareNow } from "./compareState.js"; // TASKS.csv #5302
import { unitBlockOf, sideVisibility, lastModels } from "../../lib/interpretations.js";
import { labelAt, NONE } from "../../lib/interpretationCompare.js";
import { newCustomLayerId } from "../../lib/customLayerId.js"; // TASKS.csv #5777

const plannedHoleTrace = (hole) => plannedTrace(hole); // as ViewerModule's (TASKS.csv #188 / #524)

export function makeSectionPayload(c) {
  const { assayRowShown = () => true, lastLithBlock, lithUnitColor, terrain, tracesRef, assayDisplayElements, assayElements, assayStyle, assays, layers, plannedHoles, customLayers, customVisible, effectiveColor, effectiveLabel, geophysPtsColorMode, geophysPtsMax, geophysPtsMin, geophysPtsStops, geophysSurveys, implicitMeshesRef, implicitSurfaces, isRowVisible, layerPrimitivesFor, layerStyles, layerVisible, numericClip, numericLayerColor, numericSymbology, originRef, pierceSurfaces, placedSurfaceSamples, project, structurePicksWithHoleAttitude, visibleHoles, voxelModels, highlighted = null } = c; // highlighted: TASKS.csv #4319, a Set of hole ids
  // TASKS.csv #759 — the last model's units on this section as a picture (drawn behind the holes in the section
  // window): exact when the run evaluated this saved section on this same line, else read from the model's block at its
  // cell size, and said so. Nodes above the ground are left out. Coordinates: world E / N / elevation.
  // TASKS.csv #5302 — one interpretation's units on the line from its compact block (lib/interpretations.js unitBlockOf), for Compare
  const blockBackdropFor = (u, name, colourOf, a, b, showTerrain, corridor) => {
    const groundAt = terrain && showTerrain ? (x, y) => terrainGroundAt(terrain, x, y) : null;
    const tracePts = tracesRef.current.flatMap((t) => t.wx.map((x, i) => ({ x, y: t.wy[i], z: t.wz[i] })));
    const [zl, zh] = sectionZRange(tracePts, a, b, corridor, u.origin.z, u.origin.z + u.dims[2] * u.cell[2]);
    const grid = sectionGrid(a, b, zl, zh, { maxPts: 40000, minSpacing: Math.max(1, Math.min(u.cell[0], u.cell[2]) / 2), groundAt });
    if (!grid) return null;
    const units = grid.nodes.map((n) => { const v = labelAt(u, n.x, n.y, n.z); return v === NONE ? null : v; });
    if (!units.some((v) => v != null)) return null;
    const cv = document.createElement("canvas");
    cv.width = grid.nx; cv.height = grid.ny;
    cv.getContext("2d").putImageData(new ImageData(sectionPixels(grid, units, colourOf), grid.nx, grid.ny), 0, 0);
    const seen = [...new Set(units.filter((v) => v != null))];
    return { name: `Model: ${name}`, source: `read from the model's block (cells about ${Math.round(u.cell[0])} x ${Math.round(u.cell[2])} m)`, len: grid.len, z0: grid.z0, z1: grid.z1, dataUrl: cv.toDataURL("image/png"), legend: seen.map((v) => [`Model: ${v}`, colourOf(v)]) };
  };
  const modelBackdropFor = (a, b, secId, showTerrain, corridor) => {
    const lb = lastLithBlock;
    if (!lb?.block) return null;
    const none = notModelledText(lb); // #5498: under a cover, 'below the base of'
    const colorOf = (u) => (u === none || (u === lb.aboveLabel && !lb.belowBase) || /^above the top of /.test(u) ? "#d4d4d4" : lithUnitColor(lb, u));
    const ev = secId && lb.sections?.[secId];
    let grid, units, source, cellM;
    if (ev && sameLine({ ax: a.x, ay: a.y, bx: b.x, by: b.y }, ev)) {
      const g = ev.grid;
      grid = { len: g.len, z0: g.z0, z1: g.z1, nx: g.nx, ny: g.ny, dl: g.dl, nodes: Array.from(g.ij, (k) => ({ i: k % g.nx, j: Math.floor(k / g.nx) })) };
      units = unpackUnits(ev.units);
      source = `evaluated exactly every ${Math.round(g.dl)} m`;
    } else {
      const o = lb.origin, [, , , , bz0, bz1] = lb.block.extent, sp = blockSpacing(lb.block);
      const relief = c.sectionTerrain ?? terrain; // #3678: a bent line's ground
      const groundAt = relief && showTerrain ? (x, y) => terrainGroundAt(relief, x, y) : null; // TASKS.csv #927
      const tracePts = tracesRef.current.flatMap((t) => t.wx.map((x, i) => ({ x, y: t.wy[i], z: t.wz[i] })));
      const [zl, zh] = sectionZRange(tracePts, a, b, corridor, bz0 + o.z, bz1 + o.z);
      const cake = lb.slabs ? slabUnitAt(lb.slabs, lb.block) : null; // #5525: a layer-cake fills between its own tops
      grid = sectionGrid(a, b, zl, zh, { ...(cake ? { maxPts: 300000, minSpacing: 0.5 } : { maxPts: 40000, minSpacing: Math.max(1, Math.min(sp.horizontal, sp.vertical) / 2) }), groundAt, at: c.sectionAt /* #3678 */ });
      if (!grid) return null;
      units = grid.nodes.map((n) => { const u = cake ? cake(n.x - o.x, n.y - o.y, n.z - o.z) : unitAt(lb.block, n.x - o.x, n.y - o.y, n.z - o.z); return u === undefined ? null : u === null ? none : u; });
      if (!cake) cellM = Math.round(sp.horizontal);
      source = cake ? "filled between the model's unit tops" : `read from the model's block (cells about ${Math.round(sp.horizontal)} x ${Math.round(sp.vertical)} m; a model run evaluates the most recent sections exactly)`;
    }
    if (!units.some((u) => u != null)) return null;
    const cv = document.createElement("canvas");
    cv.width = grid.nx; cv.height = grid.ny;
    cv.getContext("2d").putImageData(new ImageData(sectionPixels(grid, units, colorOf), grid.nx, grid.ny), 0, 0);
    const seen = [...new Set(units.filter((u) => u != null))];
    return { name: `Model: ${lb.title} (${lb.when})`, source, cellM, len: grid.len, z0: grid.z0, z1: grid.z1, dataUrl: cv.toDataURL("image/png"), legend: seen.map((u) => [`Model: ${u}`, colorOf(u)]) };
  };
  const buildSectionPayload = (a, b, corridor, scope = {}, secId = null) => {
    const azimuth = (Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI + 360) % 360;
    // TASKS.csv #4726 / #5210 — which holes the section takes is lib/sectionHoles.js selectSectionTraces, the same function the Buffer read-out counts with.
    // TASKS.csv #499 — each hole carries the depth runs that are actually inside the corridor and its offset from the line; everything drawn on the hole is clipped to those runs below (sectionCorridor.js).
    const holes = (c.selectTraces /* #3678: a bent line */ || selectSectionTraces)(tracesRef.current, a, b, corridor, { visibleHoles, holeAsked: scope.holeAsked /* #3680 */ }).inRange.map(({ t, trace, cr }) => ({ hole_id: t.hole_id, trace, runs: cr.runs, minOffset: cr.minOffset, maxOffset: cr.maxOffset, ...(t.noDirection ? { noDirection: true } : {}) /* #5805: no true width from a guessed direction */, ...(t.assumed?.length ? { assumed: t.assumed.map((sp) => ({ from: sp.from, to: sp.to })) } : {}) /* #4174 — the stretches with no survey station (unsurveyedSpans) */, ...(highlighted?.has(String(t.hole_id)) ? { highlighted: true } : {}) /* #4319 */ }));
    const holeIds = new Set(holes.map((h) => h.hole_id));

    // User request: "make the geophysics voxel display on the cross section too" (reference: a Rogue
    // Geoscience section PDF showing a classified geophysics grid draped as a colored background behind
    // the drillhole traces). Slices every visible block/voxel model along the same section line/corridor
    // used for holes above, reusing the model's OWN color legend (colorForVoxelValue — the same stops/
    // palette/colorMode already driving its 3D-view appearance, imported from layers.js) so a color here
    // means exactly the same thing it does in the 3D view. Method: for each cell whose CENTER falls
    // within the corridor of the section line (same distToSegment test used for holes — an approximation,
    // not exact cell-polygon/plane intersection, but consistent with how every other section element
    // here already works via center-point/interpolation rather than true 3D geometry), project the cell
    // onto the section line to get its position (l = distance along the line) and width there. A cell is
    // an axis-aligned box in world x/y, and the section line can run at any azimuth relative to that grid
    // — the correct projected width of an axis-aligned box with half-extents (dx/2, dy/2) onto a unit
    // direction (ux, uy) is |ux|*dx/2 + |uy|*dy/2 (a standard separating-axis-theorem projection, not a
    // guess), so that's used for each rectangle's along-line half-width rather than just dx or dy alone.
    const secDx = b.x - a.x, secDy = b.y - a.y;
    const secLen = Math.hypot(secDx, secDy) || 1;
    const secUx = secDx / secLen, secUy = secDy / secLen;
    // TASKS.csv #3678 — what is cut: the line, or a bent line's legs, each at its own distance along it and kept to its own length
    const cutLegs = c.sectionLegs || [{ a, b, ux: secUx, uy: secUy, len: secLen, start: 0 }];
    const kept01 = c.sectionLegs ? (l, len) => Math.max(0, Math.min(len, l)) : (l) => l;
    const voxelSlices = [];
    (voxelModels || []).forEach((model) => {
      if (!model.cells?.length) return;
      // scope.voxelModelIds (an explicit array, possibly empty) OVERRIDES live 3D-view visibility for
      // this section specifically; scope.voxelModelIds == null falls back to the pre-existing
      // model.visible check, unchanged.
      if (scope.voxelModelIds != null) { if (!scope.voxelModelIds.includes(model.id)) return; }
      else if (model.visible === false) return;
      const rects = [], band = bandOf(model); // band: #5877
      let ground = false; // #5863 — unmeasured ground is keyed where this section crosses it
      model.cells.forEach((c) => {
        if (!voxelCellShown(model, c)) return; // TASKS.csv #321, #1161
        for (const g of cutLegs) {
          if (distToSegment(c.x, c.y, g.a.x, g.a.y, g.b.x, g.b.y) > corridor) continue;
          const l = (c.x - g.a.x) * g.ux + (c.y - g.a.y) * g.uy;
          const halfWidthL = Math.abs(g.ux * (c.dx || 0)) / 2 + Math.abs(g.uy * (c.dy || 0)) / 2;
          if (l + halfWidthL < 0 || l - halfWidthL > g.len) continue; // entirely off the drawn extent
          if (c.unmeasured) ground = true;
          rects.push({ l0: g.start + kept01(l - halfWidthL, g.len), l1: g.start + kept01(l + halfWidthL, g.len), z0: c.z - (c.dz || 0) / 2, z1: c.z + (c.dz || 0) / 2, color: colorForVoxelValue(model, c.value, c), ...(isGreyed(model, c) ? { grey: true, ...(band ? { band: band(c.value) } : {}) /* #5877: drawn striped */ } : {}) });
        }
      });
      if (rects.length) voxelSlices.push({ id: model.id, name: model.name, rects, legend: voxelLegendGroups([{ ...model, visible: true }], { ground })[0] || null }); // #1373 key
    });

    const { intervals, points, below = [] } = layerPrimitivesFor(holeIds, scope); // #525 — shared with the level plan
    let assayWhole = [];

    const planes = [];
    if (scope.layerKeys != null ? scope.layerKeys.includes("structure") : layerVisible.structure) {
      // TASKS.csv #1130 — alpha-only picks (no beta): a fan of possible apparent dips and the most likely one, from the
      // mean pole of the oriented picks of the same type on this section (#5007: no longer all types); hole attitude at the pick from
      // structurePicksWithHoleAttitude (the stereonet's Terzaghi source)
      const rows = structurePicksWithHoleAttitude || [];
      const priorFor = sectionPriorFor(rows, (s) => holeIds.has(s.hole_id) && isRowVisible("structure", s)); // #5007 — the readings this section draws, its type only
      rows.filter((s) => holeIds.has(s.hole_id) && isRowVisible("structure", s)).forEach((s) => {
        const color = effectiveColor("structure", s.value);
        const label = effectiveLabel("structure", s.value);
        let apparentDip = null, fan = null, inSection = false;
        if (s.dip != null && !isNaN(s.dip) && s.azimuth != null && !isNaN(s.azimuth)) {
          apparentDip = apparentDipOn(s.dip, s.azimuth, azimuth); // #4790 — null for a vertical plane along the section (no trace)
          inSection = apparentDip == null;
        } else if (Number.isFinite(s.alpha) && Number.isFinite(s.holeAz) && Number.isFinite(s.holeDip)) {
          fan = alphaOnlyFan(s.alpha, s.holeAz, s.holeDip, azimuth, priorFor(s.value)); // #1130
          if (fan && fan.likely == null) { fan = null; inSection = true; } // #4790 — every possible plane lies along the section
        }
        planes.push({ hole_id: s.hole_id, depth: s.depth, color, label: `Structure: ${label}`, apparentDip, ...(inSection ? { inSection } : {}), ...(fan ? { fan: fan.fan, likely: fan.likely, likelyFrom: fan.likelyFrom, alpha: s.alpha } : {}) });
      });
    }

    // TASKS.csv #499 — keep only what lies in the corridor: intervals / assay bars clipped to the in-corridor runs,
    // points and structures kept when their depth is in one. (Before, a hole touching the corridor anywhere had
    // its whole log drawn as if on the section.)
    {
      const runsOf = new Map(holes.map((h) => [h.hole_id, h.runs]));
      const clip = (holeId, from, to) => (runsOf.get(holeId) || []).map(([r0, r1]) => [Math.max(from, r0), Math.min(to, r1)]).filter(([f, t]) => t - f > 1e-6);
      const kept = intervals.flatMap((iv) => clip(iv.hole_id, iv.from, iv.to).map(([f, t]) => ({ ...iv, from: f, to: t })));
      intervals.length = 0; pushAll(intervals, kept);
      // TASKS.csv #5691 — the whole log of each hole the buffer cuts an assay of, for the intercepts (the bars below are clipped)
      const logged = [...points, ...below].filter((pt) => pt.assay);
      const cutHoles = new Set(logged.filter((pt) => !(runsOf.get(pt.hole_id) || []).some(([r0, r1]) => pt.assay.from >= r0 - 1e-6 && pt.assay.to <= r1 + 1e-6)).map((pt) => pt.hole_id));
      assayWhole = logged.filter((pt) => cutHoles.has(pt.hole_id));
      const keptPts = points.flatMap((pt) => {
        if (pt.assay) return clipAssayToRuns(pt, runsOf.get(pt.hole_id));
        return mdInRuns(pt.md, runsOf.get(pt.hole_id)) ? [pt] : [];
      });
      points.length = 0; pushAll(points, keptPts);
      const keptBelow = below.flatMap((pt) => clipAssayToRuns(pt, runsOf.get(pt.hole_id)));
      below.length = 0; pushAll(below, keptBelow);
      const keptPlanes = planes.filter((pl) => mdInRuns(pl.depth, runsOf.get(pl.hole_id)));
      planes.length = 0; pushAll(planes, keptPlanes);
    }
    // TASKS.csv #4002 — the 3D view's bars along the trace (#3943), clipped to the runs in the buffer as above: its chosen minerals as lanes, and
    // its assay bars as the look of the grade bars; none when the 3D view draws none (or this section leaves the layer out)
    const barSets = (() => {
      const runsOf = new Map(holes.map((h) => [h.hole_id, h.runs]));
      const clip = (holeId, from, to) => (runsOf.get(holeId) || []).map(([r0, r1]) => [Math.max(from, r0), Math.min(to, r1)]).filter(([f, t]) => t - f > 1e-6);
      const mnOn = scope.layerKeys != null ? scope.layerKeys.includes("mnlgy") : layerVisible.mnlgy || !!scope.also?.includes("mnlgy");
      return sectionBarSets({ holeIds, clip, mineralTitle: LAYER_META.mnlgy.label,
        // no `shown`: the 3D view draws the chosen minerals whatever the code chips say (useTraceBars is not given mnlgyShown), so a layer whose every code is off (the
        // tubes hidden, only the wide-form fields drawn as bars) still shows its bars here (TASKS.csv #4008: the section read "0 intervals" and drew none)
        mnlgy: { rows: layers.mnlgy, chosen: layerStyles?.mnlgy?.bars, on: mnOn, codeColour: (v) => effectiveColor("mnlgy", v) },
        custom: { layers: barLanes(customLayers, customVisible, layerStyles), styles: layerStyles }, // #4008 — shown in 3D, as the 3D view's lanes after the minerals
        assay: { on: !!layerStyles?.assay?.bars && points.some((p) => p.assay), rows: assays, syms: assayDisplayElements, units: Object.fromEntries((assayElements || []).map((e) => [e.symbol, e.unit])), hue: (s) => assayHue(s, assayElements), classed: (s) => !!assayStyle?.[s]?.breaks?.length /* #5719 */, shown: (s) => assayShownUnit(assays, s, assayElements?.find((e) => e.symbol === s)?.unit, project?.displayUnits) /* #5679 */ } });
    })();
    if (barSets.assayLanes) { assayWhole = assayWhole.filter((pt) => barSets.assayLanes[pt.assay.sym]); const looked = withAssayBarLook(points, barSets.assayLanes); points.length = 0; pushAll(points, looked); }

    // User request (TASKS.csv #112): "Will need an elevation profile on the cross section from SRTM."
    // Samples the loaded terrain surface at regular steps along the section line (same
    // sampleTerrainElevation bilinear sampler the raster-drape/terrain-following code above already
    // uses) and hands the pop-out a simple {d, z} polyline — d = distance along the section line in
    // world units from point a, z = terrain elevation there — so it can draw a topographic profile
    // above the drillhole traces. null (not an empty array) when there's no terrain loaded, so
    // SectionWindow.jsx can tell "no terrain" apart from "terrain but this line is entirely off its
    // coverage" (the latter still returns an array, just possibly a short/partial one).
    let elevationProfile = null, elevationProfileWide = null; // elevationProfileWide: TASKS.csv #4612
    const showTerrain = scope.showTerrain != null ? scope.showTerrain : true;
    if (terrain && showTerrain) {
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      // TASKS.csv #573 — sampled at the DEM's own cell size (was a fixed 100 points: every 50 m on a 5 km section,
      // cutting ridges / gullies a 30 m SRTM or 1 m LiDAR grid has, and the planned-collar snap interpolated across
      // them), at least 100 and at most 2000 points per section — bilinear lookups, once per section build.
      const [txmin, tymin, txmax, tymax] = terrain.bbox;
      const cell = Math.min((txmax - txmin) / Math.max(1, terrain.gridW - 1), (tymax - tymin) / Math.max(1, terrain.gridH - 1));
      const STEPS = Math.max(100, Math.min(2000, Math.ceil(dist / Math.max(cell, 1e-6))));
      const pts = [];
      for (let i = 0; i <= STEPS; i++) {
        const t = i / STEPS;
        const x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
        // #573 — off the terrain the sampler returns the nearest edge value: leave a gap, not a flat fake ground
        if (x < txmin || x > txmax || y < tymin || y > tymax) continue;
        const el = terrainGroundAt(terrain, x, y); // TASKS.csv #927 — a gap over the fill too
        if (Number.isFinite(el)) pts.push({ d: dist * t, z: el });
      }
      elevationProfile = pts;
      // TASKS.csv #4612 — the ground past both ends, coarser (at most 800 points, never finer than the DEM): drawn only when a Cross-section sheet asks
      // the snapshot for a wider strip than the line, so its ends read as section. Never in the depth range (the section keeps its own).
      elevationProfileWide = groundPastEnds(terrain, a, b);
    }

    // User request: "we need the legend to update matching the cross section" — a Layout legend bound
    // to a cross-section snapshot needs to know exactly which discrete categories are actually drawn
    // in THAT section (not the project's full lithology vocabulary, and not a live theme, since a
    // snapshot has neither once it's flattened to an image). Built from the SAME {color,label} pairs
    // already computed above for intervals/planes, so it's guaranteed to match the picture pixel-for-
    // pixel — deliberately excludes geotech/mag.susc./assay values (their color encodes a continuous
    // number, and assay point labels embed the sample's own grade, so deduping those would produce
    // either a meaningless single swatch or one row per sample rather than a bounded category list).
    const legendPrefixes = ["litho", "alt", "vein", "breccia", "weath", "formation", "structzone", "litho_gc", "alt_gc"].map((k) => `${LAYER_META[k].label}: `);
    const legendSeen = new Set();
    const legendItems = [];
    intervals.forEach((r) => {
      if (!legendPrefixes.some((p) => r.label.startsWith(p))) return;
      const dedupeKey = `${r.label}|${r.color}`;
      if (legendSeen.has(dedupeKey)) return;
      legendSeen.add(dedupeKey);
      legendItems.push([r.label, r.color]);
    });
    planes.forEach((r) => {
      const dedupeKey = `${r.label}|${r.color}`;
      if (legendSeen.has(dedupeKey)) return;
      legendSeen.add(dedupeKey);
      legendItems.push([r.label, r.color]);
    });
    legendItems.sort((a, b) => a[0].localeCompare(b[0]));
    // TASKS.csv #2669 — the custom layers drawn on the section (a strat-unit ribbon, a gamma log): their classes, or their ramp
    legendItems.push(...sectionCustomLegendItems(customLayers, new Set([...intervals, ...points].map((r) => String(r.layer || "")).filter((k) => k.startsWith("custom:")).map((k) => k.slice(7))), layerStyles));
    { const nk = ["sg", "geotech", "recovery", "magsusc"].filter((k) => intervals.some((r) => r.layer === k) || points.some((r) => r.layer === k)); if (nk.length) legendItems.push(...sectionNumericLegendItems(numericLayerLegendGroups({ keys: nk, layers, layerVisible: Object.fromEntries(nk.map((k) => [k, true])), isRowVisible, colorOf: numericLayerColor, symbology: numericSymbology, clips: numericClip, fieldColours: true /* #3553 off; #3704 — the key names the methods the ribbons are coloured by */ }))); } // TASKS.csv #3377 / #3413 — the numeric ribbons' keys (SG, RQD %, recovery, mag susc), as the 3D legend's

    // TASKS.csv #357 — model surfaces and imported solids ON the section. Every visible implicit/solid mesh
    // is cut by the vertical section plane (per-triangle sign test, once per section): the geologist can
    // now see the surface they are correcting on the section they draw contacts on, the Leapfrog/Micromine
    // edit loop. Segments come back in section coordinates (l along the line, z elevation), clipped to the
    // drawn extent. Scene -> world: E = x + ox, N = oy - z, Z = y + oz.
    // TASKS.csv #5302 — shown(id, mesh): which meshes are cut (the visible ones; with Compare, one side's)
    const cutTraces = (shown) => {
      const surfaceTraces = [];
      const o = originRef.current;
      const nameOf = Object.fromEntries((implicitSurfaces || []).map((sf) => [sf.id, sf.name]));
      Object.entries(implicitMeshesRef.current || {}).forEach(([id, mesh]) => {
        if (!mesh || !shown(id, mesh) || !mesh.geometry?.attributes?.position) return;
        const pos = mesh.geometry.attributes.position.array;
        const index = mesh.geometry.index ? mesh.geometry.index.array : null;
        const triCount = index ? index.length / 3 : pos.length / 9;
        const segs = [];
        for (const g of cutLegs) {
        const P = (vi) => { const E = pos[vi * 3] + o.x - g.a.x, N = o.y - pos[vi * 3 + 2] - g.a.y, Z = pos[vi * 3 + 1] + o.z; return { l: E * g.ux + N * g.uy, d: N * g.ux - E * g.uy, z: Z }; };
        for (let t = 0; t < triCount; t++) {
          const i0 = index ? index[t * 3] : t * 3, i1 = index ? index[t * 3 + 1] : t * 3 + 1, i2 = index ? index[t * 3 + 2] : t * 3 + 2;
          const v = [P(i0), P(i1), P(i2)];
          const cut = [];
          for (let e = 0; e < 3; e++) {
            const p = v[e], q = v[(e + 1) % 3];
            if ((p.d <= 0 && q.d > 0) || (p.d > 0 && q.d <= 0)) {
              const f = p.d / (p.d - q.d);
              cut.push([p.l + (q.l - p.l) * f, p.z + (q.z - p.z) * f]);
            }
          }
          if (cut.length !== 2 || (cut[0][0] < 0 && cut[1][0] < 0) || (cut[0][0] > g.len && cut[1][0] > g.len)) continue;
          const seg = c.sectionLegs ? clipSegment(cut, 0, g.len) : [cut[0][0], cut[0][1], cut[1][0], cut[1][1]];
          if (seg) segs.push([seg[0] + g.start, seg[1], seg[2] + g.start, seg[3]]);
        }
        }
        if (segs.length) surfaceTraces.push({ id, name: nameOf[id] || String(mesh.userData?.tip || id).split("\n")[0], color: `#${(mesh.material?.color?.getHex?.() ?? 0xc8a24a).toString(16).padStart(6, "0")}`, segs });
      });
      return surfaceTraces;
    };
    const surfaceTraces = cutTraces((id, mesh) => mesh.visible);
    // TASKS.csv #395 — planned holes within the corridor, drawn dashed on the section (targeting is done on
    // sections: the next hole goes under the last intercept).
    const plannedOnSection = [];
    (plannedHoles || []).forEach((h) => {
      const tr = plannedHoleTrace(h);
      if (!tr?.length || !corridorRuns(tr, a, b, corridor).runs.length) return; // #4726 — crossing between trace points counts
      // TASKS.csv #1010 — with the depths along the planned trace (ticks and the end depth on the section) and where it
      // crosses the visible modelled surfaces (#1009), labelled with their depths
      plannedOnSection.push({ name: h.name || h.id, width: plannedWidthOf(project) /* #4165 */, track: c.tracks?.[h.id] ? { state: c.tracks[h.id].state, tol: c.tracks[h.id].tol, target: c.tracks[h.id].target, proj: (c.tracks[h.id].proj || []).map((p) => ({ x: p.x, y: p.y, z: p.z })) } /* #5232 */ : null, trace: tr.map((p) => ({ x: p.x, y: p.y, z: p.z, md: p.md })), pierces: surfacePierces(tr, pierceSurfaces).map((q) => ({ x: q.x, y: q.y, z: q.z, md: q.md, name: q.surfaceName })) });
    });

    const modelBackdrop = modelBackdropFor(a, b, secId, showTerrain, corridor); // #759
    if (modelBackdrop) modelBackdrop.legend.forEach((it) => legendItems.push(it));
    const assayLegend = /* #5719: bars take the class colours, so the classes are keyed beside their scale */ assayLegendGroups({ assays, assayElements, assayVisible: true, assayDisplayElements: barSets.assayLanes ? assayDisplayElements.filter((s) => assayStyle?.[s]?.breaks?.length) : assayDisplayElements, assayStyle, displayUnits: project?.displayUnits }); // #3236 // #1475 — the section window keys the grades it draws
    const scatter = corridorScatter({ geophysPts: layerVisible.geophys_pts ? layers.geophys_pts : null, geophysStyle: { stops: geophysPtsStops, colorMode: geophysPtsColorMode, min: geophysPtsMin, max: geophysPtsMax, surveys: geophysSurveys /* #1587 */ }, samples: layerVisible.surface_samples ? placedSurfaceSamples : null }, a, b, corridor); // #1807
    // TASKS.csv #5302 — with Compare open, the section twice (SectionWindow draws A above B): each side's modelled units from its solved block,
    // its own surfaces and block models; what the two share is on both
    const cmp = compareNow();
    const compare = cmp.on && cmp.I ? [cmp.a, cmp.b].map((id) => {
      const rec = cmp.I.list.find((r) => r.id === id), u = unitBlockOf(rec);
      const vis = sideVisibility(cmp.I, id, { surfaces: implicitSurfaces || [], voxels: voxelModels || [] });
      const colours = lastModels.get(id) || (id === cmp.I.active && lastLithBlock) || { units: [] };
      return { name: rec?.name || "", draw: { modelBackdrop: u && blockBackdropFor(u, rec.name, (v) => lithUnitColor(colours, v), a, b, showTerrain, corridor),
        surfaceTraces: cutTraces((sid, mesh) => (vis.has(sid) ? vis.get(sid) : mesh.visible)), voxelSlices: voxelSlices.filter((v) => vis.get(v.id) !== false) } };
    }) : null;
    // TASKS.csv #5705 — a Cross-section sheet colours by grade even where the section shows no assays (none switched on in the 3D view)
    const sheetAssay = points.some((p) => p.assay) || below.length ? { assayLegend: assayLegendGroups({ assays, assayElements, assayVisible: true, assayDisplayElements, assayStyle, asStored: true }) } : sheetAssayFor({ assays: assays.filter((r) => holeIds.has(r.hole_id) && !isMarkedQcRow(r) && assayRowShown(r)), assayElements, chosen: assayDisplayElements[0], assayStyle, rangeFor: c.assayRangeFor, holes });
    // TASKS.csv #5356 — the numeric logs that can stand as numbers beside the holes, and the chosen ones' values
    const numbers = numberLogsFor({ keys: scope.numberKeys || [], holeIds, layers, customLayers, assays, assayElements, isRowVisible, assayShown: (r) => !isMarkedQcRow(r) && assayRowShown(r) });
    return { compare, azimuth, sheetAssay /* #5705 */, holes, intervals, points, numberChoices: numbers.choices, numberLogs: numbers.logs, assayBelow: barSets.assayLanes ? below.filter((pt) => barSets.assayLanes[pt.assay.sym]) : below /* #5020 */, assayWhole /* #5691 */, planes, elevationProfile, elevationProfileWide, legendItems, assayLegend, voxelSlices, surfaceTraces, plannedHoles: plannedOnSection, modelBackdrop, scatter, scatterCounts: scatter.counts, mineralBars: barSets.mineralBars, barKeyRows: barSets.keyRows /* #4002 */ };
  };
  return buildSectionPayload;
}

// TASKS.csv #756 / #2906 — the last model's unit at each logged litho interval, as a custom layer (the Result block's Modelled layer). TASKS.csv #5301 —
// moved here from ViewerModule.jsx as it was, for the startup size; c: the viewer's state, refs and helpers.
export async function addModelledLayerWith(c) {
  const { lastLithBlock, unitLayers, tracesRef, sceneToApi, lithUnitColor, setNotices, collars, layers, assays, setCustomLayers } = c;
  const lb = lastLithBlock; if (!lb) return;
  const none = notModelledShort(lb); // #5498
  // TASKS.csv #756 — the units GemPy evaluated exactly at each interval's midpoint, when the run asked for them
  const exactRows = lb.intervals ? lb.intervals.map((q) => ({ hole_id: q.hole_id, from: q.from, to: q.to, value: q.modelled ?? none, logged: q.logged })) : null;
  // TASKS.csv #2906 — the samples only when the run gave no exact intervals, from one pass over the rows (was every trace x every row: 27 s)
  const samples = [], traceOf = exactRows ? null : new Map(tracesRef.current.map((t) => [t.hole_id, t]));
  if (traceOf) for (const r of unitLayers.litho || []) { // #2378
    const t = traceOf.get(r.hole_id);
    if (!t || !Number.isFinite(r.from) || !Number.isFinite(r.to) || r.to <= r.from) continue;
    const p = findOnTrace(t.pts, (r.from + r.to) / 2);
    if (!p) continue;
    const api = sceneToApi(p);
    samples.push({ hole_id: t.hole_id, from: r.from, to: r.to, x: api.x, y: api.y, z: api.z, logged: r.value });
  }
  const rows = (exactRows || (await import("../../lib/modelCheck.js")).modelledIntervals(lb.block, samples)).map( // #4264 — on use
    (r) => {
    const unit = lb.units.find((u) => u.name === r.value), out = r.value === ABOVE_TOPS || r.value === none;
    return { ...r, value: out ? none : unit?.label || r.value, modelled: true, modelColor: out ? "#d9dce1" : lithUnitColor(lb, r.value) };
  });
  if (!rows.length) { setNotices((p) => [...p, collars.length ? asFailure(notice("No logged litho intervals fall inside the last model's box.")) : noCollarsNotice(tr("the modelled unit layer"), layers, assays)]); return; } // #1841
  const id = newCustomLayerId();
  setCustomLayers((p) => [...p, { id, name: `Modelled: ${lb.title} (${lb.when})`, rows }]); // its 3D group is made by the view's sync (#5718)
  setNotices((p) => [...p, notice("Added \"Modelled: {title}\" — the model's unit at {rows} logged litho intervals (their midpoints). Open a hole's strip log to see it beside the logged litho.", { title: lb.title, rows: rows.length.toLocaleString() })]);
}
