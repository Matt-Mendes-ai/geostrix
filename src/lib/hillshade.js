// TASKS.csv #237 (QGIS-specialist audit finding: "no raster derivatives (contours, hillshade)" from an
// imported DEM/terrain). Hillshade only, this pass — standard Horn (1981) method, the same central-
// difference slope/aspect algorithm GDAL's gdaldem/QGIS's own hillshade tool use, so the output should
// look/behave the way a geologist already expects from those tools. Contours (marching squares + line
// simplification) are a separate, larger piece of work, deliberately not attempted here.
//
// Works directly on the project's one terrain surface ({bbox, gridW, gridH, elevations} — store.jsx's
// shape, elevations row-major with row 0 = north, same convention this app's own bilinearSample/
// reproject.js already use) and produces a grayscale raster in the exact {name, bbox, dataUrl} shape
// every other raster source already produces, so it drops into the existing raster pipeline (drape-on-
// terrain, opacity) unchanged.
import { decodeNoDataMask, isNoData } from "./demFill.js";
import { bytesToB64 } from "./base64.js"; // TASKS.csv #1626
import { mapUnitMetres } from "./metreUnits.js"; // TASKS.csv #5367

// TASKS.csv #797 — a node is shown only when it and its 8 neighbours are real terrain: filled no-data (reprojection
// edges, failed tiles, #421) would otherwise draw false slopes / shading along those borders.
function edgeMask(noDataMask, gridW, gridH) {
  if (!noDataMask) return null;
  const m = decodeNoDataMask(noDataMask);
  const hide = new Uint8Array(gridW * gridH);
  for (let r = 0; r < gridH; r++) for (let c = 0; c < gridW; c++) {
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = Math.max(0, Math.min(gridH - 1, r + dr)), cc = Math.max(0, Math.min(gridW - 1, c + dc));
      if (isNoData(m, rr * gridW + cc)) { hide[r * gridW + c] = 1; dr = 2; break; }
    }
  }
  return hide;
}

function clamp01(v) { return v < 0 ? 0 : v > 1 ? 1 : v; }

// Returns a Float32Array of shading values in [0,1] (0 = fully shadowed, 1 = facing the sun directly),
// same size as the input grid. Edge cells (no full 3x3 neighborhood): one-sided differences (#4738; they reused the edge cell, which bent a
// plane), rather than leaving a NaN border.
// TASKS.csv #2990 (WA iron review) — the Maps plan drew a terrain's hillshade over its whole box: a terrain built from collars, 98 %
// filled cells (the no-data mask, demFill.js), showed as a grey slab 21.7 x 17.4 km. The plan's picture: grey levels, and the cells the
// mask marks as filled left transparent. -> Uint8ClampedArray RGBA, row 0 = north
export function hillshadeRGBA(t, maskBytes = null) {
  const [xmin, ymin, xmax, ymax] = t.bbox;
  const v = hillshadeValues(t.elevations, t.gridW, t.gridH, ((xmax - xmin) / Math.max(1, t.gridW - 1)) * mapUnitMetres(), ((ymax - ymin) / Math.max(1, t.gridH - 1)) * mapUnitMetres(), { noData: maskBytes }); // #3834
  const out = new Uint8ClampedArray(v.length * 4);
  for (let i = 0; i < v.length; i++) {
    const g = Math.round(v[i] * 255);
    out[i * 4] = g; out[i * 4 + 1] = g; out[i * 4 + 2] = g;
    out[i * 4 + 3] = maskBytes && (maskBytes[i >> 3] & (1 << (i & 7))) ? 0 : 255;
  }
  return out;
}

// TASKS.csv #3834 (Scottie Gold review) — a terrain with gaps (73 % empty) drew a heavy black stair-step line along the edge of the ground: the cells beside
// a no-data cell were shaded against its fill value, a cliff. noData (the mask's bytes, demFill.js): a neighbour that is no data is taken as the point
// reflection of the opposite neighbour through the centre cell (2 x centre - opposite: a one-sided difference, exact on a plane), or as the centre
// cell itself when that one is empty too, so an edge cell is shaded from its valid neighbours only. The 3 x 3 patch a b c / d e f / g h i, in out[0..8].
// TASKS.csv #4738 — a neighbour off the grid is missing too, and reflected the same way: clamped to the edge cell, a 45° plane's edge read 26.6°
// and a false curvature of +-10 (one-sided now, exact on a plane; a grid one node wide is flat across).
const onEdge = (gridW, gridH, row, col) => row === 0 || col === 0 || row === gridH - 1 || col === gridW - 1;
function patchAt(elevations, gridW, gridH, row, col, noData, zFactor, out) {
  const e = elevations[row * gridW + col] * zFactor;
  let k = 0, any = false;
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++, k++) {
    const r = row + dr, c = col + dc, j = r * gridW + c;
    if (r < 0 || c < 0 || r >= gridH || c >= gridW || (noData && isNoData(noData, j))) { out[k] = NaN; any = true; } else out[k] = elevations[j] * zFactor;
  }
  out[4] = e;
  if (any) {
    const o = [8, 7, 6, 5, 4, 3, 2, 1, 0]; const was = Array.from(out);
    for (let q = 0; q < 9; q++) if (q !== 4 && Number.isNaN(was[q]) && !Number.isNaN(was[o[q]])) out[q] = 2 * e - was[o[q]];
    // #4738 — one with no opposite (a corner of the grid, a grid one row deep): extended along its column, else its row, from the filled
    // cells (exact on a plane); the centre itself only when neither line has two values
    const at = (dr, dc) => out[(dr + 1) * 3 + dc + 1];
    for (let pass = 0; pass < 2; pass++) for (let q = 0; q < 9; q++) {
      if (!Number.isNaN(out[q])) continue;
      const dr = ((q / 3) | 0) - 1, dc = (q % 3) - 1;
      const v = dr && !Number.isNaN(at(0, dc)) ? (Number.isNaN(at(-dr, dc)) ? at(0, dc) : 2 * at(0, dc) - at(-dr, dc)) : NaN;
      const hz = dc && !Number.isNaN(at(dr, 0)) ? (Number.isNaN(at(dr, -dc)) ? at(dr, 0) : 2 * at(dr, 0) - at(dr, -dc)) : NaN;
      out[q] = !Number.isNaN(v) && !(dr && Number.isNaN(at(-dr, dc)) && !Number.isNaN(hz)) ? v : hz;
    }
    for (let q = 0; q < 9; q++) if (Number.isNaN(out[q])) out[q] = e;
  }
  return any;
}
export function hillshadeValues(elevations, gridW, gridH, cellSizeX, cellSizeY, { azimuthDeg = 315, altitudeDeg = 45, zFactor = 1, noData = null } = {}) {
  const az = (azimuthDeg * Math.PI) / 180;
  const alt = (altitudeDeg * Math.PI) / 180;
  const zenith = Math.PI / 2 - alt;
  const out = new Float32Array(gridW * gridH);
  const at = (row, col) => {
    const r = Math.max(0, Math.min(gridH - 1, row));
    const c = Math.max(0, Math.min(gridW - 1, col));
    return elevations[r * gridW + c] * zFactor;
  };
  const P = new Float64Array(9);
  for (let row = 0; row < gridH; row++) {
    for (let col = 0; col < gridW; col++) {
      // row increases southward (row 0 = north), so a +1 row step is a move SOUTH — dz/dy below is
      // therefore (south - north) / (2*cellSizeY), the standard sign convention for this row order.
      let a, b, c, d, f, g, h, i;
      if ((noData || onEdge(gridW, gridH, row, col)) && patchAt(elevations, gridW, gridH, row, col, noData, zFactor, P)) [a, b, c, d, , f, g, h, i] = P; // #3834, #4738
      else { a = at(row - 1, col - 1); b = at(row - 1, col); c = at(row - 1, col + 1); d = at(row, col - 1); f = at(row, col + 1); g = at(row + 1, col - 1); h = at(row + 1, col); i = at(row + 1, col + 1); }
      const dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * cellSizeX);
      const dzdy = ((g + 2 * h + i) - (a + 2 * b + c)) / (8 * cellSizeY);
      const slope = Math.atan(Math.sqrt(dzdx * dzdx + dzdy * dzdy));
      // Aspect = the compass direction the slope FACES (downhill), not the gradient's own (uphill)
      // direction — atan2(dzdx, dzdy) alone gives the uphill direction, so both components are negated
      // to point downhill instead. Measured clockwise from north, matching azimuthDeg's convention
      // (0=N, 90=E, ...). Caught via a synthetic tilted-plane test: an east-rising slope (faces west)
      // lit from the west came out fully dark before this fix, backwards from the physically-correct
      // fully-lit result.
      // TASKS.csv #797 — the north component of "downhill" is +dzdy, not -dzdy: rows run SOUTH, so dzdy is the change
      // per step south, and a surface falling to the south (dzdy < 0) faces south. With -dzdy, north- and south-facing
      // slopes swapped light: lit from the north, a north-facing slope came out dark (0.32) and a south-facing one
      // bright (0.95); the east-west case above was right, which is why the first fix's east-rising test passed.
      const aspect = Math.atan2(-dzdx, dzdy);
      const shade = Math.cos(zenith) * Math.cos(slope) + Math.sin(zenith) * Math.sin(slope) * Math.cos(az - aspect);
      out[row * gridW + col] = clamp01(shade);
    }
  }
  return out;
}

// TASKS.csv #4739 — a picture of one pixel per terrain node covers the nodes' pixel AREA: half a cell beyond the outer nodes. Given the node
// extent, a 3 x 3 terrain over 0-20 m drew its pixel centres at 3.33 / 10 / 16.67 m against nodes at 0 / 10 / 20 (squeezed half a cell at
// each edge, on the Maps plan, in its capture and on the 3D drape). The terrain's nodes and the numeric grids stay where they are.
export function pixelAreaBbox([xmin, ymin, xmax, ymax], gridW, gridH) {
  const hx = gridW > 1 ? (xmax - xmin) / (gridW - 1) / 2 : 0, hy = gridH > 1 ? (ymax - ymin) / (gridH - 1) / 2 : 0;
  return [xmin - hx, ymin - hy, xmax + hx, ymax + hy];
}

export function hillshadeToRasterInput({ bbox, gridW, gridH, elevations, noDataMask }, { azimuthDeg = 315, altitudeDeg = 45, zFactor = 1, name = "hillshade" } = {}) {
  const [xmin, ymin, xmax, ymax] = bbox;
  const cellSizeX = ((xmax - xmin) / Math.max(1, gridW - 1)) * mapUnitMetres(); // #5367: cells in metres, as the elevations are
  const cellSizeY = ((ymax - ymin) / Math.max(1, gridH - 1)) * mapUnitMetres();
  const nd = decodeNoDataMask(noDataMask);
  const values = hillshadeValues(elevations, gridW, gridH, cellSizeX, cellSizeY, { azimuthDeg, altitudeDeg, zFactor, noData: nd });
  const hide = edgeMask(noDataMask, gridW, gridH);

  const canvas = document.createElement("canvas");
  canvas.width = gridW; canvas.height = gridH;
  const ctx = canvas.getContext("2d");
  const imgData = ctx.createImageData(gridW, gridH);
  for (let i = 0; i < values.length; i++) {
    const g = Math.round(values[i] * 255);
    imgData.data[i * 4] = g; imgData.data[i * 4 + 1] = g; imgData.data[i * 4 + 2] = g; imgData.data[i * 4 + 3] = hide?.[i] ? 0 : 255; // #797
  }
  ctx.putImageData(imgData, 0, 0);
  return { name, bbox: pixelAreaBbox(bbox, gridW, gridH), dataUrl: canvas.toDataURL("image/png") }; // #4739
}

// TASKS.csv #797 — terrain derivatives from the same 3x3 window (Horn gradients; Zevenbergen & Thorne curvature):
//  * multidirectional hillshade (GDAL -multidirectional, after Mark 1992): lit from 225, 270, 315 and 360 degrees,
//    each light weighted by sin^2(aspect - azimuth) so a slope is lit across its face - structures at every strike
//    show, where one sun hides those parallel to it (lineaments for structural targeting);
//  * slope (degrees), aspect (degrees clockwise from north, downhill; NaN where flat) and curvature (the Laplacian
//    term of Zevenbergen-Thorne, 1/100 m: positive = convex / ridges, negative = concave / hollows).
// Returns a Float32Array per node; at the grid's edges the missing neighbours are one-sided (#4738), as hillshadeValues does.
export function terrainDerivativeValues(kind, elevations, gridW, gridH, cellSizeX, cellSizeY, { altitudeDeg = 45, zFactor = 1, noData = null } = {}) { // noData: #3834, as hillshadeValues
  const out = new Float32Array(gridW * gridH);
  const at = (row, col) => elevations[Math.max(0, Math.min(gridH - 1, row)) * gridW + Math.max(0, Math.min(gridW - 1, col))] * zFactor;
  const P = new Float64Array(9);
  const zenith = Math.PI / 2 - (altitudeDeg * Math.PI) / 180;
  const AZ = [225, 270, 315, 360].map((d) => (d * Math.PI) / 180);
  for (let row = 0; row < gridH; row++) {
    for (let col = 0; col < gridW; col++) {
      let a, b, c, d, e, f, g, h, i;
      if ((noData || onEdge(gridW, gridH, row, col)) && patchAt(elevations, gridW, gridH, row, col, noData, zFactor, P)) [a, b, c, d, e, f, g, h, i] = P; // #3834, #4738
      else { a = at(row - 1, col - 1); b = at(row - 1, col); c = at(row - 1, col + 1); d = at(row, col - 1); e = at(row, col); f = at(row, col + 1); g = at(row + 1, col - 1); h = at(row + 1, col); i = at(row + 1, col + 1); }
      const dzdx = ((c + 2 * f + i) - (a + 2 * d + g)) / (8 * cellSizeX);
      const dzdy = ((g + 2 * h + i) - (a + 2 * b + c)) / (8 * cellSizeY);
      const grad = Math.sqrt(dzdx * dzdx + dzdy * dzdy);
      const slope = Math.atan(grad), aspect = Math.atan2(-dzdx, dzdy); // downhill, clockwise from north (see hillshadeValues)
      let v;
      if (kind === "slope") v = (slope * 180) / Math.PI;
      else if (kind === "aspect") v = grad < 1e-6 ? NaN : (((aspect * 180) / Math.PI) + 360) % 360;
      else if (kind === "curvature") {
        const D = ((d + f) / 2 - e) / (cellSizeX * cellSizeX), E = ((b + h) / 2 - e) / (cellSizeY * cellSizeY);
        v = -2 * (D + E) * 100;
      } else { // multidirectional hillshade
        let s = 0, w = 0;
        for (const az of AZ) {
          const wt = Math.sin(aspect - az) ** 2;
          const shade = Math.cos(zenith) * Math.cos(slope) + Math.sin(zenith) * Math.sin(slope) * Math.cos(az - aspect);
          s += wt * clamp01(shade); w += wt;
        }
        v = w > 1e-9 ? s / w : clamp01(Math.cos(zenith)); // flat ground: every light is the same
      }
      out[row * gridW + col] = v;
    }
  }
  return out;
}

const pctl = (vals, p) => { const s = vals.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] : 0; };
// The derivative as a drape-ready raster ({name, bbox, dataUrl} like hillshadeToRasterInput) plus the scale it was
// coloured on, so the import message can say what the colours mean.
// TASKS.csv #2460 (review #2325, WA uranium) — a hillshade of a plain was one flat grey (91 % of pixels within 5 grey levels): 1-5 m features
// over kilometres need a vertical exaggeration, as GIS z-factors give. Automatic: the factor that shows the terrain's 98th-percentile slope
// near targetDeg (never below 1: a steep terrain is not flattened), two significant figures, at most 200.
export function autoZFactor({ bbox, gridW, gridH, elevations, noDataMask }, { targetDeg = 30 } = {}) {
  if (!bbox || !elevations?.length) return 1;
  const [xmin, ymin, xmax, ymax] = bbox;
  const cx = ((xmax - xmin) / Math.max(1, gridW - 1)) * mapUnitMetres(), cy = ((ymax - ymin) / Math.max(1, gridH - 1)) * mapUnitMetres(); // #5367
  const v = terrainDerivativeValues("slope", elevations, gridW, gridH, cx, cy, { zFactor: 1, noData: decodeNoDataMask(noDataMask) });
  const hide = edgeMask(noDataMask, gridW, gridH);
  const s98 = pctl(hide ? v.filter((_, k) => !hide[k]) : v, 0.98);
  if (!(s98 > 0) || s98 >= targetDeg) return 1;
  const z = Math.tan((targetDeg * Math.PI) / 180) / Math.tan((s98 * Math.PI) / 180);
  return Math.min(200, Math.max(1, +z.toPrecision(2)));
}

export function terrainDerivativeToRasterInput({ bbox, gridW, gridH, elevations, noDataMask }, kind, { altitudeDeg = 45, zFactor = 1, name } = {}) {
  const [xmin, ymin, xmax, ymax] = bbox;
  const cx = (xmax - xmin) / Math.max(1, gridW - 1), cy = (ymax - ymin) / Math.max(1, gridH - 1); // the grid's own cells, in the project's unit
  const per = mapUnitMetres(); // #5367: slopes from cells in metres, as the elevations are
  const v = terrainDerivativeValues(kind, elevations, gridW, gridH, cx * per, cy * per, { altitudeDeg, zFactor, noData: decodeNoDataMask(noDataMask) });
  const canvas = document.createElement("canvas");
  canvas.width = gridW; canvas.height = gridH;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(gridW, gridH);
  let scale;
  const hide = edgeMask(noDataMask, gridW, gridH);
  // TASKS.csv #2123 (review #2013, Maps) — the colour stretch comes from the cells that are drawn. Filled no-data corners (a reprojected
  // terrain) sit at the mean elevation next to real nodes, an ~80° step the 98th percentile took for the ground: a 0-10° slope read
  // 'darkest grey 53°' and drew almost white. edgeMask hides every node with a no-data neighbour, so its gradients never reach the picture.
  const shown = hide ? v.filter((_, k) => !hide[k]) : v;
  const put = (k, r, g, b) => { img.data[k * 4] = r; img.data[k * 4 + 1] = g; img.data[k * 4 + 2] = b; img.data[k * 4 + 3] = hide?.[k] ? 0 : 255; };
  if (kind === "slope") {
    // TASKS.csv #2460 — stretched to this terrain's own 2-98 % slope range: a fixed 0-5° scale drew a plain (98 % of slopes under 2°) white
    const lo = Math.max(0, pctl(shown, 0.02)), hi = Math.max(lo + 0.1, pctl(shown, 0.98)); scale = { min: lo, max: hi };
    for (let k = 0; k < v.length; k++) { const t = 1 - Math.min(1, Math.max(0, (v[k] - lo) / (hi - lo))); const gv = Math.round(40 + 215 * t); put(k, gv, gv, gv); } // steep = dark
  } else if (kind === "aspect") {
    scale = null;
    for (let k = 0; k < v.length; k++) {
      if (!Number.isFinite(v[k])) { put(k, 200, 200, 200); continue; } // flat
      const hh = v[k] / 60, x = 1 - Math.abs((hh % 2) - 1), seg = Math.floor(hh) % 6; // hue wheel: N red, E yellow-green, S cyan, W blue-magenta
      const [r, g, b] = [[1, x, 0], [x, 1, 0], [0, 1, x], [0, x, 1], [x, 0, 1], [1, 0, x]][seg];
      put(k, Math.round(60 + 170 * r), Math.round(60 + 170 * g), Math.round(60 + 170 * b));
    }
  } else if (kind === "curvature") {
    const m = Math.max(1e-6, pctl(shown.map(Math.abs), 0.98)); scale = { min: -m, max: m };
    for (let k = 0; k < v.length; k++) { // concave blue - flat white - convex red
      const t = Math.max(-1, Math.min(1, v[k] / m));
      put(k, t > 0 ? 255 : Math.round(255 * (1 + t)), Math.round(255 * (1 - Math.abs(t))), t < 0 ? 255 : Math.round(255 * (1 - t)));
    }
  } else {
    scale = null;
    for (let k = 0; k < v.length; k++) { const gv = Math.round(clamp01(v[k]) * 255); put(k, gv, gv, gv); }
  }
  ctx.putImageData(img, 0, 0);
  // TASKS.csv #1626 (review #1497, Lawyers) — slope (degrees), aspect (degrees from grid north) and curvature (1/100 m) keep their values as a grid,
  // like a gridded survey: exported as numbers, restyled, used as targeting evidence. They were pictures only ('white 0°, darkest grey 57°' was
  // the only way to read a slope). The grid is node-registered on the terrain's own nodes; hidden edge cells and flat aspect are no data.
  // A hillshade (0-1 shading) stays a picture.
  let grid = null;
  if (kind === "slope" || kind === "aspect" || kind === "curvature") {
    const vals = new Float32Array(v.length);
    let valid = 0;
    for (let k = 0; k < v.length; k++) { const ok = Number.isFinite(v[k]) && !hide?.[k]; vals[k] = ok ? v[k] : NaN; if (ok) valid++; }
    grid = { nx: gridW, ny: gridH, x0: xmin, yTop: ymax, dx: cx, dy: cy, values: bytesToB64(new Uint8Array(vals.buffer)), valid };
  }
  return { name: name || `${kind}`, bbox: pixelAreaBbox(bbox, gridW, gridH) /* #4739 */, dataUrl: canvas.toDataURL("image/png"), scale, ...(grid ? { grid } : {}) };
}

// TASKS.csv #1764 (review #1645, Copley) — every terrain derivative was one more visible drape at the same opacity on the same terrain, and
// the 3D View showed the aspect after curvature was made. The visible derivatives already made from this terrain, which a new one hides.
export function earlierDerivatives(rasters, terrain) {
  if (!terrain) return [];
  const id = terrain.id ?? null, name = terrain.name || "";
  return (rasters || []).filter((r) => r?.terrainDerivative && r.visible !== false && (r.terrainDerivative.terrainId ?? null) === id && (r.terrainDerivative.terrainName || "") === name);
}
