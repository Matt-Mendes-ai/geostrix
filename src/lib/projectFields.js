// TASKS.csv #448 — the project file's fields, in ONE table. store.jsx used to hand-copy the field list into
// ~9 places (save bundle, load, New, autosave x2, undo snapshot, undo restore, the unsaved-change watcher and
// five useCallback dependency arrays); fields fell out of some of them (#343 New kept 7 fields of the old
// project, #462 edits outside undo were never marked unsaved). Everything below is generated from FIELDS, and
// it is plain JS so test/projectFields.test.mjs can exercise save -> load -> New without React.
//
// Each field:
//   empty()        value for a New project, and the fallback when an older file lacks the key
//   track          "undo"  — undoable, and marks the project unsaved (reference-compared on every change)
//                  "dirty" — not undoable (large: models, rasters...) but still marks the project unsaved
//                  "view"  — saved for convenience; changing it is not an edit (camera, legend styling...)
//   save(v)        optional: compact form written to the file / autosave
//   load(data)     optional: read the value from a payload (default: data[key] || empty())
import { f32ToB64, b64ToF32, f64ToB64, b64ToF64 } from "./base64.js"; // TASKS.csv #3159: not inversion.js, which put the inversion helpers in startup
import { bytesToB64, b64ToBytes } from "./base64.js"; // TASKS.csv #1114
import { migrateCollarFields } from "./collarFieldMigrate.js"; // TASKS.csv #5219

// TASKS.csv #796 — a High / Very high detail terrain (up to 1025 x 1025 nodes) as JSON numbers is ~10 MB of text;
// as Float32 base64 it is 5.6 MB and exact to Float32 (~0.1 mm at 1,000 m). Grids up to the Standard 200 x 200 keep
// the plain array, so those files stay as they were.
const TERRAIN_COMPACT_MIN = 201 * 201;
export function compactTerrain(t) {
  if (t && ArrayBuffer.isView(t.elevations) && t.elevations.length < TERRAIN_COMPACT_MIN) return { ...t, elevations: Array.from(t.elevations) }; // #5320 — JSON writes a typed array as an object
  if (!t || !t.elevations || t.elevations.length < TERRAIN_COMPACT_MIN) return t;
  const { elevations, ...rest } = t;
  return { ...rest, elevationsF32: f32ToB64(elevations) };
}
export function expandTerrain(t) {
  // #5320 — repair a file saved with its elevations as {"0":…}: integer keys, so the values come in order
  if (t?.elevations && typeof t.elevations === "object" && !Array.isArray(t.elevations) && !ArrayBuffer.isView(t.elevations)) return { ...t, elevations: Object.values(t.elevations) };
  if (!t || !t.elevationsF32) return t ?? null;
  const { elevationsF32, ...rest } = t;
  return { ...rest, elevations: Array.from(b64ToF32(elevationsF32)) };
}
import { compactLayers, expandLayers } from "./compactRows.js"; // TASKS.csv #374
import { compactTable, compactTableSliced /* #3104 */, expandTable, expandTableSliced, budgetPause /* #3423 */, nextTask /* #6086 */, compactIntervalLayers, expandIntervalLayers, compactCustomLayers, expandCustomLayers } from "./compactTable.js"; // TASKS.csv #555; custom layers: #2334
import { compactSurfaces, expandSurfaces } from "./compactSurfaces.js"; // TASKS.csv #483
import { ownIds } from "./freshId.js"; // TASKS.csv #6143
import { layerWith, layerRowCount, rowsRefOf } from "./tableFields.js"; // TASKS.csv #5718
import { isTable, rowsOf, tableOps } from "./rowTable.js"; // TASKS.csv #3424 — the light half: a Table's save and decode go through tableOps (filled
// by ./rowTableBuild.js when it loads; a Table exists only once it has), and the sliced decode imports it on demand (startup size)
// TASKS.csv #3424 ((A) step 1, the store adapter) — the fields the store may hold as a Table (lib/rowTable.js): "assays", "survey",
// "customLayers" (a layer's rows). A field in this set opens, restores and switches tab as a Table decoded from the file's columns (no rows
// built); every other field, and every field while the set is empty (the default), loads rows exactly as before. A field goes in once its
// open-time readers no longer force rows (they would build them all in one task: side-notes s5/3424.txt). Saving a Table writes the same
// text as saving its rows (compactFromTable), whatever the set holds.
export const TABLE_FIELDS = new Set();
const tableSave = (v) => (isTable(v) ? tableOps.compactFromTable(v) : compactTable(v));
const loadTableField = (key, stored) => (isTable(stored) ? stored : TABLE_FIELDS.has(key) && stored?.__compactTable && tableOps.tableFromCompact ? tableOps.tableFromCompact(stored) : expandTable(stored)) || [];
const customLayersSave = (list) => compactCustomLayers(Array.isArray(list) && list.some((l) => isTable(l?.rows))
  ? list.map((l) => (isTable(l?.rows) ? { ...l, rows: tableOps.compactFromTable(l.rows) } : l)) : list);
const customLayersLoad = (list) => (TABLE_FIELDS.has("customLayers") && tableOps.tableFromCompact && Array.isArray(list) && list.some((l) => l?.rows?.__compactTable)
  ? list.map((l) => (l?.rows?.__compactTable ? { ...l, rows: tableOps.tableFromCompact(l.rows) } : l)) : expandCustomLayers(list));
import { DEFAULT_DESURVEY_METHOD, normalizeDesurveyMethod } from "./desurvey.js";
import { surveysFromFile } from "./geophysSurveys.js"; // TASKS.csv #4134
import { poolLayoutImages, expandLayoutImages } from "./layoutImagePool.js"; // TASKS.csv #1631
import { migrateInterceptIds, migrateInterceptSets } from "./interceptKey.js"; // TASKS.csv #5177
import { settleShells } from "./shellVolume.js"; // TASKS.csv #5725
import { modelsOnce } from "./repeatedBlocks.js"; // TASKS.csv #5766
import { emptyStack, stackFromFile, stackIsEmpty } from "./stratStack.js";
import { emptyGuide, guideFromFile, guideIsEmpty } from "./modelGuide.js"; // TASKS.csv #4032 // TASKS.csv #4025

// v6 adds terrain + layerGroups (TASKS.csv #77/#81 SRTM terrain, #76 named layer groups) — v5 and
// older files still open fine, terrain falls back to null (no terrain surface) and layerGroups to [].
// v7 (TASKS.csv #514) — the format changed several times while still writing 6, so an older GeoStrix opened
// newer files with no warning (#342's guard compares this number) and silently dropped or misread data:
// compact point-survey layers (#374), compact voxel models (#321), compact generated surfaces (#483), and new
// fields (lithoGroups #176, geophysSurveys #451, crmCertificates #400, mapLayers #316, surfaceStructures
// #317, fieldStructuralRefs, dcipLines #322...). Older files still open here unchanged.
// RULE: any change to FIELDS (a key added / removed, or a field's save/load encoding) bumps this number —
// test/projectFields.test.mjs freezes the format fingerprint and fails until it is bumped.
// v8 (TASKS.csv #599) adds modellingCodes (per-interval modelling codes, the code list, correlation ties).
// v9 (TASKS.csv #503) adds alterationBoxes (the user's least-altered box limits + litho code -> protolith map).
// v10 (TASKS.csv #555) stores assays and interval layers of 2,000+ rows as exact columns (compactTable.js).
// v12 (TASKS.csv #650) adds structuralTrends (named trends + which trend each model uses).
// v13 (TASKS.csv #660) compacts estimated / geoML / imported voxel models too (compactCells.keys names the columns).
// v14 (TASKS.csv #796) stores a terrain bigger than the Standard 200 x 200 as Float32 base64 (terrain.elevationsF32).
// v15 (TASKS.csv #811) adds explicitSurfaces (hand-picked surfaces: picks + settings; the mesh is a generated surface).
// v16 (TASKS.csv #841) adds geochemThresholds (the anomaly threshold rule chosen per surface element, with its values).
// v17 (TASKS.csv #842) adds surfaceQc (QC records of surface programs: lab checks and program inserts, certificates,
// and the program's QC settings).
// v18 (TASKS.csv #1003) adds evidenceOverlay (the Evidence overlay pane's recipe: evidence sources and memberships, operator,
// training points; values are recomputed from the sources), so a targeting score can be re-run and audited after reopening.
// v21 (TASKS.csv #1342) adds designLines (Mine Design linework: a start and segments; the geometry is recomputed from them).
// v23 (TASKS.csv #1876) adds designStrings (free 3D polylines / polygons: { id, name, color, closed, visible, vertices: [[E, N, Z]] }).
// v22 (TASKS.csv #1631) writes Layout pages and templates with each repeated image once ({ __layoutImages, images, items }).
// v25 (TASKS.csv #2334) stores a custom layer's rows as exact columns (compactTable.js) from 2,000 rows, as assays are.
// v24 (TASKS.csv #1963) adds dbImports: what each database import pulled (profile name, schema, table) and the dialog's choices, so
// "Reload from database" can pull the tables again. No host, login or password: those stay on the computer (#1081, #621).
// v30 (TASKS.csv #3423, #2206 Phase 1) stores the survey table as exact columns (compactTable.js) from 2,000 rows, as assays are: 3.05 -> 1.09 MB
// for 52,720 stations (10,544 holes). Older files (rows) open unchanged: expandTable passes rows through.
// v31 (TASKS.csv #4025) adds stratStack: the Strat. stack's units (youngest first) and its unconformity marks. An older file opens with an empty stack, as before.
// v32 (TASKS.csv #4030) adds the stack's relation (Conformable / Erode), its faults and what each fault offsets to stratStack. A v31 file opens with Conformable and no faults.
// v33 (TASKS.csv #4032) adds modelGuide (view): the guided modelling guide's route, skipped steps and the step it was on. An older file opens with an empty guide.
// v35 (TASKS.csv #5301) adds interpretations: named interpretations of the same holes (lib/interpretations.js). Absent until the first Duplicate, so an older
// project opens and saves as before.
export const PROJECT_VERSION = 36; // #5326: point values exact (dec / cols64). Was 35; // #5301: interpretations. Was 34; // #4682: point fiducials as Float64 (fid64) where Float32 would change them. Was 33; // #4032: modelGuide. Was 32; // #4030: stratStack.relation / faults / faultOffsets. Was 31; // #4025: stratStack (the Strat. stack's units and unconformity marks). Was 30; // #3423: the survey as columns. Was 29; // #3257: voxel models' optional cell keys as columns (has / nul bitsets, bool columns). Was 28; // #2493: project.importLeftOut (the rows each import left out of a built-in layer). Was 27; // #2163: codeDictionary. Was 26; // #2691 / #2661: project.localGrid.rlOffset / northDeg. Was 25; // #2334: custom layers of 2,000+ rows as exact columns. Was 24; // #1963: dbImports. Was 23; // #1876: designStrings. Was 22 // #1631: layout image pool. Was 21 // #1342: designLines. Was 20 // #1081: no dbConnections (per computer now). Was 19 // #1073: surface samples may be stored as exact columns. Was 18 // #1003: evidenceOverlay. Was 17 // #842: surfaceQc. Was 16 // #841: geochemThresholds. Was 15 // #811: explicitSurfaces. Was 14 // #796: big terrain grids as elevationsF32. Was 13 // #660: every voxel model may be compacted (compactCells.keys). Was 12 // #650: structuralTrends. Was 11 // #630: sectionImages. Was 10 // #555: assays and big interval layers may be stored as exact columns ({ __compactTable })

export const EMPTY_LAYERS = { litho: [], alt: [], vein: [], geotech: [], mnlgy: [], magsusc: [], structure: [], litho_gc: [], alt_gc: [], geophys_pts: [] };

// TASKS.csv #68 — the Layout page's starter elements (a new project's single page). Page content lives in the
// store, not in LayoutModule's own state: LayoutModule unmounts on every tab trip (including the one its own
// "Add viewport"/"Refresh" force), which used to reset a real layout to this starter set.
export const DEFAULT_LAYOUT_ELEMENTS = [
  { id: "title", type: "title", x: 40, y: 30, text: "{project}", w: 400 }, // #1489 — was "Untitled Section" on every page, plan or section
  { id: "north", type: "north", x: 1000, y: 40 },
  { id: "scale", type: "scale", x: 40, y: 681, meters: 100 }, // #3657 — above the credit, inside the 10 mm margin (lib/layoutCredits.js starterLayout)
  // TASKS.csv #3527 — the data owner's credit (and the terrain / imagery credits the licences ask for) print on every new page by default: {credits}
  // is empty on a project with none, so nothing shows
  { id: "credits", type: "text", x: 40, y: 739, w: 1043, fontSize: 11, text: "{credits}" },
  // TASKS.csv #1224 — no stock legend here: "Lithology / Alteration / Fault" in made-up colours printed on figures of projects that have other units
];

// TASKS.csv #321 (database review) — a SimPEG model can hold tens of thousands of cells, and voxel models
// are written into every save AND every 60 s autosave. As cell objects ({x,y,z,dx,dy,dz,value,support})
// that is ~70-100 bytes of JSON per cell; as Float32 base64 columns it is ~4 bytes per value. The compact form
// is cached per model object, so the repeated snapshot/dirty-check calls re-encode nothing.
// TASKS.csv #660 — every source now, not only "simpeg": estimated and geoML block models (up to millions of cells)
// were written raw, 98-132 MB and 2-6.5 s of frozen UI per autosave at 1M blocks. A model is compacted when every
// cell has the same keys and each key is a number in every cell (a Float32 column) or a string in every cell (a
// dictionary + index column, e.g. the support class); anything else is saved as it was. `keys` lists the columns
// (a file without it is a v12-or-older simpeg model: COMPACT_KEYS).
const COMPACT_KEYS = ["x", "y", "z", "dx", "dy", "dz", "value", "support"];
// #660 — the modelled value itself is kept exact (Float64): Float32 brought a 0.7 g/t block back as 0.699999988 and
// every later export would print that. Geometry and the support figures stay Float32.
const compactCache = new WeakMap();
// TASKS.csv #4685 — a whole number Float32 would change (a block id above 16,777,216): its column is Float64, which every reader since #660 takes
const numberCol = (values, exact) => (exact || values.some((v) => v % 1 === 0 && Math.fround(v) !== v) ? { f64: true, b64: f64ToB64(values) } : { b64: f32ToB64(values) });
// TASKS.csv #3257 (Galore Creek review; a regression of #660) — the keys of EVERY cell, not the first one's: an estimate's optional fields
// (#2417 'beyond' on the blocks above / below their samples, #2596 nearUnsampled, #2721 fromLog, #1617 holeShare, #709 kv, #3014 domain)
// are set on some cells only, so the model was refused and written raw: three 40,770-cell models made a 37 MB file. A key some cells lack
// gets a presence bitset (`has`), a null value a null bitset (`nul`), a boolean a 0 / 1 column (`bool`); a key whose values are of
// different kinds (a number in one cell, text in another) still leaves the model raw. Models whose cells share their keys are written
// exactly as before.
function cellColumns(cells) {
  if (!cells.length) return null;
  const keys = [], kind = {}, count = {}, nulls = {};
  for (const c of cells) {
    for (const k in c) {
      const v = c[k];
      if (v === undefined) continue; // JSON drops it: absent
      if (!(k in count)) { keys.push(k); count[k] = 0; nulls[k] = 0; kind[k] = null; }
      count[k]++;
      if (v === null) { nulls[k]++; continue; }
      const t = typeof v === "number" ? "n" : typeof v === "string" ? "s" : typeof v === "boolean" ? "b" : null;
      if (!t || (kind[k] && kind[k] !== t)) return null;
      kind[k] = t;
    }
  }
  if (!keys.length) return null;
  for (const k of keys) if (!kind[k]) kind[k] = "n"; // only nulls: a column of nulls
  const optional = {}, nullable = {};
  for (const k of keys) { optional[k] = count[k] < cells.length; nullable[k] = nulls[k] > 0; }
  return { keys, kind, optional, nullable };
}
// a bitset (bit i of byte i >> 3) as base64, and back
const bitsToB64 = (n, on) => { const b = new Uint8Array((n + 7) >> 3); for (let i = 0; i < n; i++) if (on(i)) b[i >> 3] |= 1 << (i & 7); return bytesToB64(b); };
const bitOf = (bytes, i) => (bytes[i >> 3] >> (i & 7)) & 1;
export function compactVoxelModels(list) {
  return (list || []).map((m) => {
    if (!Array.isArray(m.cells) || !m.cells.length) return m;
    let c = compactCache.get(m);
    if (!c) {
      const { cells, ...rest } = m;
      const shape = cellColumns(cells);
      if (!shape) { compactCache.set(m, m); return m; }
      const cols = {};
      shape.keys.forEach((k) => {
        // #3257 — where the key is: absent cells (`has`) and null values (`nul`) as bitsets; their slot in the column holds 0
        const marks = { ...(shape.optional[k] ? { has: bitsToB64(cells.length, (i) => cells[i][k] !== undefined) } : {}), ...(shape.nullable[k] ? { nul: bitsToB64(cells.length, (i) => cells[i][k] === null) } : {}) };
        const at0 = (cell) => (cell[k] === undefined || cell[k] === null ? undefined : cell[k]);
        if (shape.kind[k] === "s") {
          const dict = [], at = new Map();
          // an absent or null cell points at a null entry: an older GeoStrix (no `has` / `nul`) then reads null, not the first word ('above')
          const idx = cells.map((cell) => { const x = at0(cell); const key = x === undefined ? null : x; let v = at.get(key); if (v === undefined) { v = dict.length; dict.push(key); at.set(key, v); } return v; });
          cols[k] = { dict, b64: f32ToB64(idx), ...marks };
          return;
        }
        if (shape.kind[k] === "b") { cols[k] = { bool: true, base: 0, b64: f32ToB64(cells.map((cell) => (at0(cell) ? 1 : 0))), ...marks }; return; } // #3257
        // #3257 — a number every cell has, the same in every cell (an estimate's dx / dy / dz): its one value, no column
        if (!marks.has && !marks.nul && k !== "value" && cells.every((cell) => cell[k] === cells[0][k])) { cols[k] = { base: cells[0][k], same: true }; return; }
        if (marks.has || marks.nul) { // #3257 — a number some cells lack (holeShare, fromLog, kv ... a block's value): absent / null as NaN under the
          // marks, so an older GeoStrix (no bitsets) reads a missing number, not 0 (a block with no estimate is not 0 % Cu)
          const base = 0;
          cols[k] = { base, ...numberCol(cells.map((cell) => at0(cell) ?? NaN), k === "value"), ...marks };
          return;
        }
        // Coordinates as offsets from the first cell: Float32 would lose ~0.5 m at UTM northings (~6.2e6).
        // TASKS.csv #985 — the other columns are Float32: exact for sizes, counts and support up to 2^24 (16.7 M); larger whole numbers, #4685.
        const base = k === "x" || k === "y" || k === "z" ? cells[0][k] : 0;
        cols[k] = { base, ...numberCol(cells.map((cell) => cell[k] - base), k === "value") };
      });
      c = { ...rest, compactCells: { n: cells.length, keys: shape.keys, cols } };
      compactCache.set(m, c);
    }
    return c;
  });
}
export function expandVoxelModels(list) {
  return (list || []).map((m) => {
    if (!m.compactCells) return m;
    const { compactCells, ...rest } = m;
    const keys = compactCells.keys || COMPACT_KEYS;
    const get = {};
    const has = {}, nul = {}; // #3257
    const plain = {}; // #5766: the columns of numbers every block has, read without a call a value
    keys.forEach((k) => {
      const c = compactCells.cols[k];
      if (c.same) { get[k] = () => c.base; plain[k] = { arr: null, base: c.base }; return; } // #3257 — one value for every cell
      const arr = (c.f64 ? b64ToF64 : b64ToF32)(c.b64);
      get[k] = c.dict ? (i) => c.dict[arr[i]] : c.bool ? (i) => arr[i] === 1 : (i) => arr[i] + c.base;
      if (c.has) has[k] = b64ToBytes(c.has);
      if (c.nul) nul[k] = b64ToBytes(c.nul);
      if (!c.dict && !c.bool && !c.has && !c.nul) plain[k] = { arr, base: c.base };
    });
    const cols = keys.map((k) => plain[k]);
    const cells = Array.from({ length: compactCells.n }, (_, i) => {
      const cell = {};
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j], p = cols[j];
        if (p) { cell[k] = p.arr ? p.arr[i] + p.base : p.base; continue; }
        if (has[k] && !bitOf(has[k], i)) continue; // #3257 — this cell had no such key
        cell[k] = nul[k] && bitOf(nul[k], i) ? null : get[k](i);
      }
      return cell;
    });
    return { ...rest, cells };
  });
}

const newPageId = () => `page_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
const list = () => [];
const map = () => ({});

// Order is the order keys are written to the file (cosmetic only).
  // TASKS.csv #4266 — a frame saved while its picture was being drawn (an autosave taken at a crash) opened as 'Rendering…' for good, its buttons
  // disabled: no capture is outstanding in a project just opened
export const settleRefreshing = (pages) => (Array.isArray(pages) ? pages.map((p) => (p?.elements?.some((el) => el?.refreshing) ? { ...p, elements: p.elements.map((el) => (el?.refreshing ? { ...el, refreshing: false } : el)) } : p)) : pages);

export const FIELDS = [
  // `project` holds name / EPSG / desurvey method (#135: a project setting, so it travels with the file). Its
  // name comes from the file name when there is one (#199), so load() takes the display name too. Its own
  // edits mark the project unsaved through extraDirtyValues (every setting, #4681 — a rename is not).
  { key: "project", track: "view",
    // TASKS.csv #615 — crsSet: did the USER choose the CRS? A new project still carries a number (97 call sites read
    // project.epsg), but 3156 is only a placeholder until crsSet: the status bar says "CRS not set" and imports /
    // online fetches ask. A file saved before #615 counts as chosen unless it holds the old silent default.
    empty: () => ({ name: "Untitled project", epsg: 3156, crsSet: false, desurveyMethod: DEFAULT_DESURVEY_METHOD, veinCodes: { rule: 2 } /* #6014: lib/veinCodes.js; a file without it keeps the rule it was made with */ }), // 3156 = NAD83 UTM 9N (placeholder)
    load: (data, name) => {
      const p = data.project || { epsg: 3156 };
      return { ...p, crsSet: p.crsSet ?? (p.epsg != null && Number(p.epsg) !== 3156), name: name || p.name || "Untitled project" };
    } },
  { key: "collars", track: "undo", empty: list },
  { key: "survey", track: "undo", empty: list, save: tableSave /* #3424 */, load: (data) => loadTableField("survey", data.survey), tables: (v) => [v] /* #3104 */ }, // TASKS.csv #3423 — exact columns from 2,000 rows, as assays
  { key: "layers", track: "undo", empty: () => ({ ...EMPTY_LAYERS }),
    save: (l) => compactIntervalLayers(compactLayers(l)), load: (data) => ({ ...EMPTY_LAYERS, ...(expandIntervalLayers(expandLayers(data.layers)) || {}) }),
    tables: (l) => Object.entries(l || {}).filter(([k, v]) => k !== "geophys_pts" && Array.isArray(v)).map(([, v]) => v) /* #3104 — the interval tables compactIntervalLayers encodes */ }, // #374 point surveys (Float32); #555 big interval layers (exact columns)
  { key: "assays", track: "undo", empty: list, save: tableSave /* #3424 */, load: (data) => loadTableField("assays", data.assays), tables: (v) => [v] /* #3104 */ }, // #555 — exact columns from 2,000 rows
  { key: "assayElements", track: "undo", empty: list },
  { key: "customLayers", track: "undo", empty: list, save: customLayersSave /* #3424 */, load: (data) => customLayersLoad(data.customLayers) || [], tables: (v) => (Array.isArray(v) ? v.map((l) => l?.rows) : []) /* #3104 */ }, // #2334 — a layer of 2,000+ rows as exact columns
  // Older project files (version < 2) won't have this — null, and ViewerModule falls back to its defaults.
  { key: "viewerUiState", track: "view", empty: () => null },
  { key: "themes", track: "dirty", empty: list },
  // TASKS.csv #220 — rasters/terrain are not undo-tracked: large enough that keeping them in the undo
  // snapshot cost ~49 ms per compare with one 4 MB raster. #462: they still mark the project unsaved.
  { key: "rasters", track: "dirty", empty: list },
  { key: "boundaries", track: "undo", empty: list },
  // TASKS.csv #2769 (#2630 (4)) — undoable: an interpretation line added, removed or restored (InterpretPane) is a map-layer edit, and Ctrl+Z
  // did not take it back. The undo watcher compares by reference since #432, so a large imported layer costs nothing per edit; the stack
  // holds references to the earlier arrays (unchanged layers are shared).
  { key: "mapLayers", track: "undo", empty: list }, // TASKS.csv #316
  { key: "sectionImages", track: "dirty", empty: list }, // TASKS.csv #630 — georeferenced vertical (cross-section) images
  { key: "surfaceStructures", track: "dirty", empty: list }, // TASKS.csv #317
  { key: "fieldStructuralRefs", track: "dirty", empty: list },
  { key: "lithoGroups", track: "dirty", empty: list }, // TASKS.csv #176 — a grouping belongs to the project it was built for
  { key: "codeDictionary", track: "undo", empty: map }, // TASKS.csv #2163 — what each logging code means in this project: { [layerKey]: { [code, case-folded]: { code, desc, source } } }
  { key: "geophysSurveys", track: "dirty", empty: map }, // TASKS.csv #451 — older files: every survey unlabelled
  { key: "crmCertificates", track: "dirty", empty: map }, // TASKS.csv #400
  { key: "dcipLines", track: "dirty", empty: list },
  // TASKS.csv #599 — per-interval modelling codes + the code list (role, pile order) + correlation ties.
  // Undo-tracked: assigning and connecting intervals are hand edits, small, and easy to get wrong.
  // TASKS.csv #503 — the AI / CCPI least-altered boxes per protolith (provisional defaults until edited) and
  // the logged-code -> protolith map; null = never edited (the app then uses the provisional defaults).
  { key: "alterationBoxes", track: "dirty", empty: () => null, load: (data) => data.alterationBoxes ?? null },
  { key: "modellingCodes", track: "undo", empty: () => ({ codes: [], assign: {}, ties: [] }),
    load: (data) => ({ codes: [], assign: {}, ties: [], ...(data.modellingCodes || {}) }) }, // TASKS.csv #322 — DC/IP line data (+ last section) kept with the project
  // TASKS.csv #650 — named structural trends ({ id, name, dip, dipAzimuth, pitch, ratios }, lib/trend.js) and which one
  // each model uses: use = { implicit, alteration, gradeShell, estimation, geoml } -> trend id | undefined (none)
  { key: "structuralTrends", track: "undo", empty: () => ({ trends: [], use: {} }),
    load: (data) => ({ trends: [], use: {}, ...(data.structuralTrends || {}) }) },
  { key: "stratStack", track: "undo", empty: emptyStack, load: (data) => stackFromFile(data.stratStack), isEmpty: stackIsEmpty }, // TASKS.csv #4025 — the Strat. stack (lib/stratStack.js); #4030: its relation and faults
  // TASKS.csv #5301 — null, or { active, list } (lib/interpretations.js, read there on use). Not written while null, so a project without them is unchanged
  { key: "interpretations", track: "undo", empty: () => null, save: (v) => v || undefined, load: (d) => (d.interpretations?.list?.[1] ? d.interpretations : null) },
  { key: "modelGuide", track: "view", empty: emptyGuide, load: (data) => guideFromFile(data.modelGuide), isEmpty: guideIsEmpty }, // TASKS.csv #4032 — the guided modelling guide's place: route, skipped steps, the step it was on (lib/modelGuide.js)
  // TASKS.csv #811 — explicit surfaces: [{ id, name, color, picks: [{ id, x, y, z, hole_id?, md?, src }], margin, resolution,
  // cutAtTerrain, surfaceId }] (world coordinates). The mesh itself is a generated surface (surfaceId), saved with those.
  { key: "explicitSurfaces", track: "undo", empty: list },
  { key: "omfObjects", track: "undo", empty: list },
  { key: "terrain", track: "dirty", empty: () => null, save: compactTerrain, load: (data) => expandTerrain(data.terrain) }, // TASKS.csv #796
  // Geophysics point-cloud legend (pre-#122 files have none): display preferences.
  { key: "geophysPtsStops", track: "view", empty: list },
  { key: "geophysPtsColorMode", track: "view", empty: () => "continuous" },
  { key: "geophysPtsMin", track: "view", empty: () => null, load: (data) => data.geophysPtsMin ?? null },
  { key: "geophysPtsMax", track: "view", empty: () => null, load: (data) => data.geophysPtsMax ?? null },
  { key: "voxelModels", track: "dirty", empty: list,
    save: compactVoxelModels, load: (data) => expandVoxelModels(data.voxelModels || []) }, // TASKS.csv #321 — SimPEG models stored compact
  { key: "layerGroups", track: "undo", empty: list },
  // TASKS.csv #69 — multi-page layout. Files saved before #69 only had one flat `layoutElements` array: it is
  // wrapped as "Page 1" rather than lost. New starts with a single fresh page (not just the active page
  // cleared, which would leave the old project's other pages behind). #463: undo tracks the whole pages list.
  { key: "layoutPages", track: "undo",
    empty: () => [{ id: newPageId(), name: "Page 1", elements: DEFAULT_LAYOUT_ELEMENTS }],
    save: poolLayoutImages, // #1631 — a repeated image (atlas pages, page copies) written once
    load: (data) => { const pages = settleRefreshing(expandLayoutImages(data.layoutPages)); return pages && pages.length ? pages : [{ id: newPageId(), name: "Page 1", elements: data.layoutElements || DEFAULT_LAYOUT_ELEMENTS }]; } },
  // Which page is showing: navigation, not an edit. Resolved against the pages actually loaded (see below).
  { key: "activeLayoutPageId", track: "view", empty: () => null },
  // Saved connection profiles — host/db/user only; DatabaseConnectModal strips the password before storing.
  // (dbConnections left the project file in TASKS.csv #1081: connection profiles are per computer, lib/dbProfiles.js)
  { key: "excludedIntercepts", track: "undo", empty: list },
  { key: "softIntercepts", track: "undo", empty: list },
  { key: "interceptSets", track: "undo", empty: list }, // TASKS.csv #52 (c)
  { key: "sections", track: "undo", empty: list },
  { key: "sectionGroups", track: "undo", empty: list },
  // TASKS.csv #3678 — sections along a bent line, apart from `sections` so that an older GeoStrix does not draw the chord between their ends.
  // Written only when there are some; `carried`: not part of the format number (0.2.36 keeps a field it does not know, #5327; a new number would drop it)
  { key: "bentSections", track: "undo", empty: list, save: (v) => (v?.length ? v : undefined), carried: true },
  // Saved layout templates round-trip through the project file like themes, so New resets them too.
  { key: "layoutTemplates", track: "dirty", empty: list, save: poolLayoutImages, load: (data) => expandLayoutImages(data.layoutTemplates) || [] }, // #1631
  { key: "plannedHoles", track: "undo", empty: list }, // TASKS.csv #188
  { key: "designLines", track: "undo", empty: list }, // TASKS.csv #1342
  { key: "designStrings", track: "undo", empty: list }, // TASKS.csv #1876
  // TASKS.csv #1073 (review #1016) — exact columns from 2,000 rows, like assays: 50k samples x 48 elements were 29 MB and
  // 1.8 s of JSON.stringify per autosave as one object per sample; columns are ~14 MB and cached per array
  { key: "surfaceSamples", track: "undo", empty: list, save: compactTable, load: (data) => expandTable(data.surfaceSamples) || [], tables: (v) => [v] /* #3104 */ }, // TASKS.csv #228
  { key: "surfaceElements", track: "undo", empty: list },
  { key: "geochemThresholds", track: "undo", empty: list }, // TASKS.csv #841
  { key: "surfaceQc", track: "undo", empty: () => null }, // TASKS.csv #842 — { records, certificates, settings } or null
  { key: "evidenceOverlay", track: "dirty", empty: () => null }, // TASKS.csv #1003 — { layers, operator, gamma, training } or null
  { key: "generatedSurfaces", track: "dirty", empty: list, // TASKS.csv #52
    save: compactSurfaces, load: (data) => ownIds(expandSurfaces(data.generatedSurfaces || [])) /* #6143 */ }, // #483 — large meshes stored compact
  { key: "modelDomains", track: "dirty", empty: list },
  { key: "dbImports", track: "dirty", empty: list }, // TASKS.csv #1963 — [{ id, target, dbSource: { profile, schema, table, limit }, fileName, choices, when }]
];

export const FIELD_KEYS = FIELDS.map((f) => f.key);
export const UNDO_KEYS = FIELDS.filter((f) => f.track === "undo").map((f) => f.key);
export const DIRTY_KEYS = FIELDS.filter((f) => f.track === "dirty").map((f) => f.key);

// The active page must be one of the pages actually present; otherwise the first.
const resolveActivePage = (pages, wanted) => (wanted && pages.some((p) => p.id === wanted) ? wanted : pages[0]?.id ?? null);

// Values for a brand-new project.
export function emptyFields() {
  const out = {};
  for (const f of FIELDS) out[f.key] = f.empty();
  out.activeLayoutPageId = resolveActivePage(out.layoutPages, null);
  return out;
}

// Live values from a saved / autosaved / stashed-tab payload. `name` (optional) is the real file or tab name.
// TASKS.csv #1262 — a stored value of the wrong shape (collars: {}, assayElements: 5, a string where a list belongs) is dropped
// for the field's empty value, and its key is pushed to `dropped`, instead of reaching every consumer as "x.find is not a
// function" on first render. checkProjectFile (#342) only looks at which keys exist. A compact table (#555) stands for a list.
export function fieldShapeOk(value, empty) {
  if (value == null) return true; // absent: the empty value is used anyway
  if (value === false) return false; // #4686 — a field whose stored counts do not hold (lib/storedCounts.js); none is a boolean
  if (Array.isArray(empty)) return Array.isArray(value) || isTable(value) /* #3424 */ || (typeof value === "object" && (!!value.__compactTable || !!value.__layoutImages)); // #1631
  if (empty && typeof empty === "object") return typeof value === "object" && !Array.isArray(value);
  if (empty == null) return true; // an optional field (terrain, a number range...): its own load() guards it
  return typeof empty === typeof value;
}
// TASKS.csv #5630 — a row that is not a record (a null in a damaged or foreign file) crashed whatever read its hole id on Restore: such rows are
// left out and counted, "collars (1)". -> { data (the same object when all rows are records), left }
const isRecord = (r) => !!r && typeof r === "object" && !Array.isArray(r);
export function recordsOnly(data) {
  const left = [...(data[Symbol.for("geostrix.leftOut")] ?? [])]; // #5634 — the spectra sets lib/storedCounts.js left out
  const rows = (v, name) => {
    if (!Array.isArray(v) || v.every(isRecord)) return v;
    const out = v.filter(isRecord);
    left.push(`${name} (${v.length - out.length})`);
    return out;
  };
  let out = data;
  const put = (k, v) => { if (v !== data[k]) out = { ...out, [k]: v }; };
  for (const k of ["collars", "survey", "assays", "surfaceSamples"]) put(k, rows(data[k], k));
  if (isRecord(data.layers)) {
    const layers = Object.entries(data.layers).map(([k, v]) => [k, rows(v, k)]);
    if (layers.some(([k, v]) => v !== data.layers[k])) put("layers", Object.fromEntries(layers));
  }
  if (Array.isArray(data.customLayers)) {
    const own = rows(data.customLayers, "customLayers").map((l) => { const r = rows(l.rows, l.name || l.id); return r === l.rows ? l : { ...l, rows: r }; });
    if (own.length !== data.customLayers.length || own.some((l, i) => l !== data.customLayers[i])) put("customLayers", own);
  }
  return { data: out, left };
}
const holeIdsOf = (data) => (Array.isArray(data?.collars) ? data.collars.map((c) => c?.hole_id).filter((h) => h != null) : []);
// TASKS.csv #5718 — custom layers saved twice under one id (the 3D View of v0.2.40 to v0.2.42 could write them so after an Undo): of two with
// the same name the fuller one is kept and the other is said as left out; another name under a used id is kept, under an id of its own
// TASKS.csv #5763 — an exact copy leaves nothing out: it goes to dropped.twice, and the file stays the tab's own
const layerText = (l) => JSON.stringify({ ...l, rows: rowsOf(rowsRefOf(l)) });
function oneOfEachId(list, dropped) {
  const out = [], at = new Map();
  for (const l of list) {
    const i = at.get(l.id);
    if (i === undefined) { at.set(l.id, out.push(l) - 1); continue; }
    if (out[i].name !== l.name) { let n = 2; while (at.has(`${l.id}_${n}`) || list.some((x) => x.id === `${l.id}_${n}`)) n++; at.set(`${l.id}_${n}`, out.push(layerWith(l, { id: `${l.id}_${n}` })) - 1); continue; }
    const [kept, left] = layerRowCount(l) > layerRowCount(out[i]) ? [l, out[i]] : [out[i], l];
    out[i] = kept;
    if (layerRowCount(kept) === layerRowCount(left) && layerText(kept) === layerText(left)) (dropped.twice ||= []).push(left.name || left.id);
    else dropped.push(`${left.name || left.id} (${layerRowCount(left)})`);
  }
  return out;
}
export function fieldsFromPayload(source, name, dropped = []) {
  const { data, left } = recordsOnly(source);
  dropped.push(...left); // #5630
  const out = {};
  for (const f of FIELDS) {
    const raw = data[f.key];
    if (!fieldShapeOk(raw, f.empty())) { dropped.push(f.key); out[f.key] = f.empty(); continue; }
    out[f.key] = f.load ? f.load(data, name) : raw || f.empty();
  }
  if (out.customLayers?.length) out.customLayers = oneOfEachId(out.customLayers, dropped); // #5718
  keepUnknown(data, out); // #5327
  // TASKS.csv #3678 — a bent section in another CRS than the project's: settled once the list is shown (lib/bentCrs.js)
  if (out.bentSections?.length) out.bentSections = out.bentSections.map((s) => (s?.epsg && out.project?.epsg && s.epsg !== out.project.epsg ? { ...s, crsCheck: true } : s));
  // TASKS.csv #5343 — a file saved after a Length change holds lines at their old l: repaired on open (the unsaved ones too)
  if (Array.isArray(out.sections)) {
    out.sections = out.sections.map(relinkSection);
    for (const s of out.sections) {
      const draft = out.project?.sectionDrafts?.[s?.id];
      if (draft) out.project = withSectionDraft(out.project, s.id, relinkDraft(draft, s));
    }
  }
  out.activeLayoutPageId = resolveActivePage(out.layoutPages, data.activeLayoutPageId);
  out.geophysSurveys = surveysFromFile(out.geophysSurveys); // TASKS.csv #4134 — a survey saved in "Eö" (Gzz) reads "E"; the file format is unchanged
  // TASKS.csv #5177 — an intercept id of a hole with a colon made before the hole part was escaped is read against the file's own collars (here, not in FIELDS: the format is unchanged)
  out.generatedSurfaces = settleShells(out.generatedSurfaces, out.voxelModels); // TASKS.csv #5725 — a range shell saved before it takes its blocks' volume
  out.voxelModels = modelsOnce(out.voxelModels, (list) => { dropped.repeated = list; }); // TASKS.csv #5766 — after the shells: their records were counted with the repeats
  out.collars = migrateCollarFields(out.collars); // TASKS.csv #5219 — a collar field saved on the collar before #5218 moves into attrs (the file format is unchanged)
  { const known = holeIdsOf(data); out.excludedIntercepts = migrateInterceptIds(out.excludedIntercepts, known); out.softIntercepts = migrateInterceptIds(out.softIntercepts, known); out.interceptSets = migrateInterceptSets(out.interceptSets, known); }
  return out;
}

// TASKS.csv #3423 (#2206 Phase 1) — the file's column tables (assays, survey, surface samples, the big interval layers, custom layers' rows)
// expanded into rows a slice at a time, before fieldsFromPayload: building 200,000 assay rows was one 1.4-1.9 s main-thread task of the open.
// -> a shallow copy of data with those tables as rows; fieldsFromPayload then finds rows (expandTable passes them through) and builds the
// same fields. The rows are expandTable's (same cache seeding, #3118).
// does the payload hold a column table that expandPayloadSliced would expand (a small project's tab switches at once, as before)
export const payloadHasTables = (data) => !!data && typeof data === "object" && (["assays", "survey", "surfaceSamples"].some((k) => data[k]?.__compactTable)
  || Object.values(data.layers || {}).some((v) => v?.__compactTable) || (Array.isArray(data.customLayers) && data.customLayers.some((l) => l?.rows?.__compactTable)));
export async function expandPayloadSliced(data, pause = budgetPause()) {
  if (!data || typeof data !== "object") return data;
  const out = { ...data };
  // #3424 — a field in TABLE_FIELDS is decoded into a Table (a column per step) instead of rows; the decoder loads only then
  const wantsTable = (["assays", "survey"].some((k) => TABLE_FIELDS.has(k) && out[k]?.__compactTable)) || (TABLE_FIELDS.has("customLayers") && Array.isArray(out.customLayers) && out.customLayers.some((l) => l?.rows?.__compactTable));
  const { tableFromCompactSliced } = wantsTable ? await import("./rowTableBuild.js") : {};
  for (const k of ["assays", "survey", "surfaceSamples"]) if (out[k]?.__compactTable) out[k] = TABLE_FIELDS.has(k) ? await tableFromCompactSliced(out[k], pause) : await expandTableSliced(out[k], pause);
  if (out.layers && typeof out.layers === "object") {
    let layers = out.layers;
    for (const [k, v] of Object.entries(out.layers)) if (v?.__compactTable) { if (layers === out.layers) layers = { ...out.layers }; layers[k] = await expandTableSliced(v, pause); }
    out.layers = layers;
  }
  if (Array.isArray(out.customLayers) && out.customLayers.some((l) => l?.rows?.__compactTable)) {
    const list = [];
    const asTable = TABLE_FIELDS.has("customLayers"); // #3424
    for (const l of out.customLayers) list.push(l?.rows?.__compactTable ? { ...l, rows: asTable ? await tableFromCompactSliced(l.rows, pause) : await expandTableSliced(l.rows, pause) } : l);
    out.customLayers = list;
  }
  return out;
}

// The file / autosave / stashed-tab payload from live values (only the fields in FIELDS are written).
export function payloadFromFields(live) {
  const out = { version: PROJECT_VERSION };
  for (const f of FIELDS) { const v = savedValue(live, f.key); out[f.key] = f.save ? f.save(v) : v; }
  return { ...out, ...live.project?.keptFields, savedBy: savedBy(live) };
}

// TASKS.csv #5327 — a top-level field of a CURRENT file that this build does not know rides on `project` (so it follows the project through tabs, renames and the autosave) and is written back where
// it was. Older files are left to their own migrations, and the autosave's own entries are not fields.
const NOT_FIELDS = new Set(["version", "activeLayoutPageId", "backgroundTabs", "autosavedAt", "activeFilePath", "activeReduced", "activeReducedFrom" /* #6057 */, "tabNo" /* #5935 */, "newerFormat", "activeDirty", "savedBy", "creditAdded" /* what opening an old sample says it did, once: #5816 */]);
function keepUnknown(data, out) {
  if (data.version !== PROJECT_VERSION) return;
  const known = new Set(FIELDS.map((f) => f.key));
  const rest = Object.entries(data).filter(([k]) => !known.has(k) && !NOT_FIELDS.has(k));
  if (rest.length) out.project = { ...out.project, keptFields: Object.fromEntries(rest) };
}
// TASKS.csv #5763 — who wrote the file: the app, and the ids of the custom layers it held. v0.2.42 and older keep a field they do not know and
// write it back, so the ids, not the field being there, say whether an older version changed the layers afterwards (lib/openFindings.js)
let appVersion = "";
export const setAppVersion = (v) => { appVersion = v; };
const savedBy = (live) => ({ app: appVersion, layers: (live.customLayers || []).map((l) => l.id) });
// TASKS.csv #5763 — a deleted layer's visibility is not written, so a file never names a layer it does not hold; in memory it stays, for Undo
function heldView(view, layers) {
  const ids = Object.keys(view?.customVisible || {});
  if (!ids.length) return view;
  const held = new Set((layers || []).map((l) => l.id));
  if (ids.every((id) => held.has(id))) return view;
  return { ...view, customVisible: Object.fromEntries(ids.filter((id) => held.has(id)).map((id) => [id, view.customVisible[id]])) };
}
function savedValue(live, key) {
  if (key === "viewerUiState") return heldView(live[key], live.customLayers);
  if (key !== "project" || !live.project?.keptFields) return live[key];
  const { keptFields, ...project } = live.project;
  return project;
}

// TASKS.csv #1975 — the project as JSON text, each field's saved form cached by the identity of its value: the 60 s autosave of a
// 54 MB project (Lawyers) compacted and stringified everything on the UI thread whenever anything changed (1.3-3 s frozen); now
// only the fields whose value changed since the last call are compacted and stringified. Fields are immutable state (a change
// is a new object, as the autosave's own change test already assumes). The text equals JSON.stringify({ ...payloadFromFields(live),
// ...extra }) character for character (test/autosaveCache1975). Scalars are not cached (cheap).
const fieldJson = new WeakMap();
const keyJson = (k) => JSON.stringify(k);
export function cachedJson(value, make) {
  if (value === null || typeof value !== "object") return JSON.stringify(make(value));
  let j = fieldJson.get(value);
  if (j === undefined) { j = JSON.stringify(make(value)); fieldJson.set(value, j === undefined ? null : j); }
  return j === null ? undefined : j;
}
// the same, as [key, json] pairs (the autosave sends only the pairs whose text changed, #1975)
export function projectParts(live, extra = {}) {
  const parts = [["version", JSON.stringify(PROJECT_VERSION)]];
  for (const f of FIELDS) {
    const j = cachedJson(savedValue(live, f.key), f.save || ((v) => v));
    if (j !== undefined) parts.push([f.key, j]);
  }
  extra = { ...live.project?.keptFields, savedBy: savedBy(live), ...extra };
  for (const [k, v] of Object.entries(extra)) { const j = JSON.stringify(v); if (j !== undefined) parts.push([k, j]); }
  return parts;
}
// TASKS.csv #3104 (review #2876) — the same parts, built a piece at a time: each uncached big table encoded a column at a time and each changed
// field stringified in its own step, with `pause()` between (the autosave's 146,970 assays were one ~1.2 s main-thread task, landing inside an
// estimate run). The text is projectParts' exactly (the same cachedJson, the tables' caches warmed first). live: values that do not change
// while it runs (the autosave's snapshot). TASKS.csv #6086 — paused with nextTask, never a timer: at some 700 pauses, 222,000 assays took 5-9 s to save after one edit.
let building = 0; // TASKS.csv #5312 — the builds under way: nothing a snapshot holds may be let go (lib/mapLayerRelease.js) before its text is made
export const partsBuilding = () => building > 0;
export async function projectPartsSliced(live, extra = {}, pause = nextTask) {
  building++;
  try { return await slicedParts(live, extra, pause); } finally { building--; }
}
async function slicedParts(live, extra, pause) {
  const parts = [["version", JSON.stringify(PROJECT_VERSION)]];
  for (const f of FIELDS) {
    const v = savedValue(live, f.key), cold = v !== null && typeof v === "object" && !fieldJson.has(v);
    if (cold && f.tables) for (const rows of f.tables(v)) { if (Array.isArray(rows)) await compactTableSliced(rows, pause); else if (isTable(rows)) await tableOps.compactFromTableSliced(rows, pause); /* #3424 */ }
    const j = cachedJson(v, f.save || ((x) => x));
    if (j !== undefined) parts.push([f.key, j]);
    if (cold && f.tables && tableOps.forgetCompact) for (const rows of f.tables(v)) if (isTable(rows)) tableOps.forgetCompact(rows); // #3140: the text is cached: not a second copy of it
    if (cold) await pause();
  }
  extra = { ...live.project?.keptFields, savedBy: savedBy(live), ...extra };
  for (const [k, v] of Object.entries(extra)) { const j = JSON.stringify(v); if (j !== undefined) parts.push([k, j]); }
  return parts;
}
export const joinParts = (parts) => `{${parts.map(([k, j]) => `${keyJson(k)}:${j}`).join(",")}}`;
export const projectJson = (live, extra = {}) => joinParts(projectParts(live, extra));

// TASKS.csv #5339 — a section's lines not saved yet, kept in project.sectionDrafts so they count as unsaved work and reach the file and the recovery
// copy. -> the same project when nothing changes; null removes the draft
export function withSectionDraft(project, id, draft) {
  const had = project?.sectionDrafts?.[id];
  if (!id || JSON.stringify(had ?? null) === JSON.stringify(draft ?? null)) return project;
  const { sectionDrafts, ...rest } = project, next = { ...sectionDrafts };
  if (draft) next[id] = draft; else delete next[id];
  return Object.keys(next).length ? { ...rest, sectionDrafts: next } : rest;
}

// TASKS.csv #5343 — a section point's l is its x, y measured along the line from A, and every writer makes it so; a Length change moves A, so l is
// worked out again from x, y (which are the record). Each returns what it was given when nothing moves
export function relinkPoints(points, s) {
  const dx = s?.bx - s?.ax, dy = s?.by - s?.ay, len = Math.hypot(dx, dy);
  if (!points || !(len > 0) || !Number.isFinite(s.ax) || !Number.isFinite(s.ay)) return points;
  let changed = false;
  const out = points.map((q) => {
    if (!Number.isFinite(q.x) || !Number.isFinite(q.y)) return q;
    const l = ((q.x - s.ax) * dx + (q.y - s.ay) * dy) / len;
    if (Math.abs(l - q.l) <= len * 1e-9) return q;
    changed = true;
    return { ...q, l };
  });
  return changed ? out : points;
}
export function relinkContacts(contacts, s) {
  let changed = false;
  const out = (contacts || []).map((c) => { const points = relinkPoints(c.points, s); if (points === c.points) return c; changed = true; return { ...c, points }; });
  return changed ? out : contacts;
}
export function relinkSection(s) {
  const contacts = relinkContacts(s?.contacts, s);
  return contacts === s?.contacts ? s : { ...s, contacts };
}
export function relinkDraft(draft, s) {
  const contacts = relinkContacts(draft?.contacts, s), drawPoints = relinkPoints(draft?.drawPoints, s);
  return contacts === draft?.contacts && drawPoints === draft?.drawPoints ? draft : { ...draft, contacts, drawPoints };
}

// TASKS.csv #513 — does this project hold anything worth a crash-recovery autosave (and should a recovered
// autosave go into its own tab rather than replace it)? Derived from FIELDS — any field that is not view state
// and is not empty — instead of a hand-kept list: that list (collars, assays, layers, sections, surface
// samples, map layers, surface structures) missed inversion models, survey, rasters, terrain, DC/IP lines,
// generated surfaces, boundaries..., so a project holding only an inversion was never autosaved. layoutPages
// is skipped: a new project already has its default page.
const NOT_CONTENT = new Set(["layoutPages"]);
const isEmptyValue = (v) => v == null || (isTable(v) ? v.length === 0 /* #3424 */ : Array.isArray(v) ? v.length === 0 : typeof v === "object" ? Object.values(v).every(isEmptyValue) : false);
export function projectHasContent(live) {
  return FIELDS.some((f) => f.track !== "view" && !NOT_CONTENT.has(f.key) && !(f.isEmpty ? f.isEmpty(live[f.key]) : isEmptyValue(live[f.key]))); // isEmpty: #4030
}

// TASKS.csv #514 — what an older GeoStrix needs to know about to read a file: the field keys in order and
// which fields have their own encoding. The test pins it per PROJECT_VERSION.
export function formatFingerprint() {
  return FIELDS.filter((f) => !f.carried).map((f) => `${f.key}${f.save ? "+save" : ""}${f.load ? "+load" : ""}`).join(",");
}

// Values the unsaved-change watcher reference-compares (every "dirty" field, plus the project settings that
// change geometry; a rename alone is handled by Save As, not an edit). Always the same length.
// TASKS.csv #4681 — every other saved setting of `project` (CRS chosen, local grid, rates, programs, code classes, currency ...) as one value;
// not the name and title, which a save sets itself (setProjectTitle marks the user's own change). Kept per object: this runs every render
const settingsSeen = new WeakMap(), setNos = new WeakMap();
let setNo = 0; // TASKS.csv #5634 — the spectra are megabytes: a set is told by which object it is (every edit makes a new one), not by its values
const setNoOf = (s) => setNos.get(s) ?? (setNos.set(s, ++setNo), setNo);
const sorted = (_k, v) => (v === null ? undefined : v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v);
function settingsOf(project) {
  if (!project) return "";
  let text = settingsSeen.get(project);
  if (text === undefined) { const { name, title, epsg, desurveyMethod, spectra, ...rest } = project; settingsSeen.set(project, (text = JSON.stringify([rest, spectra?.sets.map(setNoOf)], sorted))); }
  return text;
}
export function extraDirtyValues(live) {
  return [...DIRTY_KEYS.map((k) => live[k]), live.project?.epsg, normalizeDesurveyMethod(live.project?.desurveyMethod), settingsOf(live.project)];
}
