// TASKS.csv #5944 — the Block models, OMF and Cell budget panels moved out of GeophysicsModule.jsx into files of their own (3D Modelling shows them too):
// the source text of the Geophysics tab together with them, for a test that reads the code
import { readFileSync } from "node:fs";
const FILES = ["modules/GeophysicsModule.jsx", "components/blockModelActions.js", "components/BlockModelsPane.jsx", "components/BlockModelOne.jsx", "components/BlockModelCard.jsx", "components/VoxelLegendEditor.jsx", "components/OmfPane.jsx", "components/CellBudgetPane.jsx", "lib/blockModelLinks.js"];
export const geophysicsSource = () => FILES.map((f) => readFileSync(new URL(`../../src/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n")).join("\n");
