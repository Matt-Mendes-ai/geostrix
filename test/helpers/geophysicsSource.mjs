// TASKS.csv #5944, #5947, #5948 — the Geophysics tab's panes moved out of GeophysicsModule.jsx: the survey panes, the grid run and the EM list into src/modules/geophysics/, Terrain, Boundaries,
// Claims, Web layers, Block models, OMF and Cell budget into src/components/. A source pin on the tab reads this: the module, then those files, with LF line ends, so that a pin finds the code where it now lives.
import { readFileSync, readdirSync } from "node:fs";

const dir = new URL("../../src/modules/", import.meta.url), lf = (rel) => readFileSync(new URL(rel, dir), "utf8").replace(/\r\n/g, "\n");
const PANES = ["TerrainPane.jsx", "MapLayersPane.jsx", "blockModelActions.js", "BlockModelsPane.jsx", "BlockModelOne.jsx", "BlockModelCard.jsx", "VoxelLegendEditor.jsx", "OmfPane.jsx", "CellBudgetPane.jsx", "../lib/blockModelLinks.js"];
export const geophysicsFiles = () => readdirSync(new URL("geophysics/", dir)).filter((f) => /\.jsx?$/.test(f)).sort();
export const geophysicsSource = () => [lf("GeophysicsModule.jsx"), ...geophysicsFiles().map((f) => lf(`geophysics/${f}`)), ...PANES.map((f) => lf(`../components/${f}`))].join("\n");
