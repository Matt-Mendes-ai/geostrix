// TASKS.csv #3287 (Matt: "macrostrat geology deserves its own icon on the ribbon") — a 'Geology (Macrostrat)' button in the Maps ribbon's Map
// layers group (on the Simple ribbon too), opening the Web layers pane's 'Macrostrat geology…' dialog through the same steps; the item stays.
import { moved } from "./helpers/panelSource.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const rd = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n"); // CRLF checkout

test("the Maps ribbon: a strata icon in Map layers, not Advanced-only, asking the Web layers pane for the dialog", () => {
  const m = rd("modules/MapsModule.jsx");
  const group = m.slice(m.indexOf('<RibbonGroup label="Map layers">'), m.indexOf("</RibbonGroup>", m.indexOf('<RibbonGroup label="Map layers">')));
  assert.match(group, /<RibbonButton advanced icon=\{GeologyIcon\} label="Geology \(Macrostrat\)" tone="data" title="[^"]+" \{\.\.\.btn\("web", "open-macrostrat"\)\} active=\{undefined\} \/>/);
  assert.match(m, /import \{[^}]*\bGeologyIcon\b[^}]*\} from "\.\.\/components\/ribbonIcons\.js(x)?"/); // #3958: the drawn Geology icon
  assert.match(rd("components/icons.js"), /export const Layers3 = /);
});

test("the pane answers the action with the item's own steps; the item keeps them", () => {
  const g = (rd("modules/GeophysicsModule.jsx") + moved("GeophysicsModule"));
  assert.match(g, /useModuleAction\(\["open-macrostrat"\], \(\) => \{ if \(forcePane === "web"\) openMacrostrat\(\); \}\);/);
  assert.match(g, /const openMacrostrat = async \(\) => \{\n[^\n]*webLayersNo[^\n]*\n[^\n]*webCrsFirst[^\n]*\n\s*setWebLayerDefaultBbox\(await defaultSrtmBboxLonLat\(\)\); setWebAreaOptions\(await buildFetchAreas\(\)\); setMacrostratOpen\(true\);/); // the areas: #3954
  assert.match(g, /<WebLayersPane onMacrostrat=\{openMacrostrat [^}]*\}/); assert.match(g, /<button className="gs-btn gs-btn--block tl-btn" onClick=\{onMacrostrat\} title=\{tr\("Macrostrat's compilation of geologic maps/);
  assert.match(g, /\{tr\("Macrostrat geology…"\)\}<\/button>/);
});

test("the label and tooltip in every language", () => {
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(rd(`locales/${lang}.json`));
    assert.ok(d["Geology (Macrostrat)"], lang);
    assert.ok(Object.keys(d).some((k) => k.startsWith("Macrostrat's compilation of geologic maps (CC BY 4.0) for the project area, as a drape")), lang);
  }
});
