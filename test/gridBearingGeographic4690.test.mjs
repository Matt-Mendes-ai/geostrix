// TASKS.csv #4690 (audit GS-63) — turnGridBearing built its reference point 10 SOURCE units along the bearing: 10 m in a projected grid, but
// 10 DEGREES from a geographic source (EPSG 4326), so an east-facing collar at 60° N turned to 85.66° in UTM 10 although east stays east on its
// central meridian. The probe is now 10 m on the ground in either CRS (and a geographic TARGET's degrees are measured in metres too).
// Checked here against an independent short baseline: Vincenty's direct solution 1 m along the bearing on the WGS 84 ellipsoid, both ends
// through proj4.
import test from "node:test";
import assert from "node:assert/strict";
import { pointTransform, turnGridBearing, bearingTurn } from "../src/lib/reproject.js";

const A = 6378137, F = 1 / 298.257223563, B = A * (1 - F), RAD = Math.PI / 180;
// Vincenty (1975) direct: from (lon, lat) along azimuth az (degrees) for s metres -> [lon, lat]
function vincentyDirect(lon, lat, az, s) {
  const a1 = az * RAD, U1 = Math.atan((1 - F) * Math.tan(lat * RAD)), s1 = Math.atan2(Math.tan(U1), Math.cos(a1));
  const sinA = Math.cos(U1) * Math.sin(a1), cos2A = 1 - sinA * sinA, u2 = cos2A * (A * A - B * B) / (B * B);
  const KA = 1 + u2 / 16384 * (4096 + u2 * (-768 + u2 * (320 - 175 * u2))), KB = u2 / 1024 * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
  let sig = s / (B * KA), sigP, c2m, sinS, cosS;
  do {
    c2m = Math.cos(2 * s1 + sig); sinS = Math.sin(sig); cosS = Math.cos(sig);
    const dS = KB * sinS * (c2m + KB / 4 * (cosS * (-1 + 2 * c2m * c2m) - KB / 6 * c2m * (-3 + 4 * sinS * sinS) * (-3 + 4 * c2m * c2m)));
    sigP = sig; sig = s / (B * KA) + dS;
  } while (Math.abs(sig - sigP) > 1e-14);
  const t = Math.sin(U1) * sinS - Math.cos(U1) * cosS * Math.cos(a1);
  const lat2 = Math.atan2(Math.sin(U1) * cosS + Math.cos(U1) * sinS * Math.cos(a1), (1 - F) * Math.sqrt(sinA * sinA + t * t));
  const lam = Math.atan2(sinS * Math.sin(a1), Math.cos(U1) * cosS - Math.sin(U1) * sinS * Math.cos(a1));
  const C = F / 16 * cos2A * (4 + F * (4 - 3 * cos2A));
  const L = lam - (1 - C) * F * sinA * (sig + C * sinS * (c2m + C * cosS * (-1 + 2 * c2m * c2m)));
  return [lon + L / RAD, lat2 / RAD];
}
const gridBearing = (T, p, q) => { const [x0, y0] = T(...p), [x1, y1] = T(...q); return ((Math.atan2(x1 - x0, y1 - y0) / RAD) % 360 + 360) % 360; };

test("#4690 a true bearing from EPSG 4326 into UTM 10 matches a 1 m geodesic baseline, at several latitudes and longitudes", () => {
  const T = pointTransform(4326, 32610);
  let worst = 0;
  for (const lat of [0, 30, 49, 60, 75]) for (const lon of [-123, -121.5, -125.2]) for (const az of [0, 45, 90, 135, 200, 315]) {
    const ref = gridBearing(T, [lon, lat], vincentyDirect(lon, lat, az, 1));
    const got = turnGridBearing(T, lon, lat, az);
    worst = Math.max(worst, Math.abs(bearingTurn(ref, got)));
  }
  assert.ok(worst < 2e-4, `worst difference ${worst}°`);
});

test("#4690 the audit's case: east at 60° N on zone 10's central meridian stays east (was 85.66°)", () => {
  const T = pointTransform(4326, 32610);
  assert.ok(Math.abs(bearingTurn(90, turnGridBearing(T, -123, 60, 90))) < 1e-4);
  assert.ok(Math.abs(bearingTurn(90, turnGridBearing(T, -123, 49, 90))) < 1e-4); // was 86.21°
  assert.ok(Math.abs(bearingTurn(0, turnGridBearing(T, -123, 60, 0))) < 1e-4);
});

test("#4690 a grid bearing from UTM 10 into EPSG 4326 comes back as the true bearing: the round trip returns the start", () => {
  const T = pointTransform(4326, 32610), R = pointTransform(32610, 4326);
  let worst = 0;
  for (const lat of [0, 30, 49, 60, 75]) for (const lon of [-123, -121.5, -125.2]) for (const az of [0, 45, 90, 135, 200, 315]) {
    const [X, Y] = T(lon, lat);
    worst = Math.max(worst, Math.abs(bearingTurn(az, turnGridBearing(R, X, Y, turnGridBearing(T, lon, lat, az)))));
  }
  assert.ok(worst < 2e-4, `worst round trip ${worst}°`);
});

test("#4690 projected to projected is unchanged (the audit's common point between UTM 10 and 11)", () => {
  const T = pointTransform(32610, 32611);
  assert.equal(T.geographic, undefined);
  assert.ok(Math.abs(turnGridBearing(T, 500000, 6100000, 90) - 94.923661) < 1e-5);
  assert.equal(turnGridBearing(pointTransform(32610, 32610), 500000, 6100000, 123.456789), 123.456789, "no turn: the bearing as given");
});

test("#4690 the transform says which ends are in degrees; blanks and the poles stay as given", () => {
  assert.equal(pointTransform(4326, 32610).geographic, "source");
  assert.equal(pointTransform(32610, 4326).geographic, "target");
  assert.equal(pointTransform(4326, 4269).geographic, "both");
  const T = pointTransform(4326, 32610);
  assert.equal(turnGridBearing(T, -123, 90, 45), 45);
  assert.equal(turnGridBearing(T, -123, 60, NaN), NaN);
});
