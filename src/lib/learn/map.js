// TASKS.csv #5215 B5 (usability phase 4) — path 5, "publication map": the bundled Rouyn-Noranda sample (SIGEOM, CC BY 4.0, with the Canadian DEM) taught as a map for a report. Seven steps,
// each opening a tool that already exists; done is read from the project. The labels are the tools' own words (no new words); the sentences are each page's Help (when / needs / result) and the
// manual's tutorials (terrain-and-map is walked on this same sample). The sample's credit says its coordinates are indicative, and the Layout page prints it. No BC sample.
import { ROUYN_CREDIT } from "../sampleCreditsQc.js";
import { projectCredits } from "../credits.js";

const n = (a) => Number(a?.length) || 0;
const pages = (s) => s.layoutPages || [];
const has = (s, type) => pages(s).some((p) => (p.elements || []).some((e) => e.type === type));
export default {
  id: "map",
  title: "Publication map",
  task: ["maps", "export"],
  sample: { id: "qc_rouyn_noranda", credit: ROUYN_CREDIT },
  steps: [
    { id: "crs", label: "Project CRS", done: (s) => s.project?.crsSet !== false && !!(s.project?.epsg || s.project?.localGrid), act: { tool: ["maps", "Project CRS"] }, help: "coordinates", tutorial: "terrain-and-map" },
    { id: "terrain", label: "Terrain", done: (s) => !!s.terrain, act: { tool: ["maps", "Terrain"] }, help: "terrain", tutorial: "terrain-and-map" },
    { id: "geology", label: "Map layers", done: (s) => n(s.mapLayers) > 0, act: [["menu", "module-viewer"]], help: "geology-map", tutorial: "terrain-and-map" },
    { id: "holes", label: "Holes", done: (s) => n(s.collars) > 0, act: [["menu", "module-maps"]], help: "maps-plan-view", tutorial: "terrain-and-map" },
    { id: "page", label: "Plan map", done: (s) => has(s, "drillplan"), act: { tool: ["layout", "Plan map"] }, help: "layout", tutorial: "sections-and-layout" },
    { id: "credit", label: "Data credit", done: (s) => has(s, "legend") && !!projectCredits(s.terrain, s.rasters, s.project?.dataCredit), act: { tool: ["maps", "Project CRS"] }, help: "layout-title-block", tutorial: "sections-and-layout" },
    { id: "export", label: "Export PDF", done: null, act: { tool: ["layout", "Export PDF"] }, help: "export-formats", tutorial: "send-it-on" },
  ],
};
