// TASKS.csv #637 — an OMF file's elements turned into GeoStrix project objects, shared by the Geophysics tab's
// "Import OMF" and the Woodjam sample project (which ships the 2023 ZTEM inversion as OMF). Moved unchanged from
// GeophysicsModule.importOmf: points / lines / surfaces become omfObjects; volumes (tensor-grid block models) become
// voxel models through omfVolumeToCells, coarsened to `maxCells`, with the file's own colour legend when it has one.
import { parseOMF, omfVolumeToCells } from "./omf.js";
import { cellValueRange } from "./voxel.js";
import { logStops, SEQUENTIAL_ANCHORS } from "./inversion.js";
import { t as tr, currentLanguage, currentDictionary } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language

// TASKS.csv #1280 — the same in a worker (a fresh one per file); here when no worker can start. The buffer is copied, so this fallback still has it.
export function omfToProjectObjectsAsync(arrayBuffer, maxCells, opts = {}) {
  return new Promise((resolve, reject) => {
    let w;
    try { w = new Worker(new URL("./omfImport.worker.js", import.meta.url), { type: "module" }); } catch { omfToProjectObjects(arrayBuffer, maxCells, opts).then(resolve, reject); return; }
    w.onmessage = (e) => { w.terminate(); if (e.data.failed) reject(new Error(e.data.failed)); else resolve(e.data.res); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); omfToProjectObjects(arrayBuffer, maxCells, opts).then(resolve, reject); };
    w.postMessage({ buffer: arrayBuffer, maxCells, opts, language: currentLanguage(), dictionary: currentDictionary() });
  });
}

// attribute: the cell attribute to show when a volume carries several (e.g. two inversion iterations); null = the first.
// TASKS.csv #1970 — choices: each volume with more than one numeric attribute, the one shown and the others, so the pane can
// offer the rest; volumesOnly: a re-import for another attribute leaves the points, lines and surfaces out (already imported).
export async function omfToProjectObjects(arrayBuffer, maxCells, { attribute = null, volumesOnly = false, volume = null, crop = null } = {}) { // crop: #1596
  const project = await parseOMF(arrayBuffer);
  const res = elementsToProjectObjects(project.elements, maxCells, { attribute, volumesOnly, volume, crop });
  noteUnit(res.notes, project.units); // TASKS.csv #5685 — it was dropped in silence
  return res;
}
const hexOf = (c) => `#${Array.from(c).slice(0, 3).map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
// a file whose coordinates are not in metres says so (OMF, .geoh5)
export const noteUnit = (notes, u) => { if (u && !/^m(et(er|re)s?)?$/i.test(String(u).trim())) notes.push(tr("Coordinates in {u}: used as they are, not converted.", { u })); };
// TASKS.csv #1993 — the elements (OMF's, or a .geoh5 read into the same shapes by lib/geoh5.js) -> project objects; source: the voxel models' "source"
export function elementsToProjectObjects(elements, maxCells, { attribute = null, volumesOnly = false, volume = null, crop = null } = {}, source = "omf") {
  const omfObjects = [], voxelModels = [], skipped = [], notes = [], choices = [];
  for (const el of elements) {
    if (volumesOnly && el.kind !== "volume") continue;
    if (volume && el.kind === "volume" && el.name !== volume) continue; // that volume only
    if (el.kind === "skipped") { skipped.push(`${el.name} (${el.reason})`); continue; }
    if (el.kind === "points" || el.kind === "lines" || el.kind === "surface") {
      const hex = el.color ? hexOf(el.color) : undefined;
      omfObjects.push({ name: el.name, description: el.description, kind: el.kind, color: hex, origin: el.origin, vertices: el.vertices, segments: el.segments, triangles: el.triangles, attributes: el.attributes });
    } else if (el.kind === "volume") {
      // #159 — a large real block model is coarsened (block-averaged) to the cell budget so it can't hang the 3D view
      const pick = attribute && (el.attributes || []).some((a) => a.name === attribute) ? attribute : null;
      const { cells, attrName, availableAttrs, coarsenNote, coarsenedFrom, cropNote, colormap, air, rockUnits, look } = omfVolumeToCells(el, pick, maxCells, crop);
      if (cropNote) notes.push(`${el.name}: ${cropNote}`); // #1596
      if (!cells.length && cropNote) continue; // #1596 — cropped away: the note says so
      if (!cells.length) {
        skipped.push(`${el.name} (volume has no numeric cell attribute to render${availableAttrs?.length ? ` — found: ${availableAttrs.join(", ")}, none usable` : ""})`);
        continue;
      }
      const { min, max } = cellValueRange(cells);
      // the file's own ScalarColormap as {value, color} stops over its limits; else log stops for a wide positive range
      let colorInit = {};
      if (colormap?.gradient?.length) {
        const g = colormap.gradient;
        const [lo, hi] = Array.isArray(colormap.limits) && colormap.limits.length === 2 ? colormap.limits : [min, max];
        colorInit = { colorMode: "continuous", stops: g.map((color, i) => ({ value: lo + (g.length > 1 ? (i / (g.length - 1)) * (hi - lo) : 0), color })) };
      } else if (min > 0 && max / min >= 100) {
        colorInit = { colorMode: "continuous", stops: logStops(min, max, SEQUENTIAL_ANCHORS) }; // #482, as #481
      }
      if (air?.count) notes.push(tr("{name}: {count} cells at {v} (the value this model uses for air above the ground) treated as air (no data).", { name: el.name, count: air.count.toLocaleString(), v: Number(air.value).toPrecision(3) }));
      if (look) for (const [u, c] of Object.entries(look.colours)) look.colours[u] = hexOf(c); // #5516
      const numeric = look ? availableAttrs : (el.attributes || []).filter((a) => a.kind === "numeric").map((a) => a.name);
      if (numeric.length > 1) choices.push({ volume: el.name, shown: attrName, attributes: numeric });
      voxelModels.push({ name: `${el.name} (${attrName})`, source, cells, min, max, ...colorInit, ...(coarsenedFrom ? { params: { coarsenedFrom } } : {}), ...(rockUnits ? { rockUnits } : {}), ...(look ? { look } : {}) /* #5516; look: its colours are given where the project's are known (unitLook.js) */ }); // #1095
      if (coarsenNote) notes.push(`${el.name}: ${coarsenNote}`);
    }
  }
  return { omfObjects, voxelModels, skipped, notes, choices };
}
