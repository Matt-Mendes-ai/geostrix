// TASKS.csv #5334 — GeoStrix keeps hole depths and elevations in metres. In a project whose CRS is in feet (US State Plane) easting and northing are
// feet: a 200 m hole at 45 degrees reached 43 m on the ground, and a 100 m cube read 10,763,868 m3 and 29.06 Mt for 2.70 Mt. The ONE check every
// panel, notice and export asks before it gives a volume, a tonnage, a metal content or a strip ratio.
import { getProj4DefSync, isMetricProjectedEpsg } from "./crsDefs.js";

const FT = 0.3048, US_FT = 1200 / 3937;
// metres in one unit of a projected CRS's easting / northing: 1, 0.3048 (ft), 0.3048006 (US survey ft)...; null for degrees or an unknown code
export function metresPerUnit(epsg) {
  const def = epsg ? getProj4DefSync(epsg) : null;
  if (!def || /\+proj=longlat/.test(def)) return null;
  const to = /\+to_meter=([\d.eE+-]+)/.exec(def);
  if (to) return Number(to[1]) || null;
  const u = /\+units=(\S+)/.exec(def)?.[1] || "m";
  return { m: 1, ft: FT, "us-ft": US_FT, link: 0.201168, km: 1000 }[u] ?? null;
}
export const isFootCrs = (epsg) => { const k = metresPerUnit(epsg); return k != null && k > 0.3 && k < 0.31; };

let open = null; // the open project (store.jsx keeps it here), for the notices and exports that are not handed one
export const setUnitsProject = (project) => { open = project || null; };
const crsOf = (project) => (project && project.crsSet !== false && project.epsg ? project.epsg : null); // an unset CRS is a placeholder (#615)

export const inFeet = (project = open) => !!crsOf(project) && isFootCrs(crsOf(project));
// TASKS.csv #5355 — the codes of epsgRegistry.json in feet, degrees or another unit but metres, for the time before that file is read (or when it cannot be): a project
// in British National Grid or Lambert-93 waited for it with its volumes withheld, and nothing redrew them. Base 36: the step from the last code, then
// +n / *n for n more codes 1 / 2 apart. test/footProject5334.test.mjs compares it with the registry and prints the new list.
export const NOT_METRES = "1le 1y n+1 18 i+l 3+17 p fd+l 3+13 y+4 o 2 2e 9 2 b 12 65*2 13 3 a+l 3+5 5+2 2+4 k*4 3*b 3*j 7+a c*4 3 5 2 5 3*e 4*c 4*4 1 2+1 2+1 3*3 4*2 s+b e+7 1n 2 3 1t h 2d+1 v n t 6 13+4 3+c 2+u 2+3 2+6 4+d 3+l 2 2+3 4+l 2 2+2 2+1 4+9 2+1 2+2 2+1 3+1 2 2+7 2+a 2+1 3 2 23+e 5+f 5+1 g+2 6 7 5 8 7 1t 3 16+g 3+b 2+1 3+3 2+3 2 b+g 2+5 2+2 2+18 2+x 10+3 2 3 4+2 2+1 2+1 2+1 25 2+1 31 3b 2o+1 4 d 6 c 1o g e 6 5 6 2 8 c 1m d 3 5 h z 3 j f r+1 4 u+2 l 8+1 q 5p 6q+1 6 1u+1 5 2w 7 4 3 14 q e*4 3*b 3*j 5*6 3*4 3 5 4*n 3*5 4*4 3*8 3*3 7+2 6 z 12 25*c 6*d 6*9 5 c+3 2 2 5 2 t 2 15 h 7 19*3 g+d 3 b 2 x+9 4+1 3 3 3b*1k 3 5y+1m 12 3 34 2b 5 45+1 6+1 n+2 i 5 2 3*12 5 3 2 3 4 4 4 3*5 3 3 4 4 2 6 5 3 6 3 3 3 1l*i 3 t*2 3 14+1 3 2f+b 2 2+3 2+2 5 3w 9 5 3b 16 s c 2 5 16 n+s 3 3 3 3 2 3 2 y+4 2+a 3 3 1t 8 5 2n 3 2 15 5 a o v 8 8 4 j 1e h 4+1 20 45 6 11 9+1 6 3 5 e 2 3 2 2a 5 1w p 5 5 g 4o h 3 7 6 5 8 5 5 5 5 5 8 c 3 4 4 5 3 4 5 7 f 6 2 3 2 g h+1 1w 1i 7 6 z 1j z h 5 b w 2 h z e j 4 j 4 6 9 7 o i b f h 6 c+6 p b 4 3 9 c+7 1k 6xq 8 5 2if+w lb 7i+4 8 1t7+1 2+e 2+c 6+l 4+8 1c+n bp+1 28s 1e1+2 2+c 2+9 2+1 2+2 2+l 6+3 w 1t+3 dt+3";
let others = null;
function notMetres(epsg) {
  if (!others) {
    others = new Set(); let c = 0;
    for (const q of NOT_METRES.split(" ")) {
      const [step, more] = q.split(/[+*]/);
      others.add(c += parseInt(step, 36));
      for (let n = parseInt(more || 0, 36); n > 0; n--) others.add(c += q.includes("*") ? 2 : 1);
    }
  }
  return others.has(Number(epsg));
}
// true when volumes, tonnes, metal and strip ratios must not be given: the CRS is in feet or degrees. The answer never waits for the EPSG registry;
// a code nobody knows is left as it was.
export function figuresOff(project = open) {
  const epsg = crsOf(project), m = epsg ? isMetricProjectedEpsg(epsg) : true;
  return m === false || (m === null && notMetres(epsg));
}
// a volume, tonnage, metal content or strip ratio as shown: the text itself, or a dash where it is withheld (the banner says why)
export const fig = (text) => (figuresOff() ? "—" : text);
// the unit of a map distance, and how many metres one is
// TASKS.csv #5366 — never "m" for a CRS that is not in metres: its own unit (ft, yd, km, °), or "" where that is not known (links, or before the EPSG
// registry is read). A code nobody knows, or no CRS, stays "m".
export function mapUnit(project = open) {
  if (!figuresOff(project)) return "m";
  const k = metresPerUnit(crsOf(project));
  if (k == null) return isMetricProjectedEpsg(crsOf(project)) === false ? "°" : "";
  return isFootCrs(crsOf(project)) ? "ft" : k > 0.91 && k < 0.92 ? "yd" : k === 1000 ? "km" : "";
}
export const mapUnitMetres = (project = open) => metresPerUnit(crsOf(project)) ?? 1;
// a map distance with its unit: "500 ft", "500" where the unit is not known; null in a metric project (each caller writes m / km its own way)
export function otherUnit(n) {
  const u = mapUnit();
  return u === "m" ? null : u === "°" ? `${n}°` : u ? `${n} ${u}` : String(n);
}

// a tool given only in a metric project: lazy(() => import("./X.jsx").then(metresOnly)); the wrapper loads with the tool, not at the start
export const metresOnly = (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnly(m));
export const metresOnlyDialog = (title) => (m) => import("../components/MetresOnly.jsx").then((x) => x.metresOnlyDialog(title)(m));

// TASKS.csv #5340 — the label (or hint) of distances typed across the ground, which are used in the project's unit: its own "m" reads ft. Only
// for text whose every metre is across the ground; depths and elevations stay m.
export const acrossLabel = (text, project) => (inFeet(project) ? String(text).replace(/(?<![\p{L}\p{N}{])[m\u0645](?![\p{L}\p{N}}])/gu, "ft") : text);

// TASKS.csv #5367 — points with their easting and northing in metres, for anything that makes an angle or a slope of them with the elevations
// (metres already). A metric project gets the same array back.
export const inMetresXY = (points, project) => { const k = mapUnitMetres(project); return k === 1 ? points : (points || []).map((p) => ({ ...p, x: p.x * k, y: p.y * k })); };

// TASKS.csv #5352 — a distance across the ground with the project's unit ("25 m", "82 ft", "82" where the unit is not known); and a sentence whose own
// metres are all across the ground, its unit set before the values go in, so an "m" inside a name stays.
export const across = (n) => `${n} ${mapUnit()}`.trim();
export const acrossFilled = (text, vars) => acrossLabel(text).replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m));
// a distance an AI app gives or is given in metres, as the panes take it (the project's unit); the same number in a metre project
export const fromMetres = (m) => { const k = mapUnitMetres(); return k === 1 ? m : +(m / k).toPrecision(6); };
