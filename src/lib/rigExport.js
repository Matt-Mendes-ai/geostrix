// TASKS.csv #397 — planned holes for the rig and the field crew. The CSV export had grid azimuth only;
// aligning a rig and staking a collar need latitude/longitude and the azimuth against TRUE north (gyro,
// GPS compass) and MAGNETIC north (a handheld compass), which differ from grid north by the grid
// convergence and the magnetic declination (IGRF-14, already used by #396). KML (Google Earth, phones) and
// GPX (handheld GPS) carry the collars, and KML also the collar-to-toe line.
// TASKS.csv #1017 — the hole's whole planned trace in plan (lift and drift included, not a straight collar-to-toe chord),
// in the KML and as a GPX track too.
//
// Pure: reprojection + IGRF, no UI. `trace(hole)` gives the hole's world polyline ({x, y, z}) for the toe.
import { reprojectXY } from "./reproject.js";
import { azimuthToGridOffset, wrap360, setIgrfModule } from "./azimuthRef.js";
import * as igrf from "./igrf.js"; // #552 — this module is loaded on demand, so it brings IGRF with it
import { colors } from "./theme.js"; // TASKS.csv #1121
import { missDistanceToTarget } from "./holePlanning.js"; // TASKS.csv #1459
import { dipPrinted } from "./dipText.js"; // TASKS.csv #3878
import { metresBlock } from "./metresBlock.js"; // TASKS.csv #5362
setIgrfModule(igrf);

const r7 = (v) => (Number.isFinite(v) ? Number(v.toFixed(7)) : "");
const r2 = (v) => (Number.isFinite(v) ? Number(v.toFixed(2)) : "");

export function rigRows(holes, epsg, isoDate, traceOf) {
  const trace = metresBlock() ? () => [] : traceOf; // TASKS.csv #5362: toe, target depth and miss come from the path, wrong in feet
  return holes.map((h) => {
    const pts = trace(h) || [];
    const toe = pts.length ? pts[pts.length - 1] : null;
    const ll = reprojectXY(h.x, h.y, epsg, 4326);
    const tll = toe ? reprojectXY(toe.x, toe.y, epsg, 4326) : null;
    const mag = azimuthToGridOffset("magnetic", h.x, h.y, epsg, isoDate); // grid = magnetic + D + c
    const conv = mag?.convergence ?? azimuthToGridOffset("true", h.x, h.y, epsg)?.convergence;
    // TASKS.csv #1459 (review #1352) — the design assumptions travel with the hole: an aim-off hole (Az 12 / Dip -80 for a
    // target that is not on that line) reached the rig with no lift, drift or target, so nothing said why it was aimed so.
    // Where the target falls along the planned (curved) trace, how far the hole runs past it and how close it passes.
    const tgt = h.target && [h.target.x, h.target.y, h.target.z].every(Number.isFinite) ? h.target : null;
    const hit = tgt && pts.length ? missDistanceToTarget(pts, tgt) : null;
    // TASKS.csv #2454 (review #2325, WA uranium) — a vertical hole (dip within 0.05° of 90, no lift or drift) has no bearing: its true and magnetic
    // azimuths are left blank and the KML / GPX text says 'Vertical' (it read '359.61° true, 357.8° magnetic' as a set-up instruction)
    const vertical = Math.abs(Math.abs(Number(h.dip)) - 90) <= 0.05 && !(Number(h.lift) || 0) && !(Number(h.drift) || 0);
    return {
      name: h.name || "", hole_type: h.type || "" /* #2581 — which rig */, x: h.x, y: h.y, z: h.z,
      lat: r7(ll?.y), lon: r7(ll?.x),
      azimuth_grid: r2(h.azimuth),
      azimuth_true: Number.isFinite(conv) && !vertical ? r2(wrap360(h.azimuth - conv)) : "",
      azimuth_magnetic: mag && !vertical ? r2(wrap360(h.azimuth - mag.offset)) : "",
      declination_deg: mag ? r2(mag.declination) : "", convergence_deg: Number.isFinite(conv) ? r2(-conv) : "", // TASKS.csv #3610 — the usual sign, as Maps prints it (negative west of the central meridian, northern hemisphere)
      // TASKS.csv #2978 (4) — the sign convention, in the file: convergence is the bearing of true north in the grid (grid = true + convergence;
      // the (lambda - lambda0) sin(phi) formula has the other sign), declination east-positive. #3610: the COLUMN is grid convergence, the usual sign
      // (grid north's angle from true north: true = grid + convergence_deg), as Maps > Project CRS prints it; it was the bearing of true north (the opposite)
      azimuth_rule: Number.isFinite(conv) ? (mag ? "true = grid + convergence_deg; magnetic = true - declination_deg" : "true = grid + convergence_deg") : "",
      declination_date: mag ? isoDate : "",
      dip: h.dip, length: h.length,
      // TASKS.csv #1835 — where the collar's z came from (typed / picked on the view / a collar / solved on the terrain), and the target the hole was solved to (#1456 keeps it on the hole)
      z_source: h.zSource || "",
      target_x: h.target ? r2(h.target.x) : "", target_y: h.target ? r2(h.target.y) : "", target_z: h.target ? r2(h.target.z) : "",
      lift_deg_per_100m: r2(Number(h.lift) || 0), drift_deg_per_100m: r2(Number(h.drift) || 0), // #1459 — lift > 0 flattens, drift > 0 turns clockwise
      target_depth_m: hit ? r2(hit.md) : "", past_target_m: hit ? r2((Number(h.length) || 0) - hit.md) : "", target_miss_m: hit ? r2(hit.distance) : "",
      toe_x: toe ? r2(toe.x) : "", toe_y: toe ? r2(toe.y) : "", toe_z: toe ? r2(toe.z) : "",
      toe_lat: r7(tll?.y), toe_lon: r7(tll?.x),
      notes: h.notes || "", reason: h.reason || "", // reason: #6001, the geologist's own
    };
  }).map((row, i) => {
    // #1017 — the trace in lon / lat, kept off the CSV columns (non-enumerable: Papa.unparse and Object.keys skip it)
    const pts = trace(holes[i]) || [], step = Math.max(1, Math.ceil(pts.length / 200));
    const ll = pts.filter((_, k) => k % step === 0 || k === pts.length - 1).map((p) => reprojectXY(p.x, p.y, epsg, 4326)).filter(Boolean).map((q) => [r7(q.x), r7(q.y)]);
    Object.defineProperty(row, "traceLonLat", { value: ll, enumerable: false });
    const h = holes[i]; Object.defineProperty(row, "vertical", { value: Math.abs(Math.abs(Number(h.dip)) - 90) <= 0.05 && !(Number(h.lift) || 0) && !(Number(h.drift) || 0), enumerable: false }); // #2454
    return row;
  });
}

const said = (r) => `${r.notes ? ` ${r.notes}` : ""}${r.reason ? ` Reason: ${r.reason}` : ""}`; // #6001
// #1459 — the lift / drift the aim allows for and the target, in words for the KML / GPX description (English: export text)
function devText(r) {
  const dev = r.lift_deg_per_100m || r.drift_deg_per_100m ? ` Aimed off for lift ${r.lift_deg_per_100m}°/100 m and drift ${r.drift_deg_per_100m}°/100 m.` : "";
  const tg = r.target_depth_m !== "" ? ` Target (${r.target_x}, ${r.target_y}, ${r.target_z}) at ${r.target_depth_m} m, passed within ${r.target_miss_m} m; ${r.past_target_m} m past it.` : "";
  return dev + tg;
}

const esc = (s) => String(s ?? "").replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" }[c]));

// TASKS.csv #1121 — colors.planned as KML aabbggrr, for the trace and a tinted collar circle (Google Earth's default
// was a yellow pushpin). The placemark_circle href is one of Google Earth's built-in icons, resolved by the viewer;
// GeoStrix fetches nothing.
const KML_PLANNED = `ff${colors.planned.slice(5, 7)}${colors.planned.slice(3, 5)}${colors.planned.slice(1, 3)}`;
// #2454 — a trace that is one point in plan (a vertical hole) is no line: no trace placemark / track
const planPoint = (r) => { const t = r.traceLonLat?.length > 1 ? r.traceLonLat : [[r.lon, r.lat], [r.toe_lon, r.toe_lat]]; return t.every(([lo, la]) => Math.abs(lo - t[0][0]) < 1e-7 && Math.abs(la - t[0][1]) < 1e-7); };
export function rigKML(rows, docName) {
  const marks = rows.filter((r) => r.lat !== "" && r.lon !== "").map((r) => {
    const desc = r.vertical ? `Vertical (dip ${dipPrinted(r.dip)}°). Length ${r.length} m.${devText(r)}${said(r)}` /* #2454 */ : `Azimuth: ${r.azimuth_true !== "" ? `${r.azimuth_true}° true, ` : ""}${r.azimuth_magnetic !== "" ? `${r.azimuth_magnetic}° magnetic (${r.declination_date}), ` : ""}${r.azimuth_grid}° grid. Dip ${dipPrinted(r.dip)}°. Length ${r.length} m.${devText(r)}${said(r)}`;
    const line = r.toe_lat !== "" && !planPoint(r) ? `
    <Placemark><name>${esc(r.name)} trace (plan)</name><styleUrl>#trace</styleUrl><LineString><tessellate>1</tessellate><coordinates>${(r.traceLonLat?.length > 1 ? r.traceLonLat : [[r.lon, r.lat], [r.toe_lon, r.toe_lat]]).map(([lo, la]) => `${lo},${la},0`).join(" ")}</coordinates></LineString></Placemark>` : "";
    return `
    <Placemark><name>${esc(r.name)}</name><description>${esc(desc)}</description><styleUrl>#collar</styleUrl><Point><coordinates>${r.lon},${r.lat},0</coordinates></Point></Placemark>${line}`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${esc(docName)}</name>
    <Style id="collar"><IconStyle><color>${KML_PLANNED}</color><scale>0.9</scale><Icon><href>http://maps.google.com/mapfiles/kml/shapes/placemark_circle.png</href></Icon></IconStyle></Style>
    <Style id="trace"><LineStyle><color>${KML_PLANNED}</color><width>3</width></LineStyle></Style>${marks}
  </Document>
</kml>
`;
}

export function rigGPX(rows) {
  const wpts = rows.filter((r) => r.lat !== "" && r.lon !== "").map((r) =>
    `  <wpt lat="${r.lat}" lon="${r.lon}"><ele>${r2(r.z)}</ele><name>${esc(r.name)}</name><desc>${esc(r.vertical ? `Vertical, dip ${dipPrinted(r.dip)}, ${r.length} m${devText(r) ? `.${devText(r)}` : ""}` /* #2454 */ : `Az ${r.azimuth_true !== "" ? `${r.azimuth_true} T / ` : ""}${r.azimuth_magnetic !== "" ? `${r.azimuth_magnetic} M / ` : ""}${r.azimuth_grid} G, dip ${dipPrinted(r.dip)}, ${r.length} m${devText(r) ? `.${devText(r)}` : ""}`)}${r.reason ? esc(`${devText(r) ? "" : "."} Reason: ${r.reason}`) : ""}</desc><sym>Flag</sym></wpt>`).join("\n");
  // #1017 — each hole's planned trace in plan as a track, beside its collar waypoint
  const trks = rows.filter((r) => r.traceLonLat?.length > 1 && !planPoint(r)).map((r) => `  <trk><name>${esc(`${r.name} trace (plan)`)}</name><trkseg>${r.traceLonLat.map(([lo, la]) => `<trkpt lat="${la}" lon="${lo}"/>`).join("")}</trkseg></trk>`).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="GeoStrix" xmlns="http://www.topografix.com/GPX/1/1">
${wpts}${trks ? `
${trks}` : ""}
</gpx>
`;
}
