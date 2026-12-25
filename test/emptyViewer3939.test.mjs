// TASKS.csv #3939 — the empty cards, pictures first; #5706 (Matt, 2026-12-24) — the 3D View's "Your data" card is buttons: New project, Open,
// Guide and a drop box that is one too, with the rest of what it said behind a closed More.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { wordsOf } from "../scripts/word-count.mjs";

const read = (p) => fs.readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("#5706 the card: four controls and one line in view, every one a real button, the detail behind a closed More", () => {
  const b = read("../src/modules/viewer/EmptyViewerBody.jsx");
  for (const hook of ["data-start-open", "data-start-project", "data-first-steps-open", "data-empty-drop"]) assert.match(b, new RegExp(`<button [^\n]*${hook}=""`), hook);
  const before = b.slice(b.indexOf("return ("), b.indexOf("<MoreFold"));
  const seen = [...before.matchAll(/\bt[rx]\("([^"]+)"/g)].map((m) => m[1]);
  const n = ["Your data", "New project", "Open", "Guide", "Drop files here", "Collars: Hole ID, x, y, z"].reduce((a, s) => a + wordsOf(s), 0);
  assert.ok(seen.includes("Drop files here") && seen.includes("Collars: Hole ID, x, y, z"));
  assert.ok(n <= 20, `${n} words in view`);
  assert.match(b, /<MoreFold data-empty-more="" style=/, "More starts closed (no open attribute)");
  assert.doesNotMatch(read("../src/components/MoreFold.jsx"), /\bopen\b/);
  assert.match(b, /Coordinates are reprojected to the project CRS on import\./, "the CRS note is kept, behind More");
  assert.match(b, /requestModuleAction\("import-dropped-files", \{ files \}\)/, "chosen files go the way dropped files go");
  assert.ok(read("../src/modules/ViewerModule.jsx").includes(': tr("Your data")}'), "the headline");
});

test("#3939 the diagram: tokens only, text in the size tokens (no px font sizes), every word HTML, labels translated", () => {
  const d = read("../src/components/DropDiagram.jsx");
  assert.doesNotMatch(d, /["'`]#[0-9a-fA-F]{3,6}\b/, "colours are tokens");
  assert.doesNotMatch(d, /fontSize:\s*\d/, "font sizes are tokens");
  assert.doesNotMatch(d, /<text\b/, "no SVG text: every word is HTML at a token size, so never under the 10 px step");
  assert.match(d, /dir="ltr"/);
  // the labels each card hands it are translated
  const users = ["../src/modules/GeochemModule.jsx", "../src/modules/GeophysicsModule.jsx", "../src/modules/MapsModule.jsx"].map(read); // #3948: Maps' card, not RasterModule's (never shown, deleted)
  const keys = users.flatMap((u) => [...u.matchAll(/<DropDiagram[\s\S]*?\/>/g)].flatMap((m) => [...m[0].matchAll(/tr\("([^"]+)"\)/g)].map((k) => k[1])));
  assert.ok(keys.length >= 6);
  assert.ok(users.every((u) => /<DropDiagram /.test(u)), "every empty card opens with its picture");
  for (const lang of ["es", "pt", "fr", "ar"]) {
    const loc = JSON.parse(fs.readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
    for (const k of keys) assert.ok(loc[k], `${lang}: ${k}`);
  }
});
