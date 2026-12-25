// TASKS.csv #448 — the project file's fields come from ONE table (src/lib/projectFields.js) that generates save,
// load, New, autosave, undo and the unsaved-change watcher. These tests run that table for real (save -> JSON ->
// load, older files, New) and check that store.jsx wires every field in it, so a field can no longer be saved but
// not loaded, or kept by New, or silently never mark the project unsaved (#343, #462).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { FIELDS, FIELD_KEYS, UNDO_KEYS, DIRTY_KEYS, PROJECT_VERSION, EMPTY_LAYERS, emptyFields, fieldsFromPayload, fieldShapeOk, payloadFromFields, extraDirtyValues } from "../src/lib/projectFields.js";

const src = readFileSync(new URL("../src/lib/store.jsx", import.meta.url), "utf8");

// Deliberate "saved but changing it is not an edit" fields, each with its reason (keep this short and honest).
const VIEW_ONLY = {
  project: "name follows the file name; its EPSG / desurvey method ARE watched (extraDirtyValues)",
  viewerUiState: "camera / panel state: saved for convenience, changing the view is not an unsaved edit",
  geophysPtsStops: "legend styling of the point cloud (display preference)", geophysPtsColorMode: "display preference",
  geophysPtsMin: "display preference", geophysPtsMax: "display preference",
  activeLayoutPageId: "which layout page is showing (navigation, not an edit)",
  modelGuide: "the guided modelling guide's place: route, skipped steps, the step it was on (TASKS.csv #4032)",
};

test("#448 every field has a known tracking mode; the view-only ones are the documented exceptions", () => {
  assert.equal(new Set(FIELD_KEYS).size, FIELD_KEYS.length, "duplicate key");
  for (const f of FIELDS) assert.ok(["undo", "dirty", "view"].includes(f.track), `${f.key}: track ${f.track}`);
  assert.deepEqual(FIELDS.filter((f) => f.track === "view").map((f) => f.key).sort(), Object.keys(VIEW_ONLY).sort());
  assert.ok(FIELD_KEYS.length >= 39, `only ${FIELD_KEYS.length} fields`);
});

test("#448 store.jsx wires exactly the table's fields to their own state", () => {
  const i = src.indexOf("const fieldState = {");
  assert.ok(i >= 0, "fieldState not found in store.jsx");
  const block = src.slice(i, src.indexOf("};", i));
  const pairs = [...block.matchAll(/(\w+): \[(\w+), (\w+)\]/g)].map((m) => m.slice(1));
  assert.deepEqual(pairs.map((p) => p[0]).sort(), [...FIELD_KEYS].sort());
  for (const [k, value, setter] of pairs) {
    assert.equal(value, k, `${k} is paired with ${value}`);
    assert.equal(setter, `set${k[0].toUpperCase()}${k.slice(1)}`, `${k} is paired with ${setter}`);
    assert.match(src, new RegExp(`const \\[${k}, ${setter}\\] = useBoxField\\(box, "${k}", `), `${k}: no state of its own, under its own name (#5487)`);
  }
  // the generated paths really are used (not a table beside the old hand-written lists)
  for (const use of ["payloadFromFields(liveRef.current)", "const vals = fieldsFromPayload(data, fallbackName, dropped)", "applyLoadedFields(vals)", "setFields(vals)" /* #3493: loadProjectPayload -> applyLoadedFields */, "setFields(emptyFields())", "extraDirtyValues(live)", "UNDO_KEYS.map((k) => live[k])", "autosaveRef.current = { ...live, hasWork }"]) assert.ok(src.includes(use), use);
});

// A project with a non-empty value in every field.
function sampleLive() {
  const live = emptyFields();
  for (const f of FIELDS) {
    const e = live[f.key];
    if (Array.isArray(e)) live[f.key] = f.key === "layoutPages" ? e : [{ id: `${f.key}_1`, name: f.key }];
    else if (e === null) live[f.key] = { marker: f.key };
    else if (typeof e === "string") live[f.key] = "classified";
    else if (f.key === "layers") live[f.key] = { ...EMPTY_LAYERS, litho: [{ hole_id: "H1", from: 0, to: 2, value: "AND" }] };
    else if (f.key !== "project") live[f.key] = { a: 1 };
  }
  live.project = { name: "Demo", epsg: 32609, desurveyMethod: "tangent", crsSet: true }; // crsSet: #615
  live.geophysPtsMin = 0; // falsy but real: must survive (?? not ||)
  live.geophysPtsMax = 12.5;
  live.voxelModels = [{ id: "v1", source: "simpeg", cells: [{ x: 500000, y: 6200000, z: 1000, dx: 25, dy: 25, dz: 12.5, value: 0.5, support: 1 }] }];
  live.layoutPages = [{ id: "p1", name: "Page 1", elements: [] }, { id: "p2", name: "Page 2", elements: [] }];
  live.activeLayoutPageId = "p2";
  live.alterationBoxes = { boxes: { basalt: { ai: [20, 55], ccpi: [55, 85] } }, map: { BSL: "basalt" }, source: "logged" }; // #503
  live.structuralTrends = { trends: [{ id: "t1", name: "Main foliation", dip: 52, dipAzimuth: 202, pitch: 90, ratios: { max: 3, int: 2, min: 1 } }], use: { implicit: "t1", estimation: "t1" } }; // #650
  live.modellingCodes = { codes: [{ name: "AND1", role: "stratigraphic", order: 1 }], assign: { "H1|0.000|2.000": "AND1" }, ties: [{ a: "H1|0.000|2.000", b: "H2|5.000|9.000" }] }; // #599
  live.stratStack = { units: ["mcode:AND1", "group:g1", "TUF"], breaks: ["group:g1"], relation: "erode", faults: ["fault|F1", "surf|s9"], faultOffsets: { "fault|F1": { from: "group:g1", faults: ["surf|s9"] } } }; // #4025; #4030: relation, faults
  live.modelGuide = { route: "drawn", skipped: ["faults"], at: "rocks" }; // #4032
  live.interpretations = { active: "i2", list: [{ id: "i1", name: "With F2", outputs: ["s1"] }, { id: "i2", name: "Without F2", outputs: [] }] }; // #5301 — two (one alone is the project)
  return live;
}

test("#448 save -> JSON -> load gives back every field", () => {
  const live = sampleLive();
  const file = JSON.parse(JSON.stringify(payloadFromFields(live)));
  assert.equal(file.version, PROJECT_VERSION);
  for (const k of FIELD_KEYS) assert.ok(k in file, `${k}: not written`);
  assert.ok(file.voxelModels[0].compactCells, "SimPEG model written compact (#321)");
  const back = fieldsFromPayload(file, "Demo");
  assert.deepEqual(back, live);
});

test("#448 New resets every field; an older file gets each field's empty value", () => {
  const fresh = emptyFields();
  const live = sampleLive();
  for (const k of FIELD_KEYS) assert.notDeepEqual(fresh[k], live[k], `${k}: New keeps the old project's value`);
  assert.equal(fresh.layoutPages.length, 1);
  assert.equal(fresh.activeLayoutPageId, fresh.layoutPages[0].id);
  assert.notEqual(emptyFields().layoutPages[0].id, fresh.layoutPages[0].id, "a fresh page id each time");

  const old = fieldsFromPayload({ version: 1, collars: [{ hole_id: "H1" }], layoutElements: [{ id: "t", type: "title" }] });
  assert.deepEqual(old.collars, [{ hole_id: "H1" }]);
  assert.deepEqual(old.layers, EMPTY_LAYERS);
  assert.equal(old.terrain, null);
  assert.deepEqual(old.geophysSurveys, {});
  assert.equal(old.geophysPtsColorMode, "continuous");
  assert.equal(old.project.name, "Untitled project");
  assert.equal(old.layoutPages.length, 1, "pre-#69 flat layout wrapped as one page");
  assert.deepEqual(old.layoutPages[0].elements, [{ id: "t", type: "title" }]);
  assert.equal(old.activeLayoutPageId, old.layoutPages[0].id);
  // a saved active page that no longer exists falls back to the first
  assert.equal(fieldsFromPayload({ layoutPages: [{ id: "a", elements: [] }], activeLayoutPageId: "gone" }).activeLayoutPageId, "a");
});

test("#448 the file name wins over the name stored in the file (#199)", () => {
  assert.equal(fieldsFromPayload({ project: { name: "stale", epsg: 3156 } }, "Real name").project.name, "Real name");
  assert.equal(fieldsFromPayload({ project: { name: "stored", epsg: 3156 } }).project.name, "stored");
});

test("#448 every non-view field marks the project unsaved when it changes", () => {
  const live = sampleLive();
  const base = extraDirtyValues(live);
  assert.equal(base.length, DIRTY_KEYS.length + 3); // EPSG, desurvey method, the other settings (#4681)
  for (const k of DIRTY_KEYS) {
    const next = extraDirtyValues({ ...live, [k]: Array.isArray(live[k]) ? [...live[k]] : { ...live[k] } });
    assert.ok(next.some((v, i) => v !== base[i]), `${k}: change not seen`);
  }
  assert.ok(extraDirtyValues({ ...live, project: { ...live.project, epsg: 3157 } }).some((v, i) => v !== base[i]), "EPSG change");
  assert.ok(extraDirtyValues({ ...live, project: { ...live.project, name: "renamed" } }).every((v, i) => v === base[i]), "a rename alone is not an edit");
  // undo-tracked + dirty-tracked + view-only = every field, no overlap
  assert.equal(UNDO_KEYS.length + DIRTY_KEYS.length + Object.keys(VIEW_ONLY).length, FIELD_KEYS.length);
});

test("#513 projectHasContent: false for a new project, true when ANY project field holds data", async () => {
  const { projectHasContent, emptyFields, FIELDS } = await import("../src/lib/projectFields.js");
  assert.equal(projectHasContent(emptyFields()), false);
  // the fields the old hand-kept list missed, one at a time
  for (const [k, v] of [["voxelModels", [{ id: "m" }]], ["survey", [{ hole_id: "H" }]], ["rasters", [{ id: "r" }]], ["terrain", { name: "dem" }],
    ["dcipLines", [{ id: "l" }]], ["generatedSurfaces", [{ id: "s" }]], ["boundaries", [{ id: "b" }]], ["crmCertificates", { OREAS: { Au: { mean: 1 } } }]]) {
    assert.equal(projectHasContent({ ...emptyFields(), [k]: v }), true, k);
  }
  assert.equal(projectHasContent({ ...emptyFields(), layers: { ...emptyFields().layers, litho: [{ hole_id: "H" }] } }), true);
  // every content field counts (a field added to FIELDS later is covered without touching this rule)
  for (const f of FIELDS) {
    if (f.track === "view" || f.key === "layoutPages") continue;
    const e = f.empty();
    const filled = Array.isArray(e) ? [{}] : e && typeof e === "object" ? { x: [1] } : { x: 1 };
    assert.equal(projectHasContent({ ...emptyFields(), [f.key]: filled }), true, f.key);
  }
  // view state alone (camera, a database profile) is not work
  assert.equal(projectHasContent({ ...emptyFields(), viewerUiState: { cam: 1 }, dbConnections: [{ host: "h" }] }), false);
});

test("#514 the file format is pinned to PROJECT_VERSION: change FIELDS -> bump the version", async () => {
  const { formatFingerprint } = await import("../src/lib/projectFields.js");
  // If this fails you changed what a project file contains (a field added / removed / re-encoded). Bump
  // PROJECT_VERSION in projectFields.js (so #342 warns an OLDER GeoStrix that opens the new file), then add
  // the new version and fingerprint here. Never edit an existing entry.
  const PINNED = {
    7: "project+load,collars,survey,layers+save+load,assays,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    8: "project+load,collars,survey,layers+save+load,assays,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,modellingCodes+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    9: "project+load,collars,survey,layers+save+load,assays,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    10: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    11: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    12: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains",
    13: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,omfObjects,terrain,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains", // #660 — same fields; voxel models of every source may be compactCells (with keys)
    14: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains", // #796 — big terrain as elevationsF32
    15: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,generatedSurfaces+save+load,modelDomains", // #811 — explicitSurfaces
    16: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,geochemThresholds,generatedSurfaces+save+load,modelDomains", // #841 — geochemThresholds
    17: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,geochemThresholds,surfaceQc,generatedSurfaces+save+load,modelDomains", // #842 — surfaceQc
    18: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains", // #1003 — evidenceOverlay
    19: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,dbConnections,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains", // #1073 — surface samples as exact columns
    20: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains", // #1081 — dbConnections left the file (per computer)
    21: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates,plannedHoles,designLines,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains", // #1342 — designLines
    22: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains",
    23: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains",
    24: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports",
    25: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #2334: customLayers+save+load
    26: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #2334: customLayers+save+load, // #2691 / #2661 — the same fields: project.localGrid may carry rlOffset / northDeg
    27: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #2163 — codeDictionary
    28: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #2493 — same fields; project.importLeftOut inside project
    29: "project+load,collars,survey,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #3257 — same fields; voxel models' optional cell keys as columns (has / nul bitsets, bool)
    30: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #3423 — the survey as columns
    31: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // TASKS.csv #4025 — stratStack
    32: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // TASKS.csv #4030 — same keys; stratStack gained relation / faults / faultOffsets
    33: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,modelGuide+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // TASKS.csv #4032 — modelGuide
    34: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,modelGuide+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #4682 — same fields; point fiducials may be a Float64 column (fid64)
    35: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,interpretations+save+load,modelGuide+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #5301: interpretations
    36: "project+load,collars,survey+save+load,layers+save+load,assays+save+load,assayElements,customLayers+save+load,viewerUiState,themes,rasters,boundaries,mapLayers,sectionImages,surfaceStructures,fieldStructuralRefs,lithoGroups,codeDictionary,geophysSurveys,crmCertificates,dcipLines,alterationBoxes+load,modellingCodes+load,structuralTrends+load,stratStack+load,interpretations+save+load,modelGuide+load,explicitSurfaces,omfObjects,terrain+save+load,geophysPtsStops,geophysPtsColorMode,geophysPtsMin+load,geophysPtsMax+load,voxelModels+save+load,layerGroups,layoutPages+save+load,activeLayoutPageId,excludedIntercepts,softIntercepts,interceptSets,sections,sectionGroups,layoutTemplates+save+load,plannedHoles,designLines,designStrings,surfaceSamples+save+load,surfaceElements,geochemThresholds,surfaceQc,evidenceOverlay,generatedSurfaces+save+load,modelDomains,dbImports", // #5326 — point values as dec / cols64: no field change
  };
  assert.ok(PINNED[PROJECT_VERSION], `PROJECT_VERSION ${PROJECT_VERSION} has no pinned fingerprint — add it`);
  assert.equal(formatFingerprint(), PINNED[PROJECT_VERSION], "the project format changed: bump PROJECT_VERSION and pin the new fingerprint");
  assert.equal(payloadFromFields(emptyFields()).version, PROJECT_VERSION);
});

// TASKS.csv #742 — the fingerprint above pins field keys, not encodings: a change INSIDE compactTable / compactLayers /
// compactIntervalLayers / compactVoxelModels / compactSurfaces (or a field's load) would not force the bump. A golden
// project, big enough to trip every encoder (2,000+ assays, interval and point rows, a 2,000+ vertex mesh, a voxel
// model), is saved and re-loaded and both JSON texts hashed, pinned per PROJECT_VERSION. If this fails and the change
// is deliberate: bump PROJECT_VERSION and add the new hashes. Never edit an existing entry.
function goldenLive() {
  const live = sampleLive();
  const n = 2400;
  live.assays = Array.from({ length: n }, (_, i) => ({ hole_id: `H${i % 7}`, from: i * 1.5, to: i * 1.5 + 1.5, values: { Cu: (i % 97) / 10, Au: i % 5 ? (i % 13) / 100 : null }, sample_id: `S${10000 + i}` }));
  live.layers = { ...EMPTY_LAYERS, litho: Array.from({ length: n }, (_, i) => ({ hole_id: `H${i % 7}`, from: i * 2, to: i * 2 + 2, value: ["AND", "BAS", "TUF"][i % 3] })),
    geophys_pts: Array.from({ length: n }, (_, i) => ({ x: 500000 + i * 12.5, y: 6200000 + (i % 40) * 25, z: 900 + (i % 11), value: 0.001 * (i % 300), survey: "mag" })) };
  const side = 50, vertices = [], indices = [];
  for (let j = 0; j < side; j++) for (let i = 0; i < side; i++) vertices.push(500000 + i * 10, 6200000 + j * 10, 1000 + ((i * j) % 17) * 0.5);
  for (let j = 0; j < side - 1; j++) for (let i = 0; i < side - 1; i++) { const k = j * side + i; indices.push(k, k + 1, k + side, k + 1, k + side + 1, k + side); }
  live.generatedSurfaces = [{ id: "s1", name: "Contact", vertices, indices }];
  live.surfaceSamples = Array.from({ length: n }, (_, i) => ({ sample_id: `SS${i}`, x: 500000 + (i % 50) * 25, y: 6200000 + Math.floor(i / 50) * 25, z: i % 9 ? 1000 : null, medium: i % 3 ? "soil" : "rock chip", values: { Cu: (i % 89) * 1.5, Au: i % 4 ? (i % 11) * 0.7 : undefined }, ...(i % 5 ? {} : { bdl: ["Au"] }) })); // #1073
  live.survey = Array.from({ length: n }, (_, i) => ({ hole_id: `H${i % 7}`, depth: Math.floor(i / 7) * 3, azimuth: (i * 37) % 360, dip: -60 - (i % 25), method: i % 4 ? "gyro" : "single shot" })); // #3423 (v30): the survey as columns
  live.voxelModels = [{ id: "v1", name: "inv", source: "simpeg", cells: Array.from({ length: 300 }, (_, i) => ({ x: 500000 + (i % 10) * 25, y: 6200000 + Math.floor(i / 10) * 25, z: 1000, dx: 25, dy: 25, dz: 12.5, value: 0.01 * (i % 37), support: i % 2 })) }];
  return live;
}

test("#742 the saved and re-loaded bytes of a golden project are pinned to PROJECT_VERSION", async () => {
  const { createHash } = await import("node:crypto");
  const sha = (t) => createHash("sha256").update(t).digest("hex").slice(0, 16);
  // TASKS.csv #3678 — a `carried` field is not part of the format number (written only when used, kept unread by 0.2.36): left out of the pin, both ways
  const carried = new Set(FIELDS.filter((f) => f.carried).map((f) => f.key)), golden = goldenLive();
  for (const k of carried) golden[k] = [];
  // TASKS.csv #5763 — savedBy is no field and no format change (an older version keeps it unread): set aside, as a carried field is
  const { savedBy, ...file } = payloadFromFields(golden);
  assert.deepEqual(savedBy.layers, golden.customLayers.map((l) => l.id));
  const saved = JSON.stringify(file);
  const loaded = JSON.stringify(fieldsFromPayload(JSON.parse(saved), "golden.geostrix.json"), (k, v) => (carried.has(k) ? undefined : ArrayBuffer.isView(v) ? Array.from(v) : v)); // #5277 — a big surface loads as typed arrays: the same numbers, so the same pinned hash
  const PINNED = {
    13: { saved: "1d09b3a8fd93ceac", loaded: "07a3d6420fc738e5" },
    14: { saved: "ab5d167714e170ba", loaded: "07a3d6420fc738e5" }, // #796 — only "version" changed (the golden project has no terrain)
    15: { saved: "ba85f970b701cdea", loaded: "00c0d5b0160251f2" }, // #811 — version, and an empty explicitSurfaces list
    16: { saved: "669dbe6ad2d3ab55", loaded: "b536e8f471611636" }, // #841 — version, and an empty geochemThresholds list
    17: { saved: "4d334b35ad16089d", loaded: "713c9796d793d9bf" }, // #842 — version, and surfaceQc null
    18: { saved: "4353909a440f197d", loaded: "98b7041cd17b4331" }, // #1003 — version, and evidenceOverlay null
    19: { saved: "52e3be618958dbae", loaded: "8351488eaff7972d" }, // #1073 — 2,400 surface samples added to the golden project, saved as columns
    20: { saved: "d5a3c8b051084c3b", loaded: "bc98b8d0d850b608" }, // #1081 — version, and no dbConnections key
    21: { saved: "e986d359253fbbe2", loaded: "d8f433a7a587d8b8" }, // #1342 — version, and an empty designLines list
    22: { saved: "fe6a3cdc465da7d0", loaded: "d8f433a7a587d8b8" }, // #1631 — version only (the golden project has no repeated layout image)
    23: { saved: "622ce4be9de859cf", loaded: "53a57ec6e4735487" }, // #1876 — version, and an empty designStrings list
    24: { saved: "29fe6b3f96df7277", loaded: "abeba6b0a6582d8d" }, // #1963 — version, and an empty dbImports list
    25: { saved: "d1f2180021ecc21c", loaded: "abeba6b0a6582d8d" }, // #2334 — the version only (no custom layer of 2,000+ rows); loads the same
    26: { saved: "b0c02f9e57cdb2c3", loaded: "abeba6b0a6582d8d" }, // #2691 / #2661 — only "version" changed (the golden project has no local grid)
    27: { saved: "8539d250cdee2ea3", loaded: "93d1773bc57ad2ab" }, // #2163 — "version" and an empty codeDictionary
    28: { saved: "28cc981a26157190", loaded: "93d1773bc57ad2ab" }, // #2493 — only "version" changed (the golden project has no importLeftOut)
    29: { saved: "b48ae791890158f7", loaded: "93d1773bc57ad2ab" }, // #3257 — "version", and the golden voxel model's dx / dy / dz (the same in every cell) as one value each; it loads the same
    30: { saved: "d9dc30099bebf6b4", loaded: "f987cc28801775e6" }, // #3423 — "version", and 2,400 survey stations added to the golden project, saved as columns
    31: { saved: "3e4c2045ac27e1ab", loaded: "2204da40e18e25dc" }, // #4025 — "version", and a three-unit Strat. stack with one unconformity
    32: { saved: "5b8cf1912c464e2e", loaded: "64902c3289156a2f" }, // #4030 — "version", and the golden stack now Erode with two faults, one offsetting from a unit
    33: { saved: "5831aef850cf9853", loaded: "40f67366df5e2348" }, // #4032 — "version", and the golden project's guide on the Drawn route at Rocks and order with Faults skipped
    34: { saved: "0cea6ee133d7dfd4", loaded: "40f67366df5e2348" }, // #4682 — only "version" changed (the golden point survey's fids, if any, fit Float32)
    35: { saved: "0bbd8d1347dcb079", loaded: "c9ba276b6cd71e7c" }, // #5301 — "version", and two interpretations in the golden project
    36: { saved: "7b0cc3a3463a2a08", loaded: "b7963b2ce259fa51" }, // #5326 — "version", and the golden point survey's values exact (they were rounded to Float32 before)
  };
  const p = JSON.parse(saved); // every encoder must actually have run, or the pin guards nothing
  assert.ok(p.assays?.__compactTable, "assays not compacted - make the golden project bigger");
  assert.ok(p.layers?.litho?.__compactTable, "interval layer not compacted");
  assert.ok(p.layers?.geophys_pts?.__compactRows, "point survey not compacted");
  assert.ok(p.generatedSurfaces?.[0]?.compactMesh, "mesh not compacted");
  assert.ok(p.voxelModels?.[0]?.compactCells, "voxel model not compacted");
  if (PROJECT_VERSION >= 19) assert.ok(p.surfaceSamples?.__compactTable, "surface samples not compacted"); // #1073
  if (PROJECT_VERSION >= 30) assert.ok(p.survey?.__compactTable, "survey not compacted"); // #3423
  assert.deepEqual({ saved: sha(saved), loaded: sha(loaded) }, PINNED[PROJECT_VERSION], "the project file's encoding changed: bump PROJECT_VERSION and pin the new hashes");
});

// TASKS.csv #660 — estimated / geoML / imported voxel models are written as columns too, and come back the same
test("#660 every voxel model is compacted and round-trips (numbers and text support classes)", async () => {
  const { compactVoxelModels, expandVoxelModels } = await import("../src/lib/projectFields.js");
  const cls = ["measured", "inferred", "extrapolated"];
  const cells = Array.from({ length: 500 }, (_, i) => ({ x: 450000 + i * 10, y: 6200000 + (i % 7) * 10, z: 900 - i, dx: 10, dy: 10, dz: 10, value: 0.25 * (i % 9), nSamples: i % 17, nHoles: 1 + (i % 4), support: cls[i % 3], supportIndex: (i % 10) / 10, nearestSampleM: i * 0.5 }));
  const m = { id: "v1", name: "Cu IDW", source: "estimate-idw2", cells, min: 0, max: 2 };
  const [c] = compactVoxelModels([m]);
  assert.ok(c.compactCells && !c.cells, "written as columns");
  assert.deepEqual(c.compactCells.keys, Object.keys(cells[0]));
  assert.ok(JSON.stringify(c).length < JSON.stringify(m).length / 2, `${JSON.stringify(c).length} vs ${JSON.stringify(m).length}`);
  const [back] = expandVoxelModels([JSON.parse(JSON.stringify(c))]);
  assert.equal(back.cells.length, 500);
  back.cells.forEach((b, i) => {
    const a = cells[i];
    for (const k of Object.keys(a)) {
      if (typeof a[k] === "string" || k === "value") assert.equal(b[k], a[k]); // the value is exact
      else assert.ok(Math.abs(b[k] - a[k]) <= 1e-6 * Math.max(1, Math.abs(a[k])) + 1e-3, `${k} ${b[k]} vs ${a[k]}`);
    }
    assert.equal(Object.keys(b).length, Object.keys(a).length);
  });
  // TASKS.csv #3257 — cells whose keys differ are compacted too (an optional key is a column with a presence bitset) and come back
  // exactly; a cell holding something that is not a number, text, true / false or null, or a key with values of two kinds, is saved as it was
  const mixed = { id: "v2", source: "csv", cells: [{ x: 1, y: 1, z: 1, value: 1 }, { x: 2, y: 2, z: 2 }] };
  const mc = compactVoxelModels([mixed])[0];
  assert.ok(mc.compactCells && !mc.cells);
  assert.deepEqual(expandVoxelModels([JSON.parse(JSON.stringify(mc))])[0].cells, mixed.cells);
  const twoKinds = { id: "v4", source: "csv", cells: [{ x: 1, y: 1, z: 1, value: 1 }, { x: 2, y: 2, z: 2, value: "high" }] };
  assert.equal(compactVoxelModels([twoKinds])[0], twoKinds);
  const obj = { id: "v3", source: "geoml", cells: [{ x: 1, y: 1, z: 1, value: 1, extra: { a: 1 } }] };
  assert.equal(compactVoxelModels([obj])[0], obj);
  // a v12 simpeg file (no keys) still expands with the old eight columns
  const old = compactVoxelModels([{ id: "s", source: "simpeg", cells: [{ x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: 5, support: 0.5 }] }])[0];
  const legacy = { ...old, compactCells: { n: old.compactCells.n, cols: old.compactCells.cols } };
  assert.deepEqual(expandVoxelModels([legacy])[0].cells[0], { x: 1, y: 2, z: 3, dx: 1, dy: 1, dz: 1, value: 5, support: 0.5 });
});

// TASKS.csv #1262 — wrong-shaped fields are dropped, named, and never crash the view
test("#1262 a field of the wrong type is replaced by its empty value and named", () => {
  const dropped = [];
  const f = fieldsFromPayload({ version: 20, collars: {}, layers: 5, layoutPages: "x", assayElements: "Au", rasters: [], terrain: "no", project: { epsg: 26910, crsSet: true } }, null, dropped);
  assert.deepEqual(dropped.sort(), ["assayElements", "collars", "layers", "layoutPages"]);
  assert.deepEqual(f.collars, []);
  assert.deepEqual(f.layers, EMPTY_LAYERS);
  assert.equal(f.layoutPages.length, 1);
  assert.equal(f.project.epsg, 26910);
  assert.ok(fieldShapeOk({ __compactTable: 1, n: 0, cols: {} }, []), "a compact table stands for a list");
  assert.ok(fieldShapeOk(undefined, []) && fieldShapeOk(null, {}));
  assert.ok(!fieldShapeOk([], {}) && !fieldShapeOk("x", []) && !fieldShapeOk(3, "continuous"));
  const ok = [];
  fieldsFromPayload({ version: 20, collars: [{ hole_id: "A" }] }, null, ok);
  assert.deepEqual(ok, []);
});
