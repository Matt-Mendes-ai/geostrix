// TASKS.csv #5182 (Codex audit 42, GS-517) and #5183 (GS-518) — a hole rename rewrote text it should not have: BH-1 -> Z turned BH-1-S into Z-S and N-BH-1 into N-Z, a layout filter
// H-S became K-S when H became K, and a hole called 1 turned "Section 1:1000, Page 1" into "Section A:1000, Page A". Filters are now rewritten term by term (a term that is
// the whole id), a longer known id is never touched, and an id that is only digits is rewritten in prose only where a word says it is a hole. Synthetic ids only.
import test from "node:test";
import assert from "node:assert/strict";
import { renameInText, renameInLayoutPages, renameInFilter, renameInSections } from "../src/lib/holeEdit.js";

test("#5182 the id inside a longer id is left alone: suffixes, prefixes and numeric continuations", () => {
  assert.equal(renameInText("N-BH-1 and BH-1", "BH-1", "Z"), "N-BH-1 and Z", "a prefix on the left");
  assert.equal(renameInText("BH-1-S", "BH-1", "Z"), "Z-S", "a suffix that no known hole is: a name built on the id (as TU009-target), renamed");
  assert.equal(renameInText("BH-1-S", "BH-1", "Z", { known: new Set(["BH-1", "BH-1-S"]) }), "BH-1-S", "a longer known id");
  assert.equal(renameInText("see BH-1-S log", "BH-1", "Z", { known: new Set(["BH-1", "BH-1-S"]) }), "see BH-1-S log");
  assert.equal(renameInText("BH-10 and BH-1", "BH-1", "Z"), "BH-10 and Z");
  assert.equal(renameInText("TU009-target", "TU009", "NEW1"), "NEW1-target", "the planned name that continues the id stays renamed (#3705)");
});
test("#5182 a layout filter is read term by term: H-S stays when H is renamed, H becomes K, H, BH-1 keeps the others", () => {
  assert.equal(renameInFilter("H-S", "H", "K"), "H-S");
  assert.equal(renameInFilter("H", "H", "K"), "K");
  assert.equal(renameInFilter("H, BH-1 H-S", "H", "K"), "K, BH-1 H-S");
  assert.equal(renameInFilter("prospect=H, H", "H", "K"), "prospect=H, K", "a field term is a field value, not a hole id");
  assert.equal(renameInFilter("N-BH-1", "BH-1", "Z"), "N-BH-1");
  assert.equal(renameInFilter(undefined, "H", "K"), undefined);
  const pages = [{ id: "p", elements: [{ id: "e", type: "drillplan", holeFilter: "H-S" }, { id: "f", type: "drillplan", holeFilter: "H, X" }] }];
  const out = renameInLayoutPages(pages, "H", "K");
  assert.equal(out[0].elements[0].holeFilter, "H-S");
  assert.equal(out[0].elements[1].holeFilter, "K, X");
});
test("#5183 a numeric hole id is rewritten in prose only where a word says it is a hole", () => {
  const t = "Section 1:1000, Page 1, scale 1 : 500, 1 m";
  assert.equal(renameInText(t, "1", "A"), t, "scales, depths and page numbers stay");
  assert.equal(renameInText("Hole 1 log", "1", "A"), "Hole A log");
  assert.equal(renameInText("Section through 1 (az 46°)", "1", "A"), "Section through A (az 46°)");
  assert.equal(renameInText("DDH 12 and 12 m", "12", "B"), "DDH B and 12 m");
  assert.equal(renameInText("holes 1, 2", "1", "A"), "holes A, 2");
  // a non-numeric id keeps the whole-word rule
  assert.equal(renameInText("Page TU009 of 3", "TU009", "B"), "Page B of 3");
  // a section generated for the hole and the page text together
  const out = renameInSections([{ name: "Section through 1 (az 46°)", holeAsked: "1" }], "1", "A");
  assert.deepEqual([out[0].name, out[0].holeAsked], ["Section through A (az 46°)", "A"]);
  const pages = [{ id: "p", elements: [{ id: "t", type: "text", text: "Section 1:1000, Page 1" }, { id: "u", type: "text", text: "Hole 1 collar" }] }];
  const r = renameInLayoutPages(pages, "1", "A");
  assert.equal(r[0].elements[0].text, "Section 1:1000, Page 1");
  assert.equal(r[0].elements[1].text, "Hole A collar");
});
