// TASKS.csv #5948 — the Maps panels moved out of the big modules into files of their own. A test that reads a module's source to pin a control
// adds what has moved: read("src/modules/RasterModule.jsx") + moved("RasterModule").
import { readFileSync } from "node:fs";

const MOVED = {
  RasterModule: ["RasterCard", "RasterFilterStep", "SatelliteControls"],
  GeophysicsModule: ["TerrainPane", "MapLayersPane"],
};
export const moved = (module) => MOVED[module].map((f) => "\n" + readFileSync(new URL(`../../src/components/${f}.jsx`, import.meta.url), "utf8").replace(/\r\n/g, "\n")).join("");
