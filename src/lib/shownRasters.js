// TASKS.csv #4304 (sheet-fitting R6, docs/ideas/layout-sheet-fitting.md; Kendal review #4280) — a Layout viewport records the rasters its picture
// drew (shownRasters: their ids, at capture), and its legend's 'Load from view' keys those rasters, not whichever are shown in the project when
// the button is pressed. A viewport captured before this records none, and keeps today's rule (the rasters shown now). Pure, no imports.

// the rasters the 3D view draws now (the scene shows every raster not hidden: lib/viewer/sceneBuilders.js syncRasterDrapes) -> their ids
export const shownRasterIds = (rasters) => (rasters || []).filter((r) => r && r.id != null && r.visible !== false).map((r) => r.id);

// the rasters a viewport's legend keys: those it recorded (shown as drawn, whatever their visibility now; one since deleted is left out),
// else (no record) the project's rasters as they are
export function rastersOfView(rasters, shown) {
  if (!Array.isArray(shown)) return rasters || [];
  const ids = new Set(shown);
  return (rasters || []).filter((r) => r && ids.has(r.id)).map((r) => (r.visible === false ? { ...r, visible: true } : r));
}
