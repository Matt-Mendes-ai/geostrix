// TASKS.csv #4144 — a coordinate column named y_UTM9 / y_m / Y_NAD83 was read as yttrium (the northing stored as ppm on every sample) and the
// real Y_ppm was dropped. Synthetic headers and values only.
import test from "node:test";
import assert from "node:assert/strict";
import { isElementColumn, isCoordinateHeader } from "../src/lib/geochemColumns.js";
import { pickElementColumns } from "../src/lib/geochem.js";

test("#4144 coordinate-looking names are never elements", () => {
  for (const h of ["y_UTM9", "x_UTM9", "Y_UTM", "E_UTM9", "N_UTM9", "y_m", "Y_NAD83", "N_MGA", "Z_m", "UTM_Y", "utm_n", "Easting", "Northing", "East", "North", "Y (m)", "y_zone9", "X_coord"]) {
    assert.ok(isCoordinateHeader(h), h);
    assert.equal(isElementColumn(h), false, h);
  }
});

test("#4144 real element columns, including yttrium, are still elements", () => {
  for (const [h, s] of [["Y_ppm", "Y"], ["Y", "Y"], ["Y (ppm)", "Y"], ["Y_pct", "Y"], ["Zn_ppm", "Zn"], ["Mg_pct", "Mg"], ["Y_mg_kg", "Y"], ["Na_ppm", "Na"], ["Ni", "Ni"], ["N_ppm", "N"], ["Y2O3", "Y"], ["Cu_ppm", "Cu"]]) {
    assert.ok(!isCoordinateHeader(h), h);
    assert.equal(isElementColumn(h), s, h);
  }
});

test("#4144 beside a northing named y_m, Y_ppm is the yttrium column and the northing is not an element", () => {
  const headers = ["id", "y_m", "Y_ppm", "Cu_ppm"];
  const rows = Array.from({ length: 6 }, (_, i) => ({ id: `s${i}`, y_m: 6000000 + i, Y_ppm: 1.3 + i, Cu_ppm: 20 + i }));
  const els = pickElementColumns(headers, rows);
  assert.deepEqual(els.map((e) => `${e.symbol}:${e.header}`).sort(), ["Cu:Cu_ppm", "Y:Y_ppm"]);
});
