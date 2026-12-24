// TASKS.csv #5636 — the legend's swatch and a chip's dot change a code's colour; Find answers "colours". Made-up codes only.
import test from "node:test";
import assert from "node:assert/strict";
import { hexColour, codesOfRow, recolourable } from "../src/lib/pickColour.js";
import { allCommands, rank } from "../src/lib/startChecklistFind.js";

test("any colour the legend draws becomes the hex a colour box takes", () => {
  assert.equal(hexColour("#A1B2C3"), "#a1b2c3");
  assert.equal(hexColour("#abc"), "#aabbcc");
  assert.equal(hexColour("rgb(255, 0, 16)"), "#ff0010");
  assert.equal(hexColour("hsl(120, 100%, 25%)"), "#008000");
  assert.equal(hexColour("nonsense"), "#888888");
});

test("a legend row's codes are those drawn with its label and colour", () => {
  const rows = [{ value: "AND" }, { value: "and" }, { value: "RHY" }, { value: "" }];
  const label = (k, v) => (v.toUpperCase() === "AND" ? "Andesite" : v), colour = (k, v) => (v === "RHY" ? "#111111" : "#222222");
  assert.deepEqual(codesOfRow(rows, "litho", "Andesite", "#222222", label, colour), ["AND", "and"]);
  assert.deepEqual(codesOfRow(rows, "litho", "RHY", "#999999", label, colour), []);
});

test("only categories with colours of their own are recoloured", () => {
  const layers = { litho: [{}], recovery: [{}] }, meta = { litho: {}, recovery: { numeric: true } };
  assert.equal(recolourable("litho", layers, {}, meta), true);
  assert.equal(recolourable("litho", layers, { litho: { color: "#000000" } }, meta), false);
  assert.equal(recolourable("litho", layers, { litho: { colourBy: "x" } }, meta), false);
  assert.equal(recolourable("recovery", layers, {}, meta), false);
  assert.equal(recolourable("assay", layers, {}, meta), false);
});

test("Find says where colours are changed", () => {
  const list = allCommands(), names = (q, lang) => rank(q, list, { lang }).map((c) => c.name);
  for (const q of ["colour", "colours", "color", "lithology colour", "alteration colors"]) assert.ok(names(q, "en").includes("View holes"), q);
  assert.ok(names("couleurs", "fr").includes("View holes"));
  assert.ok(names("colores", "es").includes("View holes"));
});
