// TASKS.csv #783 — a spectral index from a multiband GeoTIFF: pick the file, the sensor and the index (or write one), say
// which file band is which, and the index comes in as a value raster (stretch, ramp and kept values like any grid).
// The maths is in lib/spectralIndices.js; the reading, stretch and reprojection are the normal raster importer's.
// TASKS.csv #784 — or FETCH the bands in the app: pick an area and a scene (Sentinel-2 from Earth Search, ASTER from the
// Planetary Computer, no account), only that area's window of the bands the index uses is read (lib/imageryFetch.js),
// and the same importer takes it from there.
// TASKS.csv #5779 (group 11, approved as drawn 2026-12-26) — one screen: the scenes come up under Find scenes, beside the index; a file's bands and size are chips; the masks
// are in Fine-tune. Hyperspectral (EMIT) is the third choice of the same switch (its tab, bare).
import React, { useMemo, useRef, useState } from "react";
import { isCancelledError, problemReportInfo /* #5225: free memory */ } from "../lib/desktop.js"; // TASKS.csv #3976
import { Upload, Search } from "./icons.js";
import { sel } from "../lib/modalStyles.js";
import StepDialog from "./StepDialog.jsx"; // TASKS.csv #4073
import AdvancedFold, { changedOf } from "./AdvancedFold.jsx";
import { Field, Segmented } from "./toolParts.jsx"; // TASKS.csv #5779
import { SENSORS, INDEX_PRESETS, compileExpression, evaluateIndex, VEG_NDVI_MAX, DN_ENCODINGS, detectEncoding, ndviLimitOf, cloudLimitOf /* #4999 */, fileEncodingFor /* #5000 */, FE_LIMITS /* #4666 */ } from "../lib/spectralIndices.js";
import { buildRasterImport } from "../lib/raster.js";
import { IMAGERY_SOURCES, searchScenes, fetchSceneStack, fetchSceneTrueColour, stackInCrs, stackFile } from "../lib/imageryFetch.js"; // stackInCrs / stackFile: #4829
import { discoverS2Files } from "../lib/sentinel2Safe.js"; // TASKS.csv #4829
import { NDSI_SNOW_MIN, ndsiMinOf } from "../lib/snowTest.js"; // TASKS.csv #4051 — the second snow test
import { searchAdvice, monthName } from "../lib/asterScenes.js"; import { indexTrust } from "../lib/tirDestripe.js"; // TASKS.csv #4052 — ASTER: which scene first, and whether the index can be trusted
import BasemapView from "./BasemapView.jsx";
import HyperspectralTab, { emitNote } from "./HyperspectralTab.jsx"; // TASKS.csv #807
import { FEATURES } from "../lib/hyperspectral.js"; // #5927 — what each feature says, in "?"
import { t as tr } from "../lib/i18n.js"; // TASKS.csv #786
import { lastSummer } from "../lib/summerDates.js"; // TASKS.csv #2464 — the project's own hemisphere
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import MoreFold from "./MoreFold.jsx"; // TASKS.csv #4666
import { useStartProjectJob, useSetTaskProgress } from "../lib/store.jsx"; // useSetTaskProgress: #3976 — // TASKS.csv #3953 — the stable starter only (no re-render on store writes)
import { landed, noJob } from "../lib/projectJobs.js"; // TASKS.csv #3953 — the index lands only in the project it was made for

const CUSTOM = "custom";

// tie (TASKS.csv #2648): a tied local grid (lib/localGridTie.js tieOf), epsg null: scenes are fetched in the tie's CRS and the index comes
// into the grid through it (buildRasterImport's tie path, #2587)
export default function SpectralIndexModal({ epsg, tie = null, defaultElevation, sourceEpsg, areaOptions = [], mapLayers = [] /* #5927 */, defaultPreset = "s2_clay", onImport, onDrape = null, onClose }) { // defaultPreset: TASKS.csv #3479 — from the loaded assays; onDrape: #4051 — the scene in true colour, placed by the Maps tab
  const startProjectJob = useStartProjectJob(); // TASKS.csv #3953
  const setTaskProgress = useSetTaskProgress(); // TASKS.csv #3976 — the scene's download in the status bar
  const fileInput = useRef(null);
  const folderInput = useRef(null); // TASKS.csv #4829 — a Sentinel-2 .SAFE folder
  const [mode, setMode] = useState("fetch"); // "fetch" (#784) | "file" (#783)
  const [file, setFile] = useState(null); // { file, bands, width, height }
  const [dnEnc, setDnEnc] = useState("auto"); // TASKS.csv #928 — how the file's pixel values become reflectance
  const [sensor, setSensor] = useState("sentinel2");
  const [presetId, setPresetId] = useState(defaultPreset);
  const [custom, setCustom] = useState("b1/b2");
  const [mapping, setMapping] = useState({});
  const [error, setError] = useState(null);
  const [memWarn, setMemWarn] = useState(null); // TASKS.csv #5225 — a Sentinel-2 read that may not fit in free memory
  const [busy, setBusy] = useState(false);
  // #784 — fetch state
  const [source, setSource] = useState("sentinel2");
  const [areaId, setAreaId] = useState(areaOptions[0]?.id || "");
  const [drawn, setDrawn] = useState(null); // a bbox drawn on the map
  const [drawing, setDrawing] = useState(false);
  const [dates, setDates] = useState(() => { const b = areaOptions[0]?.bboxLonLat; return lastSummer(b ? (b[1] + b[3]) / 2 : null); }); // #2464
  const [maxCloud, setMaxCloud] = useState(20);
  const [scenes, setScenes] = useState(null);
  const [sceneId, setSceneId] = useState("");
  const [progress, setProgress] = useState(null);
  const [maskVeg, setMaskVeg] = useState(false); // #789: opt-in (blanks forest, adds the NIR band to the download)
  // TASKS.csv #2010 — the NDVI above which a pixel counts as vegetated, entered by the user (0.4 was fixed; it starts there, said in the label)
  const [vegMax, setVegMax] = useState(String(VEG_NDVI_MAX));
  const vegMaxN = ndviLimitOf(vegMax);
  // TASKS.csv #4051 — a second snow test beside the scene classification (NDSI from green and SWIR 1): on for a Sentinel-2 fetch, the threshold the user's
  const [snowOn, setSnowOn] = useState(true);
  const [snowMin, setSnowMin] = useState(String(NDSI_SNOW_MIN));
  const snowMinN = ndsiMinOf(snowMin);
  const [maskFe, setMaskFe] = useState(true); // TASKS.csv #4826 — the iron minerals' vegetation and water mask
  const [feLimits, setFeLimits] = useState(FE_LIMITS); // TASKS.csv #4666 — Grant Boxer's limits, the user's to change for a run
  const [pcCount, setPcCount] = useState("4"); // TASKS.csv #4828
  const [colourNote, setColourNote] = useState(null);
  const [smoothTir, setSmoothTir] = useState(true); // TASKS.csv #4052 — a 3 x 3 mean of the thermal bands (their speckle is as wide as an index of a few per cent)
  const [advice, setAdvice] = useState(null);
  const [none, setNone] = useState(null); // no scene found: said where the scenes would stand (#5779)
  const [hyperPrimary, setHyperPrimary] = useState(null); // the Hyperspectral tab's run, as the dialog's one primary

  const fetchMode = mode === "fetch";
  const activeSensor = fetchMode ? IMAGERY_SOURCES[source].sensor : sensor;
  const presets = INDEX_PRESETS.filter((p) => p.sensor === activeSensor);
  const preset = INDEX_PRESETS.find((p) => p.id === presetId);
  const isCustom = presetId === CUSTOM;
  // custom: b1..bN on a file; the sensor's band names (B4, B11 ...) on fetched imagery
  const roles = isCustom && !fetchMode && !file?.s2 ? Array.from({ length: file?.bands || 0 }, (_, k) => `b${k + 1}`) : SENSORS[activeSensor].roles;
  const product = !isCustom && preset?.uses ? preset : null; // TASKS.csv #4826 — a product reads its own bands: no expression
  const expr = isCustom ? custom : preset?.expr || "";
  const parsed = useMemo(() => { if (product) return { uses: product.uses, error: null }; try { return { ...compileExpression(expr, roles), error: null }; } catch (e) { return { uses: [], error: e.message }; } }, [product, expr, roles.join(",")]); // roles is rebuilt each render: keyed by its content
  const bandOf = (r) => (isCustom ? Number(r.slice(1)) : Number(mapping[r] ?? SENSORS[sensor].defaultBands[r] ?? NaN));
  const feRoles = product?.femin && maskFe ? product.maskUses : []; // #4826
  const unmapped = fetchMode ? [] : [...new Set([...parsed.uses, ...feRoles])].filter((r) => !(bandOf(r) >= 1 && bandOf(r) <= (file?.bands || 0)));
  const area = drawn && areaId === "drawn" ? { id: "drawn", label: "the area drawn on the map", bboxLonLat: drawn } : areaOptions.find((o) => o.id === areaId);
  const scene = scenes?.find((s) => s.id === sceneId) || null;
  // TASKS.csv #789 — reflectance ratios: blank near-zero (dark) pixels, and optionally vegetation (NDVI from the sensor's
  // NIR and red). A custom b1..bN expression on a file has unknown units, so neither applies there.
  const sens = SENSORS[activeSensor];
  const reflective = !!sens.reflectance && !(isCustom && !fetchMode);
  const vegRoles = reflective && !product && !(preset?.veg && !isCustom) && maskVeg && sens.nir ? [sens.nir, sens.red] : [];
  const mapRoles = [...new Set([...parsed.uses, ...feRoles, ...vegRoles])];
  const vegUnmapped = fetchMode ? [] : vegRoles.filter((r) => !(bandOf(r) >= 1 && bandOf(r) <= (file?.bands || 0)));

  const pickSensor = (s) => { setSensor(s); setPresetId(INDEX_PRESETS.find((p) => p.sensor === s)?.id || CUSTOM); setMapping({}); };
  const pickSource = (s) => { setSource(s); setScenes(null); setNone(null); setSceneId(""); const sen = IMAGERY_SOURCES[s].sensor; setPresetId(INDEX_PRESETS.find((p) => p.sensor === sen)?.id || CUSTOM); if (isCustom) setCustom(sen === "aster_tir" ? "B11/B13" : "B11/B12"); };

  const pickFile = async (f) => {
    setError(null);
    try {
      const { fromArrayBuffer } = await import("geotiff");
      const tiff = await fromArrayBuffer(await f.arrayBuffer());
      const image = await tiff.getImage();
      const bands = image.getSamplesPerPixel() || 1;
      if (bands < 2) { setError(tr("\"{name}\" has a single band: an index needs two or more. Import it as an ordinary raster instead.", { name: f.name })); setFile(null); return; }
      // #2124 — the bit depth: an 8-bit file is a picture or raw DN, not reflectance
      let bits = null; try { bits = image.getBitsPerSample?.(0) ?? null; } catch { bits = null; }
      setFile({ file: f, bands, width: image.getWidth(), height: image.getHeight(), bits });
      if (bands === 5 && sensor !== "aster_tir") pickSensor("aster_tir");
    } catch (e) {
      setError(tr("Not a readable GeoTIFF ({message}).", { message: e.message })); setFile(null);
    }
  };
  // TASKS.csv #4829 — a Sentinel-2 .SAFE folder, or loose band files (JP2 / GeoTIFF named B02, B8A …): the bands found by name and mapped,
  // read at Make (lib/sentinel2Read.js) over the area; with the folder's metadata the values are reflectance. Not Sentinel-2: one GeoTIFF as before.
  const pickFiles = async (list) => {
    const files = [...(list || [])];
    if (!files.length) return;
    const d = discoverS2Files(files.map((f) => f.webkitRelativePath || f.name));
    const roles = SENSORS.sentinel2.roles.filter((r) => d.bands[r]);
    if (roles.length < 2) { const f = files.find((x) => /\.tiff?$/i.test(x.name)) || files[0]; pickFile(f); return; } // not Sentinel-2 bands: one GeoTIFF, as before
    const lost = roles.map((r) => files.find((f) => (f.webkitRelativePath || f.name) === d.bands[r].path)).find((f) => f && f.size === 0); // a path Windows cannot open
    if (lost) { const { pathTooLong } = await import("../lib/sentinel2Read.js"); setError(pathTooLong(lost).message); setFile(null); return; }
    setError(null);
    const name = (files[0].webkitRelativePath || "").split("/")[0] || files[0].name.replace(/\.[^.]+$/, "");
    pickSensor("sentinel2");
    setFile({ s2: files, meta: !!d.product, name, bands: roles.length, roles });
    setMapping(Object.fromEntries(roles.map((r, k) => [r, k + 1])));
  };

  const search = async () => {
    if (!area) return;
    setBusy(true); setError(null); setScenes(null); setSceneId(""); setAdvice(null); setNone(null);
    try {
      const list = await searchScenes(source, area.bboxLonLat, { ...dates, maxCloud: cloudLimitOf(maxCloud) });
      setScenes(list); setAdvice(source === "aster_tir" ? searchAdvice(list) : null); // #4052
      if (list.length) setSceneId(list[0].id);
      else setNone(tr("No {v} scene{v2} under {maxCloud}% cloud covers this area. Widen the dates or allow more cloud.", { v: IMAGERY_SOURCES[source].label.split(" (")[0], v2: source === "sentinel2" ? tr(" in those dates") : "", maxCloud: cloudLimitOf(maxCloud) }));
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  const pixelNote = (encUsed, encGuessed) => (encUsed ? " " + tr("Pixel values read as: {v}{d}.", { v: tr(DN_ENCODINGS[encUsed].label), d: encGuessed ? tr(encUsed === "byte" ? " (the file is 8-bit; choose it under \"Pixel values\" if that is wrong)" : " (guessed from the values; choose it under \"Pixel values\" if that is wrong)") : "" }) : ""); // #928

  // the index on a multiband File with `map` (role -> 1-based band), then into the project
  const makeIndex = async (theFile, map, sensorKey, sourceNote, vegOn, job = null, snowStats = null, tirStats = null) => { // job: TASKS.csv #3953; snowStats: #4051; tirStats: #4052
    let blank = 0, total = 0, dark = 0, vegetated = 0, vegUnknown = 0, encUsed = null, encGuessed = false, trust = null;
    const bits = fetchMode ? null : file?.bits ?? null;
    // #2124 — an 8-bit file is not the sensor's surface reflectance: the raster is named after the index and the file only
    const byteFile = !fetchMode && reflective && (dnEnc === "byte" || (dnEnc === "auto" && bits === 8));
    const title = isCustom ? `Index ${expr}` : byteFile ? `${preset.label}, 8-bit values` : `${preset.label}, ${(fetchMode ? IMAGERY_SOURCES[source].label : SENSORS[sensorKey].label).split(" (")[0]}`; // fetched ASTER is radiance, not emissivity
    const { raster, msg } = await buildRasterImport(theFile, {
      epsg, tie, defaultElevation, sourceEpsg: fetchMode || file?.s2 ? "" : sourceEpsg, name: `${title} — ${fetchMode ? `${scene.date} ${scene.id.split("_").slice(0, 2).join("_")}` : theFile.name}`,
      bandFn: (bands, isNoData) => {
        // #928 — a reflective file is converted to reflectance first (fetched scenes already are)
        const enc = file?.meta ? "reflectance" : fileEncodingFor({ isCustom, fetchMode, sensorReflective: !!sens.reflectance, dnEnc }); // #5000 — a custom expression too; #4829: a .SAFE folder's stack is reflectance
        if (enc) { encGuessed = enc === "auto"; encUsed = encGuessed ? detectEncoding(Object.values(map).map((b) => bands[Number(b) - 1]).filter(Boolean), sensorKey, { bits }) : enc; }
        const r = evaluateIndex(bands, map, expr, { isNoData, floor: reflective ? "auto" : 0, veg: vegOn ? { nir: sens.nir, red: sens.red, max: vegMaxN } : null, dnScale: sens.dnScale || 10000, encoding: encUsed }); ({ blank, dark, vegetated, vegUnknown } = r); total = r.values.length;
        if (tirStats && tirStats.width * tirStats.height === r.values.length) trust = indexTrust(r.values, tirStats.width, tirStats.height, tirStats.angleDeg); // #4052 — is the index wider than this scene's noise and stripes
        return r.values;
      },
    });
    const masks = (dark ? (encUsed === "byte" ? tr(" Of those, {dark} had a band at 1 or 2 of 255 (near black), where a ratio is noise.", { dark: dark.toLocaleString() }) : tr(" Of those, {dark} had a band under 1% reflectance (dark forest, shadow), where a ratio is noise.", { dark: dark.toLocaleString() })) : "") // #2124
      + (vegetated ? tr(vegetated === 1 ? " {vegetated} vegetated pixel (NDVI above {max}) was left out." : " {vegetated} vegetated pixels (NDVI above {max}) were left out.", { vegetated: vegetated.toLocaleString(), max: vegMaxN }) : "")
      + (vegUnknown ? tr(vegUnknown === 1 ? " No NIR or red: {n} pixel left out." : " No NIR or red: {n} pixels left out.", { n: vegUnknown.toLocaleString() }) : "") // #4991
      + (reflective && maskVeg && !vegOn ? tr(" Vegetation was not masked: {v} not mapped to a file band.", { v: vegRoles.join(" / ") }) : "");
    const note = preset?.veg && !isCustom ? (sourceNote || "") + masks : tr(" Index {expr}{v}.{v2}{v3}{v4} A ratio of surface signals, not a mineral map: vegetation, snow, water and shadow change it; only exposed rock or soil counts.", { expr, v: fetchMode ? "" : tr(" with {v}", { v: parsed.uses.map((r) => `${r} = band ${map[r]}`).join(", ") }), v2: sourceNote || "", v3: blank ? tr(blank === 1 ? " {blank} pixel is blank ({v2}%: masked, at 0 / nodata / negative, or a division by zero)." : " {blank} pixels are blank ({v2}%: masked, at 0 / nodata / negative, or a division by zero).", { blank: blank.toLocaleString(), v2: ((100 * blank) / Math.max(1, total)).toPrecision(2) }) + masks : masks, v4: isCustom || !preset.what /* #4827 */ ? "" : encUsed === "byte" ? " " + tr(preset.what) : tr(" {what} Pixel size of the source: {pixel}.", { what: tr(preset.what), pixel: SENSORS[sensorKey].pixel }) }); // #2124: not the sensor's pixel
    const trustNote = trust && !trust.ok ? " " + tr("Can't trust this index: its spread ({spread}%) is within this scene's noise and stripes ({floor}%). Try a daytime scene from the clear months, or ASTER AST_05 emissivity files (an Earthdata login), corrected for temperature and atmosphere.", { spread: (100 * trust.spread / (trust.level || 1)).toFixed(2), floor: (100 * Math.max(trust.noise, trust.stripes) / (trust.level || 1)).toFixed(2) }) : ""; // #4052
    const encNote = pixelNote(encUsed, encGuessed); // #928
    const byteNote = encUsed === "byte" ? " " + tr("8-bit values are picture or raw sensor values, not reflectance: the result ranks pixels within this file only, not comparable with a reflectance product's index.") : ""; // #2124
    if (!(await landed(job))) return; // TASKS.csv #3953 — into the project it started in
    onImport({ ...raster, spectralIndex: { ...madeRef.current /* #5472 */, expr, bands: map, sensor: isCustom ? null : sensorKey, preset: isCustom ? null : preset.id, ...(encUsed ? { encoding: encUsed } : {}), ...(vegOn ? { vegNdviMax: vegMaxN } : {}) /* #4999 */, ...(fetchMode ? { scene: scene.id, date: scene.date, areaLonLat: area.bboxLonLat, ...(snowStats ? { snow: { scl: snowStats.scl, ndsi: snowStats.ndsi, min: snowStats.min } } : {}) /* #4051 */ } : {}) } }, msg + note + trustNote + encNote + byteNote);
  };

  // TASKS.csv #4826 — a product's rasters (values, then the class map above them), each through the same importer as an index
  const makeProducts = async (theFile, map, sensorKey, sourceNote, job) => {
    const { productOutputs, reflectanceBands } = await import("../lib/s2Products.js");
    let encUsed = null, encGuessed = false, first = null;
    const rasters = [];
    for (const out of productOutputs(product, { mask: maskFe, components: pcCount, limits: feLimits })) {
      const { raster, msg } = await buildRasterImport(theFile, {
        epsg, tie, defaultElevation, sourceEpsg: fetchMode || file?.s2 ? "" : sourceEpsg,
        name: `${[product.label, out.suffix].filter(Boolean).join(", ")} — ${fetchMode ? `${scene.date} ${scene.id.split("_").slice(0, 2).join("_")}` : theFile.name}`,
        bandFn: (bands, isNoData) => {
          const enc = file?.meta ? "reflectance" : fileEncodingFor({ isCustom: false, fetchMode, sensorReflective: true, dnEnc }); // #4829
          if (enc && !encUsed) { encGuessed = enc === "auto"; encUsed = encGuessed ? detectEncoding(Object.values(map).map((b) => bands[Number(b) - 1]).filter(Boolean), sensorKey, { bits: file?.bits ?? null }) : enc; }
          return out.make(reflectanceBands(bands, map, Object.keys(map), { isNoData, conv: encUsed ? DN_ENCODINGS[encUsed].f : null }));
        },
      });
      first ||= msg;
      rasters.push({ ...raster, ...(out.legend ? { legend: out.legend } : {}), spectralIndex: { ...madeRef.current /* #5472 */, ...out.meta?.(), expr: product.formula, bands: map, sensor: sensorKey, preset: product.id, ...(encUsed ? { encoding: encUsed } : {}), ...(fetchMode ? { scene: scene.id, date: scene.date, areaLonLat: area.bboxLonLat } : {}) } });
    }
    const encNote = pixelNote(encUsed, encGuessed);
    if (!(await landed(job))) return;
    onImport(rasters, first + (sourceNote || "") + encNote + " " + tr("Not a mineral map."));
  };

  const madeRef = useRef(null); // TASKS.csv #5472 — how this run's values were made
  const run = async () => {
    if (parsed.error) return;
    madeRef.current = null;
    setBusy(true); setError(null); setMemWarn(null); setColourNote(null);
    const job = startProjectJob ? startProjectJob({ label: tr("Spectral index") }) : noJob(tr("Spectral index")); // TASKS.csv #3953
    // TASKS.csv #3976 — a scene's download: the bar in the status bar, with Cancel stopping the reads (#3963's signal)
    const bar = fetchMode ? (await import("../lib/fetchProgress.js")).startFetchProgress(setTaskProgress, { label: tr("Spectral index"), stages: [["read", 0.85], ["index", 0.15]], onCancel: () => job.abort() }) : null;
    bar?.step("read", 0, 1, tr("Connecting to {source}…", { source: "Sentinel-2" })); // #3976 — the bar at once (a moving bar until something is counted)
    try {
      if (fetchMode) {
        if (!scene) return;
        const stack = await fetchSceneStack(scene, area.bboxLonLat, mapRoles, { onProgress: (d, n) => { setProgress({ d, n }); bar?.step("read", d, n, tr("Reading the scene's bands {d} of {n}", { d, n })); }, targetEpsg: tie ? Number(tie.epsg) : epsg, snow: snowOn && source === "sentinel2" ? { min: snowMinN } : false /* #4051 */, tir: smoothTir ? {} : { smooth: false } /* #4052 */, signal: job.signal }); // tie: #2648; signal: #3963 — closing its project stops the download
        const map = Object.fromEntries(mapRoles.map((r) => [r, stack.mapping[r]]));
        madeRef.current = stack.made ? { made: stack.made } : null; // #5472
        if (product) await makeProducts(stack.file, map, activeSensor, stack.note, job); else await makeIndex(stack.file, map, activeSensor, stack.note, vegRoles.length > 0, job, stack.snow, stack.tir);
      } else {
        if (!file || unmapped.length) return;
        const vegOn = vegRoles.length > 0 && !vegUnmapped.length;
        const map = Object.fromEntries((vegOn || product ? mapRoles : parsed.uses).map((r) => [r, bandOf(r)]));
        if (file.s2) { // TASKS.csv #4829 — the bands read now, over the area, onto one 10 m stack in the project CRS
          const { readS2Files, memoryNote } = await import("../lib/sentinel2Read.js");
          const st = await readS2Files(file.s2, Object.keys(map), { bboxLonLat: area?.bboxLonLat || null, onProgress: (d, n) => setProgress({ d, n }), signal: job.signal,
            onPlan: async ({ needMB }) => { const i = await problemReportInfo().catch(() => null); // #5225 — said before the first band is decoded; kept if the read fails
              setMemWarn(memoryNote(needMB, i?.memoryGB?.free)); } });
          const { out, note: rp } = stackInCrs(st.out, tie ? Number(tie.epsg) : epsg);
          madeRef.current = { made: { ...st.made, ...(rp ? { resampled: "nearest" } : {}) } }; // #5472
          const f = stackFile(out, `${file.name}.tif`);
          if (product) await makeProducts(f, st.mapping, "sentinel2", st.note + rp, job); else await makeIndex(f, st.mapping, "sentinel2", st.note + rp, vegOn, job);
        } else if (product) await makeProducts(file.file, map, sensor, "", job); else await makeIndex(file.file, map, sensor, "", vegOn, job);
      }
    } catch (e) {
      if (!job.gone) setColourNote(isCancelledError(e) ? tr("Spectral index cancelled.") /* #3976, #5866: not drawn as a failure */ : null); if (!job.gone && !isCancelledError(e)) setError(e.message); // #3963 — a project closed mid-download: the banner says it
    } finally { setBusy(false); setProgress(null); bar?.end(); job.end(); } // job: TASKS.csv #3953; bar: #3976
  };

  // TASKS.csv #4051 — the selected scene in true colour (B4 / B3 / B2, the same window and CRS), as a drape named with its date: what the index saw
  const showColour = async () => {
    if (!scene || !area || !onDrape) return;
    setBusy(true); setError(null); setColourNote(null);
    const job = startProjectJob ? startProjectJob({ label: tr("Imagery") }) : noJob(tr("Imagery"));
    try {
      const r = await fetchSceneTrueColour(scene, area.bboxLonLat, { onProgress: (d, n) => setProgress({ d, n }), targetEpsg: tie ? Number(tie.epsg) : epsg, signal: job.signal });
      if (!(await landed(job))) return;
      setColourNote(await onDrape(r));
    } catch (e) {
      if (!job.gone) setColourNote(isCancelledError(e) ? tr("Imagery fetch cancelled.") /* #5866 */ : null); if (!job.gone && !isCancelledError(e)) setError(e.message);
    } finally { setBusy(false); setProgress(null); job.end(); }
  };

  const small = { fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)", lineHeight: 1.45 };
  const label = { fontSize: "var(--font-size-sm)", color: "var(--color-text-caption)", marginBottom: 4 };
  const high = "max(32px, 2.3em)"; // the larger text sizes need more than 32 px
  const wide = { ...sel, width: "100%", minWidth: 0, boxSizing: "border-box", height: high };
  const pickMode = (m) => { setMode(m); setError(null); setNone(null); if (m === "file") pickSensor(sensor); else if (m === "fetch") pickSource(source); };
  const canRun = !parsed.error && !busy && (fetchMode ? !!scene : !!file && !unmapped.length);
  const modes = <Segmented name={tr("Source")} value={mode} onChange={pickMode} options={[["fetch", tr("Fetch imagery")], ["file", tr("Use a file")], ["hyper", tr("Hyperspectral (EMIT)")]]} />;
  const indexHelp = (
    <details open>
      <summary style={{ fontWeight: 600, color: "var(--color-accent-dark)", marginBottom: 6, cursor: "pointer" }}>{tr("How it works")}</summary>
      <div style={small}><b>Sentinel-2</b> {tr("Copernicus reflectance (Element 84 Earth Search), free. Cloud, shadow, snow and water are masked.")}</div>
      <div style={small}><b>ASTER</b> {tr("ASTER L1T from Microsoft's Planetary Computer, free: 2000-2006, thermal bands 10-14 at 90 m as at-sensor radiance; compare within one scene.")}</div>
      <div style={small}><b>{tr("Use a file")}</b> {tr("ASTER emissivity: AST_05, bands 10-14. ASTER VNIR + SWIR: AST_07XT, bands 1-9 stacked. Sentinel-2: a .SAFE folder or bands. Sentinel-2 or Landsat: a stacked reflectance GeoTIFF; name its bands below.")}</div>
      <div style={small}><b>{tr("Thermal bands")}</b> {tr("Scan-line stripes and pixels colder than 0 °C are always taken out.")}</div>
    </details>
  );
  // the area: a fetch's, and a .SAFE folder's window (#4829)
  const areaSelect = (
    <select value={areaId} onChange={(e) => { if (e.target.value === "__draw") { setDrawing(true); return; } setAreaId(e.target.value); setScenes(null); setNone(null); }} style={wide} aria-label={tr("Area")}>
      {areaOptions.map((o) => <option key={o.id} value={o.id}>{tr(o.label)}</option>)}
      {drawn && <option value="drawn">{tr("The area drawn on the map")}</option>}
      <option value="__draw">{tr("Draw an area on a map…")}</option>
    </select>
  );
  const box = { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }, rule = { borderTop: "1px solid var(--color-border-subtle)", paddingTop: 11 }, grow = { flex: "1 1 150px", minWidth: 0 };
  const mayVeg = reflective && !product && !(preset?.veg && !isCustom) && !!sens.nir, maySnow = fetchMode && source === "sentinel2", maySmooth = fetchMode && source === "aster_tir";
  // one mask, one line: its limit beside it, what it reads and costs in the tooltips
  const maskLine = (on, setOn, text, tip, value, setValue, name, usual) => (
    <div style={{ display: "flex", alignItems: "center", gap: 8, ...small }}>
      <label title={tip} style={{ display: "flex", alignItems: "center", gap: 6, flex: "0 1 auto" }}><input type="checkbox" checked={on} onChange={(e) => setOn(e.target.checked)} />{text}</label>
      <span title={usual} style={{ marginInlineStart: "auto" }}><NumberInput step="0.05" min="-1" max="1" allowEmpty disabled={!on} value={value === "" || value == null ? null : value} onChange={(n) => setValue(n == null ? "" : String(n))} aria-label={name} style={{ ...sel, width: 60 }} /></span>
    </div>
  );
  const fine = (mayVeg || maySnow || maySmooth) && (
    <AdvancedFold summary={tr("Fine-tune… (masks)")} data-fine-tune="spectral-index" changes={changedOf([...(mayVeg ? [["Vegetation", maskVeg, false], ...(maskVeg ? [["NDVI", vegMaxN, VEG_NDVI_MAX]] : [])] : []), ...(maySnow ? [["Snow", snowOn, true], ...(snowOn ? [["NDSI", snowMinN, NDSI_SNOW_MIN]] : [])] : []), ...(maySmooth ? [["Thermal bands", smoothTir, true]] : [])])}>
      <div style={{ display: "flex", flexDirection: "column", gap: 8, paddingTop: 4, maxWidth: 440 }}>
        {mayVeg && maskLine(maskVeg, setMaskVeg, tr("Leave out vegetation, NDVI above"), tr("Leave out vegetation (NDVI above {max}, from {nir} and {red}).{v}", { max: vegMaxN, nir: sens.nir, red: sens.red, v: fetchMode ? tr(" Downloads one more band.") : "" }) /* #1472 — nothing is downloaded from a file */, vegMax, setVegMax, tr("NDVI above which a pixel is vegetated"), tr("(0.4 is usual; sparse cover reads lower)"))}
        {maySnow && maskLine(snowOn, setSnowOn, tr("Leave out missed snow, NDSI above"), tr("Also leave out snow the scene classification missed (NDSI). Downloads up to two bands."), snowMin, setSnowMin, tr("NDSI above which a pixel is snow"), tr("(usually 0.4; thin snow reads lower)"))}
        {maySmooth && <label style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}><input type="checkbox" checked={smoothTir} onChange={(e) => setSmoothTir(e.target.checked)} />{tr("Average the thermal bands 3 × 3 (about 270 m)")}</label>}
      </div>
    </AdvancedFold>
  );
  const indexField = (
    <Field label={tr("Index")}>
      <select value={presetId} onChange={(e) => { const v = e.target.value; /* #1472 — Custom starts from a formula valid for the sensor (was 'b1/b2', an error on fetched imagery) */ if (v === CUSTOM) setCustom(fetchMode ? (preset?.expr || `${SENSORS[activeSensor].roles[0]}/${SENSORS[activeSensor].roles[1]}`) : "b1/b2"); setPresetId(v); }} style={wide} aria-label={tr("Index")}>
        {presets.map((p) => <option key={p.id} value={p.id}>{tr(p.label)}</option>)}
        <option value={CUSTOM}>{tr("Custom expression…")}</option>
      </select>
    </Field>
  );
  // under the Index: its formula and what it shows, or the expression; then what only that index has
  const about = (<>
    {isCustom
      ? <input value={custom} onChange={(e) => setCustom(e.target.value)} style={{ ...sel, width: "100%", boxSizing: "border-box", fontFamily: "monospace" }} aria-label={tr("Expression")} placeholder={fetchMode ? "e.g. (B8 - B4) / (B8 + B4)" : "e.g. (b4 - b3) / (b4 + b3)"} />
      : product ? <div style={small}><code>{product.formula}</code></div>
      : <div style={small}><code>{expr}</code>{preset?.what && <> — {tr(preset.what)}</>}</div>}
    {isCustom && <div style={small}>{tr("{v}; + − × / ^ and brackets.", { v: fetchMode ? tr("Bands: {roles}", { roles: roles.join(", ") }) : tr("Bands are b1 … b{v}", { v: file?.bands || "n" }) })}</div>}
    {parsed.error && <div role="alert" style={{ ...small, color: "var(--color-danger-fg)" }}>{parsed.error}</div>}
    {product?.pca && ( /* TASKS.csv #4828 */
      <label style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>{tr("Components")}
        <NumberInput min={2} max={8} step="1" allowEmpty value={pcCount === "" ? null : pcCount} onChange={(n) => setPcCount(n == null ? "" : String(n))} style={{ ...sel, width: 62 }} />
      </label>
    )}
    {product?.femin && ( /* TASKS.csv #4826 — NDVI 0-0.3 and NDWI <= 0 are kept */
      <label style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>
        <input type="checkbox" checked={maskFe} onChange={(e) => setMaskFe(e.target.checked)} />
        <span>{tr("Bare ground")}</span>
      </label>
    )}
    {product?.femin && (() => { /* TASKS.csv #4666 — the class and mask limits; defaults FE_LIMITS (spectralIndices.js cites the sources) */
      const m = product.femin === "peak" ? "peak" : "ratio", lim = feLimits;
      const put = (path, k, v) => setFeLimits((o) => { const c = JSON.parse(JSON.stringify(o)), t = path.reduce((a, p) => a[p], c); t[k] = v; return c; });
      const num = (path, k, label) => <NumberInput aria-label={label} step="any" value={path.reduce((a, p) => a[p], lim)[k]} onChange={(n) => n != null && put(path, k, n)} style={{ ...sel, width: 62 }} />;
      const pair = (label, path) => (
        <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span style={{ minWidth: 64 }}>{label}</span>{num(path, 0, label)}–{num(path, 1, label)}
        </div>
      );
      return (
        <MoreFold summary={tr("Limits")} style={small}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(215px, 1fr))", gap: "6px 14px", margin: "4px 0 6px" }}>
          {pair(tr("Goethite"), [m, "goethite"])}{pair(tr("Jarosite"), [m, "jarosite"])}{pair(tr("Hematite"), [m, "hematite"])}
          {maskFe && <>{pair("NDVI", ["ndvi"])}<div style={{ display: "flex", alignItems: "center", gap: 6 }}><span style={{ minWidth: 64 }}>NDWI ≤</span>{num([], "ndwiMax", "NDWI")}</div></>}
          </div>
          <div>{tr("Defaults: {source}.", { source: "Grant Boxer, Sent2_Processing v1.23.0; Cudahy; Van der Werff & Van der Meer" })}{" "}
            <button type="button" className="gs-btn gs-btn--quiet gs-btn--sm" onClick={() => setFeLimits(FE_LIMITS)}>{tr("Reset")}</button></div>
        </MoreFold>
      );
    })()}
  </>);
  const cell = { padding: "5px 9px", textAlign: "end", whiteSpace: "nowrap" }, first = { ...cell, textAlign: "start" }, aster = source === "aster_tir";
  const sceneList = (
    <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)" }}>{tr("Scenes")}{scenes?.length ? ` (${scenes.length})` : ""}</div>
      {none ? <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{none}</div> : (
        <div style={{ border: "1px solid var(--color-border)", borderRadius: 6, overflow: "auto", maxHeight: 210, minHeight: 60 }}>
          <table role="radiogroup" aria-label={tr("Scene")} style={{ width: "100%", borderCollapse: "collapse", fontSize: "var(--font-size-sm)" }}>
            <thead><tr style={{ color: "var(--color-text-secondary)", borderBottom: "1px solid var(--color-border)" }}><th style={first}>{tr("Date")}</th><th style={cell}>{tr("Cloud (%)")}</th><th style={cell}>{tr("Covers (%)")}</th>{aster && <th style={first}>{tr("Month and pass")}</th>}</tr></thead>
            <tbody>
              {(scenes || []).map((x) => { const on = x.id === sceneId; return (
                <tr key={x.id} className="gs-pick-row" onClick={() => setSceneId(x.id)} style={{ cursor: "pointer", background: on ? "var(--color-selected-bg)" : undefined, fontWeight: on ? 600 : 400, borderBottom: "1px solid var(--color-border-subtle)" }}>
                  <td style={first}><label style={{ position: "relative", display: "block", cursor: "pointer" }}>
                    <input type="radio" name="spectral-scene" checked={on} onChange={() => setSceneId(x.id)} aria-label={tr("{date} — {v}% cloud, covers {v2}% of the area", { date: x.date, v: Number(x.cloud).toFixed(x.cloud < 10 ? 1 : 0), v2: Math.round(100 * x.coverage) })} style={{ position: "absolute", opacity: 0, pointerEvents: "none" }} /><bdi dir="ltr">{x.date}</bdi></label></td>
                  <td style={cell}>{Number(x.cloud).toFixed(x.cloud < 10 ? 1 : 0)}</td><td style={cell}>{Math.round(100 * x.coverage)}</td>
                  {aster && <td style={{ ...first, whiteSpace: "normal" }}>{monthName(x.month)}, {x.day === false ? tr("night") : tr("day")}{!x.inSeason && <span style={{ color: "var(--color-warn-text)" }}>, {tr("outside the clear months")}</span>}</td>}
                </tr>
              ); })}
            </tbody>
          </table>
        </div>
      )}
      {source === "aster_tir" && advice && ( /* TASKS.csv #4052 — what the first scene does not give */
        <div role="note" style={{ ...small, color: "var(--color-warn-text)" }}>
          {advice.coverage != null && <div>{tr("No scene covers the whole area: the best covers {v}% of it.", { v: advice.coverage })}</div>}
          {advice.offSeasonMonth != null && <div>{tr("The first scene is from {month}, outside the clear months: snow and cold ground leave a thermal index only noise. Check the dates of the others.", { month: monthName(advice.offSeasonMonth) })}</div>}
          {advice.night && <div>{tr("The first scene is a night pass: its thermal index is not comparable with a daytime one.")}</div>}
        </div>
      )}
      {colourNote && <div role="status" style={small}>{colourNote}</div>}
    </div>
  );
  const foot = (progress || memWarn) && (
    <div style={{ position: "sticky", bottom: -16, background: "var(--color-bg)", padding: "4px 0" }}>
      {progress && <div role="status" style={small}>{tr("Reading band {v} of {n}…", { v: Math.min(progress.d + 1, progress.n), n: progress.n })}</div>}
      {memWarn && <div role="status" style={{ ...small, color: "var(--color-warn-text)" }}>{memWarn}</div>}
    </div>
  );
  const page = (children) => <div style={{ flex: "1 1 100%", minWidth: 0, display: "flex", flexDirection: "column", gap: 11 }}>{children}</div>;
  const dateBox = { ...wide, width: 138 };
  const fetchPage = () => page(<>
    <div style={box}>
      {modes}
      <div style={{ flex: "1 1 240px", minWidth: 0 }}><Field label={tr("Imagery")}>
        <select value={source} onChange={(e) => pickSource(e.target.value)} style={wide} aria-label={tr("Imagery source")}>
          {Object.entries(IMAGERY_SOURCES).map(([k, x]) => <option key={k} value={k}>{tr(x.label)}</option>)}
        </select>
      </Field></div>
    </div>
    <div style={box}>
      <div style={grow}><Field label={tr("Area")}>{areaSelect}</Field></div>
      {source === "sentinel2" && (<>
        <Field label={tr("From")}><input type="date" value={dates.from} onChange={(e) => setDates((d) => ({ ...d, from: e.target.value }))} style={dateBox} aria-label={tr("From date")} /></Field>
        <Field label={tr("To")}><input type="date" value={dates.to} onChange={(e) => setDates((d) => ({ ...d, to: e.target.value }))} style={dateBox} aria-label={tr("To date")} /></Field>
        <Field label={tr("Cloud under (%)")}><NumberInput min={0} max={100} allowEmpty value={maxCloud === "" || maxCloud == null ? null : maxCloud} onChange={(n) => setMaxCloud(n == null ? "" : String(n))} style={{ ...wide, width: 100 }} aria-label={tr("Maximum cloud cover")} /></Field>
      </>)}
      <button type="button" className="gs-btn" data-find-scenes="" onClick={search} disabled={!area || busy} style={{ height: high }}>{busy && !scenes ? tr("Fetching…") : <><Search size={14} />{" "}{tr("Find scenes")}</>}</button>
    </div>
    <div style={{ ...rule, display: "flex", gap: 16, flexWrap: "wrap" }}>
      {sceneList}
      <div style={{ flex: "1 1 300px", minWidth: 0, display: "flex", flexDirection: "column", gap: 9 }}>{indexField}{about}{fine}</div>
    </div>
    {foot}
  </>);
  const stat = (name, value, amber, title) => <span className="ge-stat" title={title} style={amber ? { color: "var(--color-warn-text)" } : undefined}>{name} <b>{value}</b></span>;
  const filePage = () => page(<>
    <div>{modes}</div>
    <div style={{ ...box, alignItems: file?.s2 ? "flex-end" : "center" }}>
      <button type="button" className="gs-btn" onClick={() => fileInput.current.click()}><Upload size={14} /> {tr("Choose a file…")}</button>
      <button type="button" className="gs-btn" onClick={() => folderInput.current.click()}><Upload size={14} /> {tr("Sentinel-2 folder…")}</button>
      {file?.s2 && <div style={{ flex: "0 1 220px", minWidth: 0 }}><Field label={tr("Area")}>{areaSelect}</Field></div>}
      {file && (
        <div style={{ display: "flex", gap: 7, flexWrap: "wrap", fontSize: "var(--font-size-sm)" }}>
          {stat(tr("File"), <bdi>{file.s2 ? file.name : file.file.name}</bdi>)}
          {stat(tr("Bands"), file.s2 ? file.roles.join(", ") : String(file.bands))}
          {!file.s2 && stat(tr("Size"), <bdi dir="ltr">{`${file.width.toLocaleString()} × ${file.height.toLocaleString()} px`}</bdi>)}
          {file.bits === 8 && reflective && stat(tr("Pixel values"), tr("8-bit"), true, tr("8-bit values: a picture or raw counts, not surface reflectance."))}
        </div>
      )}
    </div>
    <input ref={fileInput} type="file" multiple accept=".tif,.tiff,.jp2,.j2k" style={{ display: "none" }} onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
    <input ref={folderInput} type="file" webkitdirectory="" style={{ display: "none" }} onChange={(e) => { pickFiles(e.target.files); e.target.value = ""; }} />
    {file && (<>
      <div style={{ ...box, ...rule }}>
        {!file.s2 && (
          <div style={grow}><Field label={tr("Sensor")}>
            <select value={sensor} onChange={(e) => pickSensor(e.target.value)} style={wide} aria-label={tr("Sensor")}>
              {Object.entries(SENSORS).map(([k, s]) => <option key={k} value={k}>{tr(s.label)}</option>)}
            </select>
          </Field></div>
        )}
        {sens.reflectance && !file.meta && ( /* TASKS.csv #928; #5000: for a custom expression too; #4829: a .SAFE folder's metadata says it */
          <div style={grow}><Field label={tr("Pixel values")}>
            <select value={dnEnc} onChange={(e) => setDnEnc(e.target.value)} style={wide} aria-label={tr("How the file's pixel values become reflectance")}>
              <option value="auto">{tr("Guess from the values")}</option>
              {isCustom && <option value="raw">{tr("As stored")}</option>}
              {Object.entries(DN_ENCODINGS).map(([k, e]) => <option key={k} value={k}>{tr(e.label)}</option>)}
            </select>
          </Field></div>
        )}
        <div style={{ ...grow, flexGrow: 1.25 }}>{indexField}</div>
      </div>
      {about}
      {!fetchMode && !isCustom && file && !file.s2 && (
        <div>
          <div style={label}>{tr("Which file band is which")}</div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: 6 }}>
            {mapRoles.map((r) => (
              <label key={r} style={{ ...small, display: "flex", alignItems: "center", gap: 6 }}>{r}
                <select value={Number.isFinite(bandOf(r)) ? bandOf(r) : ""} onChange={(e) => setMapping((m) => ({ ...m, [r]: Number(e.target.value) }))} style={sel} aria-label={tr("File band for {r}", { r })}>
                  <option value="">—</option>
                  {Array.from({ length: file.bands }, (_, k) => <option key={k} value={k + 1}>{tr("band {v}", { v: k + 1 })}</option>)}
                </select>
              </label>
            ))}
          </div>
        </div>
      )}
      {fine}
    </>)}
    {foot}
  </>);
  const bandHint = !fetchMode && file && unmapped.length ? (file.s2 ? tr("No {bands} band.", { bands: unmapped.join(", ") }) /* #4829: no band selects */ : tr("Say which file band holds {unmapped}.", { unmapped: unmapped.join(", ") })) : !fetchMode && vegUnmapped.length ? tr("Map {v} for the vegetation mask, or untick it.", { v: vegUnmapped.join(", ") }) : "";
  const runLabel = busy ? (fetchMode ? tr("Fetching…") : tr("Computing…")) : fetchMode ? tr("Fetch and make the index") : tr("Make the index raster");
  const hint = busy ? "" : fetchMode ? (scene || none ? "" : tr("Find the scenes first.")) : !file ? tr("Choose a file first.") : bandHint;
  const steps = mode === "hyper"
    ? [{ key: "hyper", label: tr("Hyperspectral (EMIT)"), bodyStyle: { flexWrap: "nowrap", flex: "1 1 auto", minHeight: 0 }, render: () => <HyperspectralTab epsg={epsg} tie={tie} defaultElevation={defaultElevation} sourceEpsg={sourceEpsg} mapLayers={mapLayers} modes={modes} onImport={onImport} onClose={onClose} bare onPrimary={setHyperPrimary} />,
        primary: hyperPrimary || { label: tr("Make the map"), disabled: true } }]
    : [{ key: mode, label: tr("Spectral index"), render: fetchMode ? fetchPage : filePage, hint, primary: { label: runLabel, onClick: run, disabled: !canRun },
        secondary: fetchMode && source === "sentinel2" && onDrape ? { label: tr("Show the scene in true colour"), onClick: showColour, disabled: !scene || busy, title: tr("This scene in true colour, as a layer named with its date: what the index saw (snow, cloud, shadow).") } : null }];
  const help = mode !== "hyper" ? indexHelp : <><div>{emitNote()}</div>{Object.values(FEATURES).map((x) => <div key={x.label}><b>{tr(x.label)}</b><br />{tr(x.what)}</div>)}</>;
  const heading = tr("Spectral index");
  return (<>
    {/* TASKS.csv #968 — no backdrop close (#387: it holds a file, a scene, band choices); Esc or Close */}
    <StepDialog title={heading} onClose={onClose} steps={steps} at={0} onAt={() => {}} inlineHint help={help} error={error} width={mode === "hyper" ? "min(1180px, 95vw)" : "min(960px, 95vw)"} panelStyle={mode === "hyper" ? { height: "min(700px, 90vh)" } : null} />
    {drawing && (
      <BasemapView mode="draw" title={tr("Draw the area to fetch imagery for")} confirmLabel="Use this area" initialBboxLonLat={area?.bboxLonLat || null}
        lon={area ? (area.bboxLonLat[0] + area.bboxLonLat[2]) / 2 : undefined} lat={area ? (area.bboxLonLat[1] + area.bboxLonLat[3]) / 2 : undefined}
        onClose={() => setDrawing(false)} onConfirm={(b) => { setDrawn(b); setAreaId("drawn"); setScenes(null); setNone(null); setDrawing(false); }} />
    )}
  </>);
}
