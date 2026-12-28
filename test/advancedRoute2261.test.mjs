// TASKS.csv #2261 — Undrilled zones' help names where a block model's shell is made, in every language; since #5955 that is the model's card in 3D Modelling
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const NEW = "(3D Modelling > Block models > Shell at this range)";

test("the pane, its help page and the four locales lead to the model's card", () => {
  const p = fs.readFileSync("src/components/UndrilledZonesPane.jsx", "utf8");
  assert.equal(p.split(NEW).length - 1, 2);
  assert.ok(!/Voxel ranges/.test(p));
  assert.ok(fs.readFileSync("src/help/pages/targeting.js", "utf8").includes(NEW));
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const d = JSON.parse(fs.readFileSync(`src/locales/${lang}.json`, "utf8"));
    const keys = Object.keys(d).filter((k) => k.includes(NEW));
    assert.equal(keys.length, 2, lang);
    for (const k of keys) assert.match(d[k], { es: /Modelado 3D > Modelos de bloques/, pt: /Modelagem 3D > Modelos de blocos/, fr: /Modélisation 3D > Modèles de blocs/, ar: /النمذجة ثلاثية الأبعاد > نماذج الكتل/ }[lang], lang);
  }
  // the button itself is still Advanced-only (making it Simple is ViewerModule.jsx's ribbon, left to the main session)
  assert.match(fs.readFileSync("src/modules/viewer/ModeRibbons.jsx", "utf8"), /<RibbonButton advanced icon=\{Box\} label="Voxel ranges"/); // the ribbons: #3904
});
