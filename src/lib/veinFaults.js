// TASKS.csv #5586 step 2 ("B2") — a vein across a built fault: one piece per side, each ended on the fault. Before this a vein run read no faults, and a vein
// that a fault had moved was drawn as one sheet turned to lie between its two parts (up to 12 m off a 2 m vein moved 28 m). The rule and the pass marks,
// written before it was measured: docs/ideas/vein-across-a-fault.md. How a vein ends is as before (#5585).
// Pure: world ENU, as vein.js. A fault is its built triangle mesh: { positions: [x, y, z, ...], indices } in that frame.
import { buildMeshQuery, closestPointOnMesh, segmentIntersections } from "./meshQuery.js";
import { solidOf, tooSmall } from "./vein.js";

const DEG = 180 / Math.PI;
export const MIN_FAULT_ANGLE = 20; // degrees: a fault nearer than this to the vein runs along it, and moves nothing that a cut could put back

const midOf = (i) => ({ x: (i.hw.x + i.fw.x) / 2, y: (i.hw.y + i.fw.y) / 2, z: (i.hw.z + i.fw.z) / 2 });

// one built fault -> { at(p): distance from it, signed by its triangles' facing; through(a, b): the unit normal where the segment a-b goes through it, or null }
function faultOf({ positions, indices }) {
  const q = buildMeshQuery(positions, indices);
  if (!q) return null;
  const normal = (k) => {
    const [a, b, c] = [0, 1, 2].map((n) => indices[k * 3 + n] * 3);
    const e = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
    const f = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]], l = Math.hypot(n[0], n[1], n[2]) || 1;
    return [n[0] / l, n[1] / l, n[2] / l];
  };
  // past the fault's edges the nearest point is on an edge, and the distance is that to the edge triangle's plane: the fault carried on, as a cut needs it
  const at = (p) => {
    const c = closestPointOnMesh(q, p);
    if (!c) return 0;
    const n = normal(c.triangle);
    return (p.x - c.point.x) * n[0] + (p.y - c.point.y) * n[1] + (p.z - c.point.z) * n[2];
  };
  const through = (a, b) => {
    const [s] = segmentIntersections(q, a, b); // the surface itself: not its extension
    if (s === undefined) return null;
    const c = closestPointOnMesh(q, { x: a.x + s * (b.x - a.x), y: a.y + s * (b.y - a.y), z: a.z + s * (b.z - a.z) });
    return c ? normal(c.triangle) : null;
  };
  return { at, through };
}

// Which of the built faults cut this vein, and the intercepts on each side. faults: [mesh]; poles: the vein's own (unit, {x, y, z}), from the whole set's fit,
// and the holes' own plane too when the core overruled it: core on one side of the fault can lie along it, and the fault was then left out (#6011).
// A fault cuts when the intercepts lie on both its sides, its surface lies between each one and the nearest on the other side (a fault that ends among the
// holes, or lies off to one side, does not), and it stands MIN_FAULT_ANGLE or more to one of the poles.
// -> null when none does, else [{ ids: indices into intercepts, keep(p): >= 0 on this block's side of every fault }], the largest block first
export function faultBlocks(intercepts, faults, ...poles) {
  const mids = intercepts.map(midOf), cuts = [];
  for (const mesh of faults || []) {
    const f = faultOf(mesh);
    if (!f) continue;
    const side = mids.map((p) => (f.at(p) >= 0 ? 1 : -1));
    if (side.every((s) => s === side[0])) continue;
    const sum = [0, 0, 0];
    const between = mids.every((a, i) => {
      let near = null, best = Infinity;
      mids.forEach((b, k) => { const d = side[k] !== side[i] ? Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) : Infinity; if (d < best) { best = d; near = b; } });
      const n = f.through(a, near);
      if (!n) return false;
      const sign = n[0] * sum[0] + n[1] * sum[1] + n[2] * sum[2] < 0 ? -1 : 1;
      n.forEach((x, k) => { sum[k] += sign * x; });
      return true;
    });
    if (!between) continue;
    const len = Math.hypot(sum[0], sum[1], sum[2]) || 1, along = (pole) => Math.acos(Math.min(1, Math.abs(sum[0] * pole.x + sum[1] * pole.y + sum[2] * pole.z) / len)) * DEG < MIN_FAULT_ANGLE;
    if (poles.every(along)) continue;
    cuts.push({ at: f.at, side, name: mesh.name });
  }
  if (!cuts.length) return null;
  const by = new Map();
  intercepts.forEach((_, i) => { const key = cuts.map((c) => c.side[i]).join(); (by.get(key) || by.set(key, []).get(key)).push(i); });
  return [...by.values()].sort((a, b) => b.length - a.length).map((ids) => {
    const past = (c, p) => c.side[ids[0]] * c.at(p);
    // by: the name of the fault p is farthest past, so the one crossed first on the way out of the block
    return { ids, keep: (p) => cuts.reduce((least, c) => Math.min(least, past(c, p)), Infinity), by: (p) => cuts.reduce((a, c) => (past(c, p) < past(a, p) ? c : a)).name };
  });
}

// A built vein model ended on the faults: nothing where keep < 0, both walls on the fault. The midplane's triangles are cut where keep is 0, and each wall's
// own point is moved along the vein onto the fault (the fault is oblique to the wall, so the two walls end at different places).
// model: buildVeinModel's; keep: a block's, from faultBlocks. -> the model with its walls, midplane and solid ended, and field.keep for veinExtent.js
export function cutVein(model, keep, by) {
  const f = model.field, { nu, nv } = f, side = new Float64Array(nu * nv);
  const node = (k) => ({ u: f.uMin + (k % nu) * f.du, v: f.vMin + Math.floor(k / nu) * f.dv, w: f.w[k], t: f.t[k] });
  for (let k = 0; k < nu * nv; k++) if (f.ok[k]) { const q = node(k); side[k] = keep(f.toWorld(q.u, q.v, q.w)); }
  const H = 0.5;
  const wall = (u, v, w, clear, onCut) => { // clear: the midplane is half a thickness or more from every fault here, so neither wall can be past one
    const p = f.toWorld(u, v, w);
    if (clear) return p;
    const s = keep(p);
    if (!onCut && s >= 0) return p;
    const gu = (keep(f.toWorld(u + H, v, w)) - keep(f.toWorld(u - H, v, w))) / (2 * H), gv = (keep(f.toWorld(u, v + H, w)) - keep(f.toWorld(u, v - H, w))) / (2 * H);
    const g2 = gu * gu + gv * gv;
    if (g2 < 0.04) return p; // the fault runs along the vein just here: nowhere along it to go
    return f.toWorld(u - (s / g2) * gu, v - (s / g2) * gv, w);
  };
  const mid = [], hw = [], fw = [], faces = [], index = new Map(), ends = new Set(); // ends: the faults the sheet really stops on
  const add = (key, q, onCut, clear = false) => {
    let i = index.get(key);
    if (i === undefined) {
      i = mid.length; index.set(key, i);
      mid.push(f.toWorld(q.u, q.v, q.w));
      hw.push(wall(q.u, q.v, q.w + q.t / 2, clear, onCut));
      fw.push(wall(q.u, q.v, q.w - q.t / 2, clear, onCut));
    }
    return i;
  };
  const tri = (ks) => {
    const poly = [];
    ks.forEach((k, e) => {
      const l = ks[(e + 1) % 3];
      if (side[k] >= 0) poly.push(add(k, node(k), false, side[k] >= f.t[k] / 2));
      if (side[k] >= 0 !== side[l] >= 0) {
        const past = node(side[k] >= 0 ? l : k), name = by?.(f.toWorld(past.u, past.v, past.w));
        if (name) ends.add(name);
        const [x, y] = k < l ? [k, l] : [l, k], g = side[x] / (side[x] - side[y]), p = node(x), q = node(y);
        poly.push(add(`${x}_${y}`, { u: p.u + g * (q.u - p.u), v: p.v + g * (q.v - p.v), w: p.w + g * (q.w - p.w), t: p.t + g * (q.t - p.t) }, true));
      }
    });
    for (let i = 1; i + 1 < poly.length; i++) faces.push([poly[0], poly[i], poly[i + 1]]);
  };
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) {
    const a = j * nu + i, b = a + 1, d = a + nu, c = d + 1; // the cells vein.js meshes: all four corners informed
    if (f.ok[a] && f.ok[b] && f.ok[c] && f.ok[d]) { tri([a, b, c]); tri([a, c, d]); }
  }
  if (!faces.length) throw tooSmall();
  return {
    ...model,
    endedOnFaults: [...ends].sort(),
    field: { ...f, side, keep },
    midplane: { positions: mid, faces },
    hangingwall: { positions: hw, faces },
    footwall: { positions: fw, faces },
    solid: solidOf(hw, fw, faces),
  };
}
