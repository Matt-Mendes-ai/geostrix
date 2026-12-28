// TASKS.csv #2176 — ViewerModule's drillhole scene build moved to src/modules/viewer/drillholeScene.js and its prototype geometries to
// src/lib/viewer/protos.js: a source pin on that code reads the three files as one text, ViewerModule first.
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");
// TASKS.csv #5945 — StrixViewer's layer list and its section tools (their JSX was inside ViewerModule until then)
const LIST = ["src/modules/viewer/LayersPanel.jsx", "src/modules/viewer/SectionRows.jsx", "src/modules/viewer/SectionTools.jsx"];
// TASKS.csv #3996 — and the parts moved out at the size cap: the section payload, the solid import, the surface export
export const viewerSource = () => ["src/modules/ViewerModule.jsx", "src/modules/viewer/drillholeScene.js", "src/lib/viewer/protos.js", "src/modules/viewer/sectionPayload.js", "src/modules/viewer/importSolid.js", "src/modules/viewer/exportSurface.js", "src/modules/viewer/ModellingToolPart.jsx", "src/modules/viewer/ModellingModelPart.jsx", "src/modules/viewer/ModelCardParts.jsx", ...LIST].map(read).join("\n").replace(/\r\n/g, "\n"); // LF, as the pins expect
// TASKS.csv #5349 — and the 3D Modelling sidebar it loads on use (its JSX was inside ViewerModule until then): for a pin on ViewerModule alone
export const viewerWithSidebar = () => ["src/modules/ViewerModule.jsx", "src/modules/viewer/ModellingToolPart.jsx", "src/modules/viewer/ModellingModelPart.jsx", "src/modules/viewer/ModelCardParts.jsx", ...LIST].map(read).join("\n").replace(/\r\n/g, "\n");
