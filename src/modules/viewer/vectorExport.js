// TASKS.csv #4712 — the 3D View's five vector writers (Shapefile, GeoPackage, KML / GeoJSON, DXF, GOCAD), moved out of ViewerModule.jsx as they
// were (same text, same indentation) so they are not in the startup bundle: loaded on the first export. c: the viewer's project, setNotices and
// buildVectorFeatures, as they were in its closure at the click.
import { t as tr } from "../../lib/i18n.js";
import { errorNotice, notice, appendNotice, asFailure } from "../../lib/notices.js";
import { saveFile } from "../../lib/desktop.js";
import { loadGpkg } from "../../lib/viewer/importHelpersCore.js";
import { crsCell } from "../../lib/crsCell.js";
import { lockedSave, saveError } from "../../lib/describeError.js"; // TASKS.csv #5217 B4

export function vectorExporters({ project, setNotices, buildVectorFeatures }) {
  const exportVectorShapefile = async (kind, key, label, built = null) => { // built: #1025 — a map layer / boundary / sample set
    const { features, geomType } = built || await buildVectorFeatures(kind, key);
    if (!features.length) { setNotices((p) => [...p, asFailure(notice("Nothing to export for \"{label}\" — no rows with usable/desurveyed coordinates.", { label }))]); return; }
    try {
      const { buildShapefileZip } = await import("../../lib/shapefile.js"); // #552 — on demand
      const tx = await import("../../lib/tiedExport.js"), ex = project?.crsSet === false && !tx.tieOf(project) ? null : await tx.exportCrs(project); if (!ex && project?.crsSet !== false) return; const epsg = ex?.epsg ?? null; // #1021; #2295: no CRS = no .prj; #2322: a tied grid through its tie
      const zipBytes = buildShapefileZip({ features: tx.featuresToWorld(features, ex?.tie), geomType, epsg, baseName: label, keepFieldCase: !!built, flat: !!built?.flat, credit: project?.dataCredit /* #3659 */ }); // #1025; #1246 — a map layer keeps its field names
      const res = await saveFile({ quiet: true, // TASKS.csv #576 — awaited: success only when it was written
        suggestedName: `${label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.zip`,
        threeD: !built?.flat, filters: [{ name: "Shapefile (zipped)", extensions: ["zip"] }],
        content: zipBytes /* #1040 bytes */,
      });
      if (!res?.ok) { if (res?.error) throw saveError(res); return; } // cancelled: say nothing
      setNotices((p) => [...p, appendNotice(notice("Exported {features} feature(s) from \"{label}\" as a shapefile (.zip — .shp/.shx/.dbf{v}).", { features: features.length, label, v: project?.epsg ? tr("/.prj") : "" }), tx.bearingAttributeNote(features, ex?.tie) /* #3187 */)]);
    } catch (err) {
      setNotices((p) => [...p, lockedSave(err) || errorNotice(tr("Shapefile export failed: {message}", { message: err.message }))]);
    }
  };

  // TASKS.csv #191 — user request: "let's do those 3" (GeoPackage export was the previously-disabled
  // context menu item — "needs an in-browser SQLite writer" — now built on sql.js, see src/lib/gpkg.js).
  const exportVectorGeoPackage = async (kind, key, label, built = null) => { // built: #1025 — a map layer / boundary / sample set
    const { features, geomType } = built || await buildVectorFeatures(kind, key);
    if (!features.length) { setNotices((p) => [...p, asFailure(notice("Nothing to export for \"{label}\" — no rows with usable/desurveyed coordinates.", { label }))]); return; }
    try {
      const tableName = label.replace(/[^a-zA-Z0-9_]+/g, "_") || "layer";
      const tx = await import("../../lib/tiedExport.js"), ex = project?.crsSet === false && !tx.tieOf(project) ? null : await tx.exportCrs(project); if (!ex && project?.crsSet !== false) return; const epsg = ex?.epsg ?? null; // #1021; #2295: srs -1; #2322: a tied grid through its tie
      const gpkgBytes = await (await loadGpkg()).buildGeoPackage([{ name: tableName, features: tx.featuresToWorld(features, ex?.tie), geomType, epsg, credit: project?.dataCredit /* #3659 */ }]); // #439 lazy
      const res = await saveFile({ quiet: true, // TASKS.csv #576 — awaited: success only when it was written
        suggestedName: `${label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.gpkg`,
        threeD: !built?.flat, filters: [{ name: "GeoPackage", extensions: ["gpkg"] }],
        content: gpkgBytes /* #1040 bytes */,
      });
      if (!res?.ok) { if (res?.error) throw saveError(res); return; } // cancelled: say nothing
      setNotices((p) => [...p, appendNotice(notice("Exported {features} feature(s) from \"{label}\" as a GeoPackage (.gpkg).", { features: features.length, label }), tx.bearingAttributeNote(features, ex?.tie) /* #3187 */)]);
    } catch (err) {
      setNotices((p) => [...p, lockedSave(err) || errorNotice(tr("GeoPackage export failed: {message}", { message: err.message }))]);
    }
  };

  // TASKS.csv #1025 (review #1016) — map layers, boundaries / claims, surface samples: Shapefile / GeoPackage / DXF
  // through the writers above, KML (WGS84) and CSV; the features come from lib/overlayExport.js (on demand)
  const exportVectorKML = async (label, built, kmlOpts = {}, fmt = "kml") => { // fmt "geojson": #2759
    if (!built.features.length) { setNotices((p) => [...p, asFailure(notice("Nothing to export for \"{label}\" — no rows with usable/desurveyed coordinates.", { label }))]); return; }
    try {
      const tx = await import("../../lib/tiedExport.js"), ex = await tx.exportCrs(project); if (!ex) return; const epsg = ex.epsg; // #1021; #2322 — a tied local grid: through its tie
      const ox = await import("../../lib/overlayExport.js");
      const toLonLat = tx.lonLatThrough(ex.tie, await ox.lonLatTransform(epsg));
      if (!toLonLat) throw new Error(tr("EPSG:{epsg} cannot be converted to latitude / longitude.", { epsg }));
      const gj = fmt === "geojson", ext = gj ? "geojson" : "kml";
      const res = await saveFile({ quiet: true, suggestedName: `${label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.${ext}`, threeD: false, filters: [{ name: gj ? "GeoJSON" : "KML", extensions: [ext] }], content: gj ? ox.featuresToGeoJson(built, { name: label, toLonLat }) : ox.featuresToKml(built, { name: label, toLonLat, ...kmlOpts }) });
      if (!res?.ok) { if (res?.error) throw saveError(res); return; }
      setNotices((p) => [...p, gj ? notice("Exported {features} feature(s) from \"{label}\" as GeoJSON (WGS84 longitude / latitude).", { features: built.features.length, label }) : notice("Exported {features} feature(s) from \"{label}\" as KML (WGS84 latitude / longitude).", { features: built.features.length, label })]);
    } catch (err) {
      setNotices((p) => [...p, lockedSave(err) || errorNotice(fmt === "geojson" ? tr("GeoJSON export failed: {message}", { message: err.message }) : tr("KML export failed: {message}", { message: err.message }))]);
    }
  };

  // TASKS.csv #128 — DXF export, the CAD/GIS interop format surveyors and mine planners actually work
  // in day to day, alongside Shapefile/GeoPackage above. Same buildVectorFeatures() data path, just a
  // third output format. Elevations are written (#408) and the file is consistent R12 (#578), per src/lib/dxf.js.
  const exportVectorDXF = async (kind, key, label, built = null) => { // built: #1025 — a map layer / boundary / sample set
    const { features, geomType } = built || await buildVectorFeatures(kind, key);
    if (!features.length) { setNotices((p) => [...p, asFailure(notice("Nothing to export for \"{label}\" — no rows with usable/desurveyed coordinates.", { label }))]); return; }
    try {
      // #1060 — one DXF layer per logged value, structure picks labelled dip/ddd: lib/viewer/vectorFeatures.js (#1017, tested)
      const { vectorDxfText } = await import("../../lib/viewer/vectorDxf.js"); // #552 — on demand
      const { text: dxfText, perValue: valueLayer, picks: pickLabel, unknownZ } = vectorDxfText({ features, geomType }, { kind, key, built, label, crs: crsCell(project), credit: project?.dataCredit /* #3717 */ });
      const res = await saveFile({ quiet: true, // TASKS.csv #576 — awaited: success only when it was written
        suggestedName: `${label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.dxf`,
        threeD: !built?.flat, filters: [{ name: "DXF", extensions: ["dxf"] }],
        content: dxfText,
      });
      if (!res?.ok) { if (res?.error) throw saveError(res); return; } // cancelled: say nothing
      setNotices((p) => [...p, notice(unknownZ /* #5740 */ ? "Exported {features} feature(s) from \"{label}\" as a DXF (.dxf, R12). {n} point(s) had no elevation and are written at 0. A DXF carries only layer names{v}: use Shapefile or GeoPackage for every attribute." : "Exported {features} feature(s) from \"{label}\" as a DXF (.dxf, R12, elevations kept). A DXF carries only layer names{v}: use Shapefile or GeoPackage for every attribute.", { n: unknownZ, features: features.length, label, v: valueLayer ? tr(" (one per logged value{v2})", { v2: pickLabel ? tr(", picks labelled dip/dip direction") : "" }) : "" })]); // #1060
    } catch (err) {
      setNotices((p) => [...p, lockedSave(err) || errorNotice(tr("DXF export failed: {message}", { message: err.message }))]);
    }
  };
  // TASKS.csv #2631 — GOCAD ASCII: points as a VSet (.vs) with the numeric attributes as properties, lines as a PLine (.pl); lib/gocadWrite.js
  const exportVectorGocad = async (kind, key, label, built = null) => {
    const { features, geomType } = built || await buildVectorFeatures(kind, key);
    if (!features.length) { setNotices((p) => [...p, asFailure(notice("Nothing to export for \"{label}\" — no rows with usable/desurveyed coordinates.", { label }))]); return; }
    try {
      const tx = await import("../../lib/tiedExport.js"), ex = project?.crsSet === false && !tx.tieOf(project) ? null : await tx.exportCrs(project); if (!ex && project?.crsSet !== false) return; // as the Shapefile export: a tied grid through its tie, no CRS = 'Default'
      const { vectorGocadText } = await import("../../lib/viewer/vectorGocad.js");
      const g = vectorGocadText({ features: tx.featuresToWorld(features, ex?.tie), geomType }, { label, epsg: ex?.epsg ?? null, crs: crsCell(project), credit: project?.dataCredit /* #3717 */ });
      const res = await saveFile({ quiet: true, suggestedName: `${label.replace(/[^a-z0-9_-]+/gi, "_").toLowerCase()}.${g.ext}`, threeD: !built?.flat, filters: [{ name: g.ext === "vs" ? "GOCAD VSet" : "GOCAD PLine", extensions: [g.ext] }], content: g.text });
      if (!res?.ok) { if (res?.error) throw saveError(res); return; }
      setNotices((p) => [...p,
        g.ext === "pl" ? notice("Exported {n} line(s) from \"{label}\" as a GOCAD PLine (.pl).", { n: g.count, label })
          : g.properties.length ? notice("Exported {n} point(s) from \"{label}\" as a GOCAD VSet (.vs), with these numeric attributes as properties: {props}.", { n: g.count, label, props: g.properties.slice(0, 24).join(", ") + (g.properties.length > 24 ? ", …" : "") }) // #5741
            : notice("Exported {n} point(s) from \"{label}\" as a GOCAD VSet (.vs).", { n: g.count, label }),
        ...(g.zMissing ? [asFailure(notice("{n} vertex/vertices of \"{label}\" have no elevation: written at 0 in the GOCAD file.", { n: g.zMissing, label }))] : [])]);
    } catch (err) {
      setNotices((p) => [...p, lockedSave(err) || errorNotice(tr("GOCAD export failed: {message}", { message: err.message }))]);
    }
  };
  return { exportVectorShapefile, exportVectorGeoPackage, exportVectorKML, exportVectorDXF, exportVectorGocad };
}
