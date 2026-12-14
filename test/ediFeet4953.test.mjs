// TASKS.csv #4953 — a station elevation declared in feet is converted to metres. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { parseEdi, ediStations, bostickPoints } from "../src/lib/edi.js";

const block = (name, vals) => `>${name} //${vals.length}\n${vals.join(" ")}\n`;
const edi = (elev, head = "", meas = "") => [
  `>HEAD\nDATAID="A"\nLAT=49\nLONG=-120\nELEV=${elev}\n${head}\n`, `>=DEFINEMEAS\n${meas}\n`, ">=MTSECT\nNFREQ=2\n",
  block("FREQ", [1, 10]), block("ZXYR", [0.01, 0.0316]), block("ZXYI", [0.01, 0.0316]), block("ZYXR", [-0.01, -0.0316]), block("ZYXI", [-0.01, -0.0316]), ">END\n",
].join("");

test("#4953 1,000 ft is 304.8 m, and the points hang from it", () => {
  for (const e of [parseEdi(edi(1000, "UNITS=FT"), "a.edi"), parseEdi(edi(1000, "", "UNITS=FEET"), "a.edi")]) {
    assert.ok(Math.abs(e.elev - 304.8) < 1e-9, String(e.elev));
    assert.match(e.elevUnits, /^F/);
  }
  const at = (u) => bostickPoints(ediStations([parseEdi(edi(u === "FT" ? 1000 : 304.8, `UNITS=${u}`), "a.edi")], () => ({ x: 0, y: 0 })), "s").rows[0].z;
  assert.equal(at("FT"), at("M"));
});
test("#4953 metres and no declaration stay as written; another declaration is said", () => {
  assert.equal(parseEdi(edi(1000), "a.edi").elev, 1000);
  assert.equal(parseEdi(edi(1000, "UNITS=m"), "a.edi").warnings.length, 0);
  const e = parseEdi(edi(1000, "UNITS=CHAINS"), "a.edi");
  assert.equal(e.elev, 1000); assert.match(e.warnings.join(" "), /CHAINS/);
});
