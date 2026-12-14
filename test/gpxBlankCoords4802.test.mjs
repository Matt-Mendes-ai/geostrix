// TASKS.csv #4802 (Codex audit 19, GS-164) — a GPX point with a blank lon or lat ("" or spaces) was read as 0 (Number("") is 0), so a waypoint
// with no longitude landed on the prime meridian and nothing was skipped. A blank coordinate is now missing: the point is skipped and counted;
// an explicit 0 is still 0. Made-up points.
import test from "node:test";
import assert from "node:assert/strict";
import { parseGPX } from "../src/lib/gpxGeojson.js";

const gpx = (body) => `<?xml version="1.0"?><gpx version="1.1" creator="test">${body}</gpx>`;

test("a waypoint with a blank lon or lat is skipped, not put at 0", () => {
  const r = parseGPX(gpx(`<wpt lon="" lat="54"><name>A</name></wpt><wpt lon="-128.5" lat="  "><name>B</name></wpt><wpt lon="-128.5" lat="54.2"><name>C</name></wpt>`));
  assert.deepEqual(r.waypoints.map((w) => w.name), ["C"]);
  assert.equal(r.skipped, 2);
});

test("an explicit 0 is a coordinate", () => {
  const r = parseGPX(gpx(`<wpt lon="0" lat="51.48"><name>Meridian</name></wpt><wpt lon="9.5" lat="0.0"><name>Equator</name></wpt>`));
  assert.deepEqual(r.waypoints.map((w) => [w.name, w.lon, w.lat]), [["Meridian", 0, 51.48], ["Equator", 9.5, 0]]);
  assert.equal(r.skipped, 0);
});

test("a track or route point with a blank coordinate is skipped and counted; the line keeps the others", () => {
  const trk = parseGPX(gpx(`<trk><name>T</name><trkseg><trkpt lon="-128.50" lat="54.10"/><trkpt lon="" lat="54.11"/><trkpt lon="-128.52" lat="54.12"/></trkseg></trk>`));
  assert.equal(trk.lines.length, 1);
  assert.deepEqual(trk.lines[0].points.map((p) => [p.lon, p.lat]), [[-128.5, 54.1], [-128.52, 54.12]]);
  assert.equal(trk.skipped, 1);
  const rte = parseGPX(gpx(`<rte><name>R</name><rtept lon="-128.5" lat="54.1"/><rtept lon=" " lat=""/><rtept lon="-128.6" lat="54.3"/></rte>`));
  assert.deepEqual(rte.lines[0].points.map((p) => p.lon), [-128.5, -128.6]);
  assert.equal(rte.skipped, 1);
});
