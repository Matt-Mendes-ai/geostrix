// TASKS.csv #3107 — the regional samples built from geological surveys' open map services: map layers (zipped shapefiles), and where a
// sample has them a terrain, outcrop measurements and surface samples. Central Lapland (Geological Survey of Finland, CC BY 4.0): the
// 1:1 000 000 bedrock units and faults of a 100 km window, and 121 whole-rock samples with their full analyses, no drillholes. Any
// drillhole tables of a sample go through the normal import queue (viewer/useImportPipeline.js SAMPLES). Each part is independent: one
// failing does not stop the others.
import Papa from "papaparse";
import { parseShapefileZip } from "./shapefile.js";
import { buildLayer, autoColorFor } from "./mapLayerBuild.js";
import { autoCategories } from "./mapLayers.js";
import { parseStructureRows } from "./mapStructures.js"; // TASKS.csv #3590
import { bearingsToGrid } from "./azimuthRef.js";
import { mergeSurfaceSamples } from "./geochem.js";
import { waSurface } from "./sampleWa.js";
import { notice } from "./notices.js";
import { t as tr } from "./i18n.js";
import { ROUYN_CREDIT } from "./sampleCreditsQc.js"; // TASKS.csv #5215 B5
import { sampleFailed } from "./describeError.js"; // TASKS.csv #5217 B4

// which -> its folder and parts. Layer and set names are project data (English in every language).
export const REGIONAL_SAMPLES = {
  fi_lapland: {
    dir: "fi_lapland", epsg: 25835, crs: "ETRS89 / UTM zone 35N", label: "Central Lapland",
    credit: "Contains material from Rock geochemical data of Finland and Bedrock of Finland 1:1 000 000 © Geological Survey of Finland, CC BY 4.0", // #5712
    layers: [
      { zip: "bedrock_units.zip", field: "ROCK_NAME", visible: true, name: "Bedrock units (GTK, 1:1 000 000)" },
      { zip: "faults.zip", field: "FAULT_TYPE", visible: true, name: "Faults (GTK, 1:1 000 000)" },
    ],
    surface: [["rocks.csv", "rock"]],
    loaded: "Loaded the Central Lapland sample (Geological Survey of Finland; no drillholes): the 1:1 000 000 bedrock units and faults of a 100 km window of the greenstone belt, and 121 whole-rock samples with their major oxides and trace elements. Open Geochem for the rock diagrams. See sample_data/fi_lapland/README.md for the sources and the licence.",
  },
  // Rouyn-Noranda (Quebec's SIGEOM, CC BY 4.0, with a federal CDEM terrain): the regional geology, outcrop structural measurements and
  // 280 historical diamond drillholes of a 7 km block. queue: its collars.csv, survey.csv and litho.csv go through the import queue.
  qc_rouyn_noranda: {
    dir: "qc_rouyn_noranda", epsg: 26917, crs: "NAD83 / UTM zone 17N", label: "Rouyn-Noranda", queue: true,
    credit: ROUYN_CREDIT, // TASKS.csv #5215 B5 — kept with the project like Macpass's (#3496), so a Layout page prints it, and says the coordinates are indicative
    terrain: { file: "terrain_cdem_30m.tif", name: "Terrain (Canadian Digital Elevation Model, 30 m)", source: "Canadian Digital Elevation Model, Natural Resources Canada (bundled with the sample)", pixel: 30, gridMax: 330 },
    layers: [{ zip: "geology.zip", field: "UNIT", visible: true, name: "Geology (SIGEOM)" }],
    // SIGEOM records a plane as strike / dip by the right-hand rule, from true north (its documentation says so)
    structures: { file: "structures.csv", name: "Structural measurements (SIGEOM)", north: "true", columns: { x: "easting", y: "northing", dip: "dip", strike: "strike", type: "type", station: "station" } },
    loaded: "Loaded the Rouyn-Noranda sample (Quebec's SIGEOM, Abitibi): {layers} geology layer(s), {n} outcrop structural measurement(s) and a terrain, with 280 historical diamond drillholes and their rock logs (SIGEOM's codes; it holds no assays for them). It lies inside the Blake River gravity sample, in the same coordinate system. See sample_data/qc_rouyn_noranda/README.md for the sources and the licence.",
  },
};
export const isRegionalSample = (which) => Object.prototype.hasOwnProperty.call(REGIONAL_SAMPLES, which);

// readFile(name) -> File; store: { addMapLayer, addTerrain, addSurfaceStructureSet, setSurfaceSamples, setSurfaceElements }. -> notices
export async function loadRegionalSample(which, readFile, store, { projectEpsg = null, existingSurfaceElements = [] } = {}) {
  const S = REGIONAL_SAMPLES[which], notes = [];
  if (!S) return notes;
  const epsg = Number(projectEpsg) || S.epsg;
  if (S.credit && typeof store.setProjectDataCredit === "function") store.setProjectDataCredit(S.credit); // #5215 B5
  let hasTerrain = false;
  if (S.terrain) { // first, so the map layers drape on it
    try {
      const { parseDEMFiles } = await import("./raster.js");
      const t = await parseDEMFiles([await readFile(S.terrain.file)], epsg, null, { gridMax: S.terrain.gridMax || 320 });
      store.addTerrain({ name: S.terrain.name, bbox: t.bbox, gridW: t.gridW, gridH: t.gridH, elevations: t.elevations, noDataMask: t.noDataMask || null, verticalEpsg: t.verticalEpsg, source: { service: S.terrain.source, sourcePixelM: S.terrain.pixel } });
      hasTerrain = true;
    } catch (e) { notes.push(sampleFailed(tr("The {name} terrain didn't load.", { name: S.label }), e)); }
  }
  let layers = 0;
  for (const L of S.layers || []) {
    try {
      const p = await parseShapefileZip(new Uint8Array(await (await readFile(L.zip)).arrayBuffer()));
      const layer = buildLayer({ features: p.features, geomType: p.geomType, name: null, epsg: S.epsg, skippedCount: p.skippedCount }, { sourceName: L.name, projectEpsg: epsg });
      if (!layer) continue;
      const styleField = layer.fields.includes(L.field) ? L.field : layer.styleField;
      store.addMapLayer({ ...layer, styleField, categories: styleField ? autoCategories(layer.features, styleField, autoColorFor()) : [], drapeMode: hasTerrain ? "terrain" : "flat", visible: L.visible });
      layers++;
    } catch (e) { notes.push(sampleFailed(tr("The {name} layer {layer} didn't load.", { name: S.label, layer: L.name }), e)); }
  }
  let measurements = 0;
  if (S.structures) {
    try {
      const t = Papa.parse(await (await readFile(S.structures.file)).text(), { header: true, skipEmptyLines: true, dynamicTyping: false });
      const out = parseStructureRows(t.data, S.structures.columns);
      const north = S.structures.north || "grid", same = epsg === S.epsg;
      const rows = same ? bearingsToGrid(out.rows, north, S.epsg).rows : out.rows;
      store.addSurfaceStructureSet({ name: S.structures.name, rows, snapToTerrain: true, azimuthRef: same ? north : "grid" });
      measurements = out.rows.length;
    } catch (e) { notes.push(sampleFailed(tr("The {name} measurements didn't load.", { name: S.label }), e)); }
  }
  let samples = 0;
  if (S.surface) {
    try {
      const all = [], els = new Map();
      for (const [file, medium] of S.surface) {
        const r = waSurface(await (await readFile(file)).text(), medium);
        all.push(...r.samples);
        r.elements.forEach((e) => { if (!els.has(e.symbol)) els.set(e.symbol, e); });
      }
      const unitOf = new Map((existingSurfaceElements || []).map((e) => [e.symbol, e.unit]));
      store.setSurfaceSamples((prev) => mergeSurfaceSamples(prev || [], all).samples);
      store.setSurfaceElements((prev) => { const m = new Map((prev || []).map((e) => [e.symbol, e])); els.forEach((e) => { if (!m.has(e.symbol)) m.set(e.symbol, unitOf.has(e.symbol) ? { ...e, unit: unitOf.get(e.symbol) } : e); }); return Array.from(m.values()); });
      samples = all.length;
    } catch (e) { notes.push(sampleFailed(tr("The {name} surface samples didn't load.", { name: S.label }), e)); }
  }
  notes.unshift(notice(S.loaded, { layers, n: measurements, samples }));
  return notes;
}
