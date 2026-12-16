// TASKS.csv #5227 — the manual's worked example of the whole route uses Figure 1's seven holes as one collar table a reader can type: imported
// and desurveyed by the app's own code, it must put the same holes on the section as the figure says.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { EXAMPLE, routeCollars, selection, sectionOf } from "../src/lib/sectionSelectionExample.js";
import { desurveyHole } from "../src/lib/desurvey.js";
import { corridorRuns } from "../src/lib/sectionCorridor.js";

test("#5227 the typed collar table gives the holes of Figure 1", () => {
  const { a, b } = sectionOf(EXAMPLE);
  const on = routeCollars(EXAMPLE).filter((c) => {
    const pts = desurveyHole({ hole_id: c.hole_id, x: c.easting, y: c.northing, z: c.elevation, depth: c.depth, azimuth: c.azimuth, dip: c.dip }, [], "minimumCurvature");
    return corridorRuns(pts.map((p) => ({ md: p.md, x: p.x, y: p.y })), a, b, EXAMPLE.buffer).runs.length;
  }).map((c) => c.hole_id);
  assert.deepEqual(on, selection(EXAMPLE).filter((s) => s.inside).map((s) => s.id));
});

test("#5227 the section window's page carries the route as Figure 3, with its steps, data and picture, in every language", () => {
  for (const [dir, word] of [["", "Figure 3"], ["es/", "Figura 3"], ["pt-br/", "Figura 3"], ["fr/", "Figure 3"], ["ar/", "الشكل 3"]]) {
    const html = fs.readFileSync(new URL(`../website/${dir}help/strixviewer/section-window.html`, import.meta.url), "utf8");
    const f = (html.match(/<figure class="fig numbered".*?<\/figure>/gs) || [])[2];
    assert.ok(f, dir);
    assert.ok(f.includes(word), `${dir}: ${word}`);
    assert.match(f, /<ol class="walk">(<li>[\s\S]*?<\/li>){6}<\/ol>/, dir);
    assert.match(f, /<img src="\/help\/img\/section-route\.webp" alt="[^"]+"/, dir);
    for (const c of routeCollars(EXAMPLE)) assert.ok(f.includes(`<th scope="row">${c.hole_id}</th><td>${c.easting}</td>`), `${dir}${c.hole_id}`);
  }
  assert.ok(fs.existsSync(new URL("../website/help/img/section-route.webp", import.meta.url)));
});
