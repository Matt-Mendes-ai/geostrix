// TASKS.csv #5217 B1 — a new dictionary key whose value is its English text passes the key test (i18n786 only checks the key exists) and ships English in a translated app. Names, symbols and
// units are the same in every language (ALLOW, plus anything with no word of 3+ letters once placeholders, numbers and units are taken out). The keys already identical when this test was
// written are pinned as a ceiling (not swept here): a NEW untranslated key raises the count and fails. Translate it, or add a real name / unit to ALLOW; lower a ceiling when you translate one.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ALLOW = new Set(["{n} composite" /* #6128: the French word */, "Idea", "Feedback" /* #6044: the Spanish and the Portuguese word */, "{b} bits", "incl. {v}", "Position ± (m)", "Orientation ± (°)", "Volume ({unit})", "Tonnes ({unit})", "Point {name}", "13 directions", "Angle (± °)", "Composites ({unit})", "Cube", "dyke", "{n} station", "Air", "codes", "composites", "{n} composites {cut}", "zinc", "nickel", "cobalt", "uranium", "lithium", "palladium"]); // #6046: the metals' names in French, zinc in Spanish too; // #6001: "composites" is the French word; // #5516: "Air" and "codes" are the French words; // #5779 group 14: "station" is the French word; #5779: the same words in French ("Volume" in Portuguese too); // #5303: the unit of information; #5714: "incl." is the abbreviation in Spanish and Portuguese too // names and units a letter count cannot tell from words, spelled exactly as their key
const UNITS = /\b(ppm|ppb|ppt|wt|log10|log|mm|cm|km|nT|mGal|Hz|kHz|ohm)\b/g;
export const isWordy = (k) => /\p{L}{3,}/u.test(k.replace(/\{[^}]*\}/g, " ").replace(UNITS, " "));
const CEILING = { es: 169, pt: 183, fr: 319, ar: 70 }; // measured 2026-12-21; what is left is names, formats, symbols, units, loan words and cognates
const same = (lang) => {
  const d = JSON.parse(readFileSync(new URL(`../src/locales/${lang}.json`, import.meta.url), "utf8"));
  return Object.keys(d).filter((k) => d[k] === k && isWordy(k) && !ALLOW.has(k));
};

test("symbols, units and placeholders are not words", () => {
  for (const k of ["±{n} m", "{n} ppm", "log10", "Cu", "{code} ({n} ≥ {min})"]) assert.ok(!isWordy(k), k);
  for (const k of ["Choose an image.", "Alpha", "{n} holes"]) assert.ok(isWordy(k), k);
});

test("no dictionary gains an untranslated (value = English key) entry", () => {
  for (const [lang, max] of Object.entries(CEILING)) {
    const list = same(lang);
    assert.ok(list.length <= max, `${lang}: ${list.length} values equal their English key (ceiling ${max}); the last ones: ${list.slice(-6).map((k) => JSON.stringify(k)).join(", ")}`);
  }
});

test("the #5217 reasons are translated in all four", () => {
  for (const lang of Object.keys(CEILING)) {
    const list = same(lang);
    for (const k of ["Choose an image.", "Pick both groups.", "Pick an immobile element.", "Nothing to reload yet", "Already the project CRS"]) assert.ok(!list.includes(k), `${lang}: ${k}`);
  }
});
