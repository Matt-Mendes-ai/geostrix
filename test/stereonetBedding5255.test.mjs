// TASKS.csv #5255 — on the Stereonet every bedding name (BED, Bd, S0, Bedding, bedding plane) is one type, so core "BED" picks and outcrop
// "bedding" stations are one set: the panel judges its shape (a girdle: a fold) instead of 'Mixed types'. Other types stay apart, and a
// type that only mentions bedding ("Bedding-parallel vein") is not bedding. Synthetic picks only.
import test from "node:test";
import assert from "node:assert/strict";
import { typeKeyOf, typeEntries } from "../src/lib/stereonetTypes.js";
import { keepPick } from "../src/lib/stereonetGroups.js";

test("#5255 core BED, Bd, S0 and outcrop bedding are one type, in the core log's spelling, counted by source", () => {
  const picks = [
    { value: "BED" }, { value: "BED" }, { value: "Bd" }, { value: "S0" }, { value: "Joint" },
    { value: "bedding", outcrop: true }, { value: "Bedding plane", outcrop: true }, { value: "BEDDING", outcrop: true },
  ];
  const e = typeEntries(picks);
  assert.deepEqual(e.map((t) => [t.label, t.core, t.outcrop]), [["BED", 4, 3], ["Joint", 1, 0]]);
  for (const v of ["BED", "bed", " Bd ", "s0", "S0", "Bedding", "bedding planes"]) assert.equal(typeKeyOf({ value: v }), "bedding", v);
});

test("#5255 a type that only mentions bedding, and other types, stay apart", () => {
  for (const v of ["Bedding-parallel vein", "Bedding parallel shear", "Bed contact", "Joint", "So", "Fault"]) assert.notEqual(typeKeyOf({ value: v }), "bedding", v);
  assert.equal(typeKeyOf({ value: "  Natural   Fracture " }), "natural fracture");
});

test("#5255 the type filter keeps both sources' bedding", () => {
  const picks = [{ value: "BED", dip: 40, azimuth: 90 }, { value: "bedding", outcrop: true, dip: 38, azimuth: 270 }, { value: "Joint", dip: 80, azimuth: 10 }];
  assert.deepEqual(picks.filter((p) => keepPick(p, "bedding", "all")).map((p) => p.value), ["BED", "bedding"]);
});
