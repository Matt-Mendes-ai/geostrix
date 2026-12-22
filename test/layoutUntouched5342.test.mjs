// TASKS.csv #5342 — opening Layout marked an untouched, saved project as unsaved: a starter sheet's scale bar and credit were moved up to fit a
// long data credit (#3657), and that move counted as work. So did the terrain turned half see-through over the holes (#4177). A tidy-up the app
// works out again from the project is not work to save. Made-up pages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { isQuietRefresh, isDerivedRefresh } from "../src/lib/layoutPageUndo.js";
import { refitStarterOf, starterLayout } from "../src/lib/layoutCredits.js";

const read = (p) => readFileSync(new URL(`../src/${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const pg = (id, elements) => ({ id, name: id, elements });
const A4 = { size: "A4", orientation: "landscape" };
const LONG = "Contains information from a made-up provincial survey, licensed under an open licence that asks for this whole sentence to be printed on every figure, with the name of each agency that collected the data, the year of each survey, the licence by name, and a note that the figure is not an official copy of any of it.";

// the store's watcher, as far as the mark goes: a change marks the tab unless it is a re-derivable refresh and nothing else
const marks = (current, prev, quietPages, parents) => {
  if (Object.keys(current).every((k) => current[k] === prev[k])) return false;
  if (isQuietRefresh(current, prev, quietPages)) return !isDerivedRefresh(current.layoutPages, prev.layoutPages, parents);
  return true;
};
const from = (...chain) => new WeakMap(chain.slice(1).map((v, i) => [v, chain[i]])); // a -> b -> c, each made by the app from the one before

test("a long credit moves an untouched starter sheet's scale bar and credit (the change that was marked)", () => {
  const plain = starterLayout(A4, ""), page = [{ id: "scale", type: "scale", x: 40, y: plain.scale.y }, { id: "credits", type: "text", ...plain.credits }];
  const next = refitStarterOf(page, A4, A4, LONG, "");
  assert.notEqual(next, page);
  assert.ok(next[0].y < page[0].y && next[1].y < page[1].y, "both move up");
});

test("that move alone does not mark the project; anything else with it does", () => {
  const before = [pg("p1", [{ id: "scale", y: 681 }])], after = [pg("p1", [{ id: "scale", y: 666 }])];
  const prev = { layoutPages: before, collars: [] }, cur = { layoutPages: after, collars: prev.collars };
  assert.equal(marks(cur, prev, after, from(before, after)), false);
  assert.equal(marks(cur, prev, after, new WeakMap()), true, "another quiet write (a viewport's picture arriving) is still work");
  assert.equal(marks({ ...cur, collars: [{ hole_id: "X-1" }] }, prev, after, from(before, after)), true, "a hole changed with it");
  const edited = [pg("p1", [{ id: "scale", y: 681 }, { id: "note", type: "text" }])];
  assert.equal(marks(cur, prev, after, from(edited, after)), true, "made on top of a change not yet seen");
  const later = [pg("p1", [{ id: "scale", y: 666 }, { id: "legend", type: "legend" }])];
  assert.equal(marks({ layoutPages: later, collars: prev.collars }, prev, later, from(before, after)), true, "another write followed it");
});

test("several tidy-ups in one go chain back to the saved state", () => {
  const a = [], b = [1], c = [2];
  assert.equal(isDerivedRefresh(c, a, from(a, b, c)), true);
  assert.equal(isDerivedRefresh(c, b, from(a, b, c)), true, "the first was already seen");
  assert.equal(isDerivedRefresh(c, a, from(b, c)), false, "the first step was an edit");
});

test("wired: the store remembers a tidy-up's parent, and the two automatic ones say they are", () => {
  const s = read("lib/store.jsx");
  assert.match(s, /const setLayoutElementsQuietly = useLatestCallback\(\(updater, \{ derived = false \} = \{\}\) => \{/);
  assert.match(s, /if \(derived\) derivedFrom\.current\.set\(next, pages\);/);
  assert.match(s, /if \(!isDerivedRefresh\(current\.layoutPages, prevSnap\.layoutPages, derivedFrom\.current\)\) markTabDirty\(\);/);
  assert.match(s, /const updateTerrain = useCallback\(\(patch, \{ derived = false \} = \{\}\) =>/);
  assert.match(s, /const updateRaster = useCallback\(\(id, patch, \{ derived = false \} = \{\}\) =>/);
  assert.match(s, /!isDerivedRefresh\(v, prev\[i\], derivedFrom\.current\)/, "the watcher of the fields outside Undo");
  const l = read("modules/LayoutModule.jsx");
  assert.match(l, /setElementsQuietly\(\(prev\) => refitStarterOf\(prev \|\| \[\], f, f, credits, ""\), \{ derived: true \}\);/, "#3657's refit");
  assert.match(l, /numbersRounded: \(el\.numbersRounded \|\| 0\) \+ fixed\.get\(el\.id\)\.n \} : \{\}\) \} : el\)\), \{ derived: true \}\);/, "#2603's rounding");
  // #4177's see-through: holes under an opaque terrain
  const v = read("modules/ViewerModule.jsx");
  assert.match(v, /updateTerrain\(plan\.terrain, \{ derived: true \}\);/);
  assert.match(v, /updateRaster\(id, \{ opacity: SEE_THROUGH \}, \{ derived: true \}\)/);
});
