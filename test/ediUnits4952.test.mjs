// TASKS.csv #4952 — an apparent resistivity block with no usable values does not choose the impedance units. Made-up values.
import test from "node:test";
import assert from "node:assert/strict";
import { parseEdi } from "../src/lib/edi.js";

const block = (name, vals) => `>${name} //${vals.length}\n${vals.join(" ")}\n`;
const edi = ({ info = "Impedance units: SI", rhoxy = null, rhoyx = null, elev = "1000", units = null } = {}) => [
  `>HEAD\nDATAID="A"\nLAT=49\nLONG=-120\nELEV=${elev}\n${units ? `UNITS=${units}\n` : ""}EMPTY=1.0E+32\n`, `>INFO\n${info}\n`, ">=MTSECT\nNFREQ=2\n",
  block("FREQ", [1, 10]), block("ZXYR", [0.01, 0.0316]), block("ZXYI", [0.01, 0.0316]), block("ZYXR", [-0.01, -0.0316]), block("ZYXI", [-0.01, -0.0316]),
  rhoxy ? block("RHOXY", rhoxy) : "", rhoyx ? block("RHOYX", rhoyx) : "", ">END\n",
].join("");
const E = "1.0E+32";

for (const [what, rhoxy] of [["empty", [E, E]], ["zero", [0, 0]], ["negative", [-1, -1]]]) {
  test(`#4952 a ${what} RHOXY leaves the declared SI units`, () => {
    const e = parseEdi(edi({ rhoxy }), "a.edi");
    assert.equal(e.units, "SI"); assert.equal(e.unitsFrom, "info");
  });
}
test("#4952 the other component's resistivity is used when the first has none; one valid value is enough", () => {
  const e = parseEdi(edi({ info: "", rhoxy: [E, E], rhoyx: [E, 25.33] }), "a.edi");
  assert.equal(e.units, "SI"); assert.equal(e.unitsFrom, "rho"); assert.deepEqual(e.warnings, []);
});
