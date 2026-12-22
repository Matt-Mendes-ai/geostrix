// TASKS.csv #5217 (usability phase 6, B5) — the gravity lesson, on the bundled Blake River sample (Geological Survey of Canada; no drillholes): the stations, a grid
// made from them, a filter on a grid, the 3D view. The labels are the tools' own words; the sentences are the Help pages' when / needs / result and the manual's
// tutorial. It says what the data is (gravity) and nothing about what it means.
import { lengthOf } from "../rowTable.js";

const some = (s, f) => (s.rasters || []).some(f);
export default {
  id: "geophys",
  title: "Gravity survey",
  task: ["geophys"],
  sample: { id: "blake" }, // its credit is lazy.js creditOf("blake")
  needs: (s) => !lengthOf(s.layers?.geophys_pts) && !(s.rasters || []).length,
  steps: [
    { id: "survey", label: "Point survey", done: (s) => lengthOf(s.layers?.geophys_pts) > 0, act: { tool: ["geophysics", "Point survey"] }, help: "point-survey", tutorial: "grid-a-survey" },
    { id: "grid", label: "Grid", done: (s) => some(s, (r) => !!r.provenance?.survey), act: { tool: ["geophysics", "Point survey", "Grid"] }, help: "point-survey", tutorial: "grid-a-survey" }, // the published grid is not yours
    { id: "filter", label: "Filter", done: (s) => some(s, (r) => !!r.filter), act: { tool: ["maps", "GeoTIFF / GXF", "Filter"] }, help: "geotiff-gxf", tutorial: "grid-a-survey" },
    { id: "look", label: "Look in 3D", done: null, act: [["menu", "module-viewer"]], help: "view-basics", tutorial: "grid-a-survey" },
  ],
};
