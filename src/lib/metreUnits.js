// TASKS.csv #5334 — GeoStrix keeps hole depths and elevations in metres. In a project whose CRS is in feet (US State Plane) easting and northing are
// feet: a 200 m hole at 45 degrees reached 43 m on the ground, and a 100 m cube read 10,763,868 m3 and 29.06 Mt for 2.70 Mt. The ONE check every
// panel, notice and export asks before it gives a volume, a tonnage, a metal content or a strip ratio.
import { epsgRegistryLoaded, getProj4DefSync, isMetricProjectedEpsg } from "./crsDefs.js";

const FT = 0.3048, US_FT = 1200 / 3937;
// metres in one unit of a projected CRS's easting / northing: 1, 0.3048 (ft), 0.3048006 (US survey ft)...; null for degrees or an unknown code
export function metresPerUnit(epsg) {
  const def = epsg ? getProj4DefSync(epsg) : null;
  if (!def || /\+proj=longlat/.test(def)) return null;
  const to = /\+to_meter=([\d.eE+-]+)/.exec(def);
  if (to) return Number(to[1]) || null;
  const u = /\+units=(\S+)/.exec(def)?.[1] || "m";
  return { m: 1, ft: FT, "us-ft": US_FT, km: 1000 }[u] ?? null;
}
export const isFootCrs = (epsg) => { const k = metresPerUnit(epsg); return k != null && k > 0.3 && k < 0.31; };

let open = null; // the open project (store.jsx keeps it here), for the notices and exports that are not handed one
export const setUnitsProject = (project) => { open = project || null; };
const crsOf = (project) => (project && project.crsSet !== false && project.epsg ? project.epsg : null); // an unset CRS is a placeholder (#615)

export const inFeet = (project = open) => !!crsOf(project) && isFootCrs(crsOf(project));
// true when volumes, tonnes, metal and strip ratios must not be given: the CRS is in feet or degrees, or its code is not known YET (the EPSG
// registry loads just after the start). A code the registry does not hold is left as it was.
export function figuresOff(project = open) {
  const epsg = crsOf(project), m = epsg ? isMetricProjectedEpsg(epsg) : true;
  return m === false || (m === null && !epsgRegistryLoaded());
}
// a volume, tonnage, metal content or strip ratio as shown: the text itself, or a dash where it is withheld (the banner says why)
export const fig = (text) => (figuresOff() ? "—" : text);
// the unit of a map distance, and how many metres one is
export const mapUnit = (project = open) => (inFeet(project) ? "ft" : "m");
export const mapUnitMetres = (project = open) => (inFeet(project) ? metresPerUnit(crsOf(project)) : 1);

// a tool given only in a metric project: lazy(() => import("./X.jsx").then(metresOnly)); the wrapper loads with the tool, not at the start
export const metresOnly = (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnly(m));
export const metresOnlyDialog = (title) => (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnlyDialog(title)(m));

// TASKS.csv #5340 — the label (or hint) of distances typed across the ground, which are used in the project's unit: its own "m" reads ft. Only
// for text whose every metre is across the ground; depths and elevations stay m.
export const acrossLabel = (text, project) => (inFeet(project) ? String(text).replace(/(?<![\p{L}\p{N}{])[m\u0645](?![\p{L}\p{N}}])/gu, "ft") : text);

// TASKS.csv #5367 — points with their easting and northing in metres, for anything that makes an angle or a slope of them with the elevations
// (metres already). A metric project gets the same array back.
export const inMetresXY = (points, project) => { const k = mapUnitMetres(project); return k === 1 ? points : (points || []).map((p) => ({ ...p, x: p.x * k, y: p.y * k })); };
