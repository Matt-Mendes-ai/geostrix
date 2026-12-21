// TASKS.csv #4712 — the 3D View's sample loaders (the body of loadSample, bound to its project by #4656), moved out of ViewerModule.jsx
// as they were so they are not in the startup bundle: loaded on the first sample opened. The second argument is the bound setters (as
// before); the third, the viewer's values and refs the body read from its closure, passed at the call (the same render's values).
import { t as tr } from "../../lib/i18n.js";
import { errorNotice, notice } from "../../lib/notices.js";
import { loadSampleFiles } from "../../lib/desktop.js";
import { sampleProjectName } from "../../lib/sampleProjectName.js"; // TASKS.csv #1218
import { clampCellBudget } from "../../lib/estimationConsts.js";

export const loadSampleBound = async (which, { store, setNotices, setAssays, setAssayElements, addVoxelModel, addOmfObject, saveDcipLine, setLayers, setStoreCustomLayers, importSolidFile, untilShown }, { loadSampleProject, surfaceElements, assayElements, showOnLoad, sampleLithOnly, importStateRef, setTaskProgress, voxelCellBudget }) => {
  store.setProjectName(sampleProjectName(which, store.project?.name));
  // TASKS.csv #819 — Perk-Rocky is a surface-mapping project with no drillhole tables: its own loader only
  if (which === "perk") {
    try {
      const { loadPerkRocky, PERK_EPSG } = await import("../../lib/samplePerkRocky.js");
      if (store.project?.crsSet === false) { store.setEpsg(PERK_EPSG); setNotices((p) => [...p, notice("Project CRS set to {crs} (EPSG:{epsg}), the sample project's coordinate system.", { crs: "NAD83 / UTM zone 10N", epsg: PERK_EPSG })]); }
      else if (store.project?.epsg && Number(store.project.epsg) !== PERK_EPSG) setNotices((p) => [...p, notice("The sample project's coordinates are EPSG:{epsg} ({crs}), but this project is EPSG:{epsg2}: the holes will not line up with anything else in it. Load the sample into a new project.", { epsg: PERK_EPSG, crs: "NAD83 / UTM zone 10N", epsg2: store.project.epsg })]);
      const readFile = async (rel) => (await loadSampleFiles("perk_rocky", [rel]))[0];
      const notes = await loadPerkRocky(readFile, { addMapLayer: store.addMapLayer, addSurfaceStructureSet: store.addSurfaceStructureSet, addTerrain: store.addTerrain }, { projectEpsg: store.project?.crsSet === false ? PERK_EPSG : (store.project?.epsg || PERK_EPSG) });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("Couldn't load the sample project: {message}", { message: e.message }))]); }
    return;
  }
  if (which === "blake" || which === "osborne") { // TASKS.csv #2829; #2006 — a point survey + a grid, no drillhole tables: lib/samplePointGrid.js
    try { const { loadPointGridSample, POINT_GRID_DIRS } = await import("../../lib/samplePointGrid.js"); const notes = await loadPointGridSample(which, async (rel) => (await loadSampleFiles(POINT_GRID_DIRS[which], [rel]))[0], store, store.project); setNotices((p) => [...p, ...notes]); }
    catch (e) { setNotices((p) => [...p, errorNotice(tr("Couldn't load the sample project: {message}", { message: e.message }))]); }
    return;
  }
  if (which.startsWith("fi_") || which.startsWith("qc_")) { // TASKS.csv #3107 — the regional samples (map layers, surface samples, a terrain): lib/sampleRegional.js
    try {
      const { loadRegionalSample, REGIONAL_SAMPLES } = await import("../../lib/sampleRegional.js");
      const S = REGIONAL_SAMPLES[which], unset = store.project?.crsSet === false;
      if (unset && !S.queue) { store.setEpsg(S.epsg); setNotices((p) => [...p, notice("Project CRS set to {crs} (EPSG:{epsg}), the sample project's coordinate system.", { crs: S.crs, epsg: S.epsg })]); }
      if (S.queue) await loadSampleProject(which); // its collars and surveys, through the normal import queue (which sets the CRS)
      if (S.queue && !(await untilShown())) return; // #4656 — its project's CRS and elements, read below
      const notes = await loadRegionalSample(which, async (rel) => (await loadSampleFiles(S.dir, [rel]))[0], { addMapLayer: store.addMapLayer, addTerrain: store.addTerrain, addSurfaceStructureSet: store.addSurfaceStructureSet, setSurfaceSamples: store.setSurfaceSamples, setSurfaceElements: store.setSurfaceElements, setProjectDataCredit: store.setProjectDataCredit /* #5215 B5: the sample's credit */ },
        { projectEpsg: unset ? S.epsg : (store.project?.epsg || S.epsg), existingSurfaceElements: surfaceElements });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("Couldn't load the sample project: {message}", { message: e.message }))]); }
    return;
  }
  if (which === "mount_raymond") { // TASKS.csv #3107 — GSC bedrock mapping on a terrain, no drillhole tables: lib/sampleMountRaymond.js
    try {
      const { loadMountRaymond, RAYMOND_EPSG, RAYMOND_CRS_NAME } = await import("../../lib/sampleMountRaymond.js");
      if (store.project?.crsSet === false) { store.setEpsg(RAYMOND_EPSG); setNotices((p) => [...p, notice("Project CRS set to {crs} (EPSG:{epsg}), the sample project's coordinate system.", { crs: RAYMOND_CRS_NAME, epsg: RAYMOND_EPSG })]); }
      const notes = await loadMountRaymond(async (rel) => (await loadSampleFiles("mount_raymond", [rel]))[0], { addMapLayer: store.addMapLayer, addSurfaceStructureSet: store.addSurfaceStructureSet, addTerrain: store.addTerrain }, { projectEpsg: store.project?.crsSet === false ? RAYMOND_EPSG : (store.project?.epsg || RAYMOND_EPSG) });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("Couldn't load the sample project: {message}", { message: e.message }))]); }
    return;
  }
  const ok = await loadSampleProject(which);
  if (ok && !(await untilShown())) return; // #4656 — the extras read this project (its CRS, its elements): wait until it is shown
  if (ok && which !== "wa_uranium" && (which.startsWith("wa_") || which.startsWith("qld_") || which.startsWith("yk_" /* #3496 */) || which.startsWith("gsq_" /* #4056 */) || which === "geomet" /* #2006 */)) { // TASKS.csv #3107 — assays, surface samples, downhole logs and a grid: lib/sampleWa.js
    try {
      const { loadWaSampleExtras, WA_SAMPLES } = await import("../../lib/sampleWa.js");
      if (WA_SAMPLES[which].showFirst) showOnLoad.current = WA_SAMPLES[which].showFirst; // #3588 (1) — before the load: the element is switched on when its assays land
      const notes = await loadWaSampleExtras(which, async (rel) => (await loadSampleFiles(WA_SAMPLES[which].dir, [rel]))[0], { setAssays, setAssayElements, setSurfaceSamples: store.setSurfaceSamples, setSurfaceElements: store.setSurfaceElements, addCustomLayer: (l) => { if (sampleLithOnly.led()) sampleLithOnly.hideCustom(l.id); /* #4039 */ setStoreCustomLayers((p) => [...(p || []), l]); }, addRaster: store.addRaster, setProjectDataCredit: store.setProjectDataCredit /* #3496 */, setTaskProgress /* #3539 */ },
        { existingElements: assayElements, existingSurfaceElements: surfaceElements, project: importStateRef.current?.project || store.project });
      setNotices((p) => [...p, ...notes]);
      if (which.startsWith("gsq_")) { // TASKS.csv #4105 — after the holes and their assays: the sample's geophysics and mapping, no dialog (lib/sampleGsqGeophysics.js)
        const { loadGsqGeophysics } = await import("../../lib/sampleGsqGeophysics.js");
        const g = await loadGsqGeophysics(which, async (rel) => (await loadSampleFiles(WA_SAMPLES[which].dir, [rel]))[0], { saveDcipLine, setLayers, updateGeophysSurvey: store.updateGeophysSurvey, addBoundary: store.addBoundary, addMapLayer: store.addMapLayer, addSurfaceStructureSet: store.addSurfaceStructureSet, addCustomLayer: (l) => { if (sampleLithOnly.led()) sampleLithOnly.hideCustom(l.id); setStoreCustomLayers((q) => [...(q || []), l]); } },
          { projectEpsg: importStateRef.current?.project?.epsg || store.project?.epsg || WA_SAMPLES[which].epsg, label: WA_SAMPLES[which].label, importSolid: importSolidFile });
        setNotices((p) => [...p, ...g.notes]);
      }
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("Couldn't load the sample project: {message}", { message: e.message }))]); }
    return;
  }
  if (ok && which === "silvertip") { // TASKS.csv #1346 — assays and surface samples
    try {
      const { loadSilvertipExtras } = await import("../../lib/sampleSilvertip.js");
      const notes = await loadSilvertipExtras(async (rel) => (await loadSampleFiles("silvertip", [rel]))[0], { setAssays, setAssayElements, setSurfaceSamples: store.setSurfaceSamples, setSurfaceElements: store.setSurfaceElements }, { existingElements: assayElements, existingSurfaceElements: surfaceElements });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("The Silvertip sample's assays and surface samples could not be loaded: {message}", { message: e.message }))]); }
    return;
  }
  if (ok && which === "wa_uranium") { // TASKS.csv #2168 — assays into Geochem, the gamma log as a numeric custom layer (the store hydrates its group)
    try {
      const { loadWaUraniumExtras } = await import("../../lib/sampleWaUranium.js");
      const notes = await loadWaUraniumExtras(async (rel) => (await loadSampleFiles("wa_uranium", [rel]))[0], { setAssays, setAssayElements, addCustomLayer: (l) => { if (sampleLithOnly.led()) sampleLithOnly.hideCustom(l.id); /* #4039 */ setStoreCustomLayers((p) => [...(p || []), l]); } }, { existingElements: assayElements });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("The WA uranium sample's assays and gamma log could not be loaded: {message}", { message: e.message }))]); }
    return;
  }
  if (ok && which === "harry") { // TASKS.csv #1124 — Harry's assays into Geochem with the drillhole tables
    try {
      const { loadHarryAssays } = await import("../../lib/sampleHarry.js");
      const notes = await loadHarryAssays(async (rel) => (await loadSampleFiles("harry_property", [rel]))[0], { setAssays, setAssayElements }, { existingElements: assayElements });
      setNotices((p) => [...p, ...notes]);
    } catch (e) { setNotices((p) => [...p, errorNotice(tr("Harry assays could not be loaded: {message}", { message: e.message }))]); }
  }
  if (!ok || which !== "woodjam") return;
  try {
    const { loadWoodjamExtras, WOODJAM_EPSG } = await import("../../lib/sampleWoodjam.js");
    const readFile = async (rel) => (await loadSampleFiles("woodjam", [rel]))[0];
    const notes = await loadWoodjamExtras(readFile, { setAssays, setAssayElements, addVoxelModel, addOmfObject, saveDcipLine },
      { projectEpsg: importStateRef.current?.project?.epsg || WOODJAM_EPSG, maxCells: clampCellBudget(voxelCellBudget) || undefined, existingElements: assayElements }); // existingElements: #722
    setNotices((p) => [...p, ...notes]);
  } catch (e) { setNotices((p) => [...p, errorNotice(tr("The Woodjam sample's assays, IP and ZTEM could not be loaded: {message}", { message: e.message }))]); } // #739
};
