// TASKS.csv #5443 — blue (--color-info, 2.98:1 on white) and gold (--color-accent, 2.15:1) are for icons, fills and borders; words take --color-link or --color-accent-dark.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SRC = fileURLToPath(new URL("../src", import.meta.url));
const css = fs.readFileSync(path.join(SRC, "styles", "app.css"), "utf8");
const token = (n) => css.match(new RegExp(`--color-${n}: (#[0-9a-f]{6});`, "i"))[1];
const lum = (h) => h.slice(1).match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

test("#5443 the text colours reach 4.5:1 on the surfaces they sit on", () => {
  for (const bg of ["bg", "bg-subtle", "selected-bg"]) assert.ok(contrast(token("link"), token(bg)) >= 4.5, `link on ${bg}`);
  for (const bg of ["bg", "bg-subtle"]) assert.ok(contrast(token("accent-dark"), token(bg)) >= 4.5, `accent-dark on ${bg}`);
  assert.match(fs.readFileSync(path.join(SRC, "lib", "theme.js"), "utf8"), new RegExp(`link: "${token("link")}"`));
});

// How many `color:` uses of the pale pair each file has, all of them on an icon (an eye, a pencil, a grid button). Words never: use the text tokens.
const ICONS = {
  "components/InterpretPane.jsx": 1, "components/LayerInspector.jsx": 1, "components/SurfaceMappingPanel.jsx": 2, "components/TrendsPanel.jsx": 1,
  "modules/GeophysicsModule.jsx": 5, "modules/LayoutModule.jsx": 1, "modules/RasterModule.jsx": 2, "modules/ViewerModule.jsx": 9,
  "modules/viewer/DumpRunList.jsx": 1, "modules/viewer/ImportedSurfaceRows.jsx": 1, "modules/viewer/ModellingModelPart.jsx": 1, "modules/viewer/OmfObjectRow.jsx": 1,
  "modules/viewer/RastersTerrainSection.jsx": 1, "modules/viewer/StopeRunRows.jsx": 1, "modules/viewer/TerrainCard.jsx": 1, "modules/viewer/ViewerParts.jsx": 3,
  "modules/viewer/ViewerPartsLate.jsx": 1,
};
test("#5443 no words are drawn in the pale blue or gold", () => {
  const found = {};
  for (const f of fs.readdirSync(SRC, { recursive: true }).map(String).filter((f) => /\.(jsx?|css)$/.test(f))) {
    const n = (fs.readFileSync(path.join(SRC, f), "utf8").match(/(?<![\w-])color:[^,;}]*?var\(--color-(?:info|accent)\)/g) || []).length;
    if (n) found[f.replaceAll("\\", "/")] = n;
  }
  assert.deepEqual(found, ICONS);
});
