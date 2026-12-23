// TASKS.csv #5421 — the drill plan sheet: a closed boundary's last side is drawn (and counts for the legend), and overlapping polygons never cancel each other's fill. Synthetic data only.
import test from "node:test";
import assert from "node:assert/strict";
import { planLayerDrawing, planLayerLegend, planWorldRect } from "../src/lib/planLayers.js";
import { pxPerMetre } from "../src/lib/pagePxScale.js";

const el = { id: "dp", type: "drillplan", w: 800, h: 600, scale: 5000, centre: { x: 1000, y: 2000 } };
const rect = planWorldRect(el), ppm = pxPerMetre(el.scale);
const px = (x, y) => [(el.w / 2 + (x - el.centre.x) * ppm) * 10, (el.h / 2 - (y - el.centre.y) * ppm) * 10]; // the path's unit: tenths of a frame px
const square = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
const poly = (features) => ({ id: "g", name: "g", geomType: "polygon", visible: true, color: "#cc8844", features: features.map((parts) => ({ parts, attributes: {} })) });
const bnd = (polylines, over = {}) => ({ id: "b", name: "Claim", visible: true, color: "#aa0000", polylines: polylines.map((l) => l.map(([x, y]) => ({ x, y }))), ...over });

// the path's sub-paths as point lists (M, l, h, v, z — what planLayers writes)
function rings(d) {
  const out = [];
  let x = 0, y = 0, cur = null;
  for (const [, c, args] of d.matchAll(/([Mlhvz])([^Mlhvz]*)/g)) {
    const n = args.trim() ? args.trim().split(/\s+/).map(Number) : [];
    if (c === "M") { [x, y] = n; cur = { pts: [[x, y]], closed: false }; out.push(cur); }
    else if (c === "l") for (let i = 0; i < n.length; i += 2) cur.pts.push([(x += n[i]), (y += n[i + 1])]);
    else if (c === "h") cur.pts.push([(x += n[0] || 0), y]);
    else if (c === "v") cur.pts.push([x, (y += n[0])]);
    else cur.closed = true;
  }
  return out;
}
// filled at a world point, by the fill rule the drawing asks for, over all the fill paths together (a later path paints over, never cancels)
function filled(drawing, wx, wy) {
  const [X, Y] = px(wx, wy);
  return drawing.filter((p) => p.kind === "fill").some((p) => {
    let wind = 0, cross = 0;
    for (const { pts } of rings(p.d)) for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [ax, ay] = pts[j], [bx, by] = pts[i];
      if ((ay > Y) === (by > Y) || X >= ax + ((Y - ay) / (by - ay)) * (bx - ax)) continue;
      cross++; wind += by > ay ? 1 : -1;
    }
    return p.evenodd ? cross % 2 === 1 : wind !== 0;
  });
}
const fill = (features) => planLayerDrawing({ mapLayers: [poly(features)], boundaries: [], ids: { mapIds: ["g"], boundaryIds: [] }, el });
const lines = (b) => planLayerDrawing({ mapLayers: [], boundaries: [b], ids: { mapIds: [], boundaryIds: ["b"] }, el });

test("a boundary with no closed flags is drawn closed; one flagged open stays open", () => {
  const open = [[950, 1950], [990, 1950], [990, 1990], [950, 1990]]; // the first point is not repeated
  assert.equal(rings(lines(bnd([open]))[0].d)[0].closed, true);
  assert.equal(rings(lines(bnd([open], { closedFlags: [false] }))[0].d)[0].closed, false);
  assert.deepEqual(rings(lines(bnd([open, open], { closedFlags: [false, true] }))[0].d).map((r) => r.closed), [false, true]);
  assert.equal(rings(lines(bnd([open.slice(0, 2)]))[0].d)[0].closed, false, "two points are a line");
});

test("a boundary that crosses the frame only with its closing side is listed", () => {
  const [x0, y0, x1, y1] = rect;
  const around = [[(x0 + x1) / 2, y0 - 500], [x0 - 500, y0 - 500], [x0 - 500, y1 + 500], [(x0 + x1) / 2, y1 + 500]]; // only the last side (back to the start) crosses
  const L = (b) => planLayerLegend({ mapLayers: [], boundaries: [b], rect }).boundaryIds;
  assert.deepEqual(L(bnd([around])), ["b"]);
  assert.deepEqual(L(bnd([around], { closedFlags: [false] })), []);
});

test("two overlapping polygons with holes stay filled where they overlap, and each hole stays open", () => {
  const a = [square(900, 1900, 80), square(910, 1910, 20)], b = [square(940, 1940, 80), square(990, 1990, 20)];
  const d = fill([a, b]);
  assert.equal(filled(d, 960, 1960), true, "the overlap");
  assert.equal(filled(d, 920, 1920), false, "a's hole");
  assert.equal(filled(d, 1000, 2000), false, "b's hole");
  assert.equal(filled(d, 1010, 1945), true, "b alone");
});

test("the ring direction in the file does not matter: opposite windings, a hole covered by a neighbour, an island in a hole", () => {
  const cw = fill([[square(900, 1900, 60)], [square(930, 1930, 60).reverse()]]);
  assert.equal(filled(cw, 945, 1945), true, "two simple polygons of opposite direction");
  const holeFirst = fill([[square(920, 1920, 20), square(900, 1900, 60), square(925, 1925, 10)]]);
  assert.equal(filled(holeFirst, 910, 1910), true);
  assert.equal(filled(holeFirst, 922, 1922), false, "the hole, given before the outer ring");
  assert.equal(filled(holeFirst, 930, 1930), true, "the island in the hole");
  const covered = fill([[square(900, 1900, 80), square(920, 1920, 30)], [square(925, 1925, 20)]]);
  assert.equal(filled(covered, 935, 1935), true, "the neighbour that fills the hole");
});

test("many-part and many-hole features stay quick and are one path", () => {
  const parts = [square(900, 1900, 190)];
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) parts.push(square(902 + i * 4.5, 1902 + j * 4.5, 3));
  const t0 = performance.now(), d = fill([parts]);
  assert.equal(d.length, 1);
  assert.equal(filled(d, 903, 1903), false);
  assert.ok(performance.now() - t0 < 4000);
});
