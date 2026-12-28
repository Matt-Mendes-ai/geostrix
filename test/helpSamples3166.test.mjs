// TASKS.csv #3166 — no Help how-to sends the reader to Woodjam (no build offered it since #3100); each names a sample the app offers, or
// the reader's own data. TASKS.csv #4322 — Woodjam is offered again (a download of the copy GeoStrix hosts): the two how-tos it was the best
// example for (its IP lines, its ZTEM inversion) point back to it, and only those.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PAGES } from "../src/help/content.js";

const menu = fs.readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");

test("no how-to names Woodjam or its ZTEM model (#4322; #4559: DC / IP moved to the bundled Black Mountain; #4369: a block model's range runs on WA lode gold, with its own estimate)", () => {
  const named = PAGES.filter((p) => /Woodjam|ZTEM/.test(JSON.stringify(p))).map((p) => p.id).sort();
  assert.deepEqual(named, []);
});

test("every how-to's sample is one File > Open Sample Project lists, or the reader's own data", () => {
  const offered = new Set(["Macpass zinc-lead-silver", "Blake River gravity", "Osborne magnetics", "Black Mountain", "Carbo Creek", "Altia South", "Woodjam", "Harry", "Silvertip", "Perk-Rocky", "WA lode gold", "WA zinc-copper", "WA bedded iron", "Century", "Blake River", "Mount Raymond", "Edinburgh Park", "Rouyn-Noranda", "WA palaeochannel uranium"]); // #4403: the bundled Geophysics samples
  for (const name of offered) assert.ok(menu.includes(`L("${name}`) || menu.includes(name), `the menu offers ${name}`);
  for (const p of PAGES) {
    // the sample field also names outside data (a USGS release, a contractor's survey): the steps the reader follows are what is checked
    for (const step of p.howto?.steps || []) {
      const m = step.match(/Open Sample Project > ([^(.,]+)/);
      if (m) assert.ok(offered.has(m[1].trim()), `${p.id}: ${m[1]}`);
    }
  }
});

test("the eight rewritten how-tos", () => {
  const byId = Object.fromEntries(PAGES.map((p) => [p.id, p]));
  for (const id of ["slice-3d", "section-by-coordinates", "slice-series", "undrilled-zones", "planned-drillholes"]) assert.equal(byId[id]?.howto?.sample, "WA lode gold", id);
  assert.match(byId["undrilled-zones"].howto.steps[1], /grade shell/i); // the walk-through rewrite (#4479) says "Make a grade shell"
  // #4369 — a block model's range walks through a block model made here from WA lode gold's assays (nothing to download); #4363 — Evidence overlay on WA zinc-copper
  assert.equal(byId["voxel-ranges"].howto.sample, "WA lode gold");
  assert.match(byId["voxel-ranges"].howto.steps[1], /Estimation/);
  assert.equal(byId["evidence-overlay"].howto.sample, "WA zinc-copper");
  assert.equal(byId.dcip.howto.sample, "Black Mountain"); // #4559: bundled, its lines placed
  assert.match(byId.dcip.howto.steps[2], /Lines in this project/);
});

test("#4403 no Geophysics walk-through needs a BC download sample", () => {
  for (const p of PAGES.filter((x) => x.area === "Geophysics" || x.id === "terrain")) assert.doesNotMatch(JSON.stringify([p.howto, p.strip]), /Harry|Silvertip|Woodjam|Perk-Rocky/, p.id);
});
