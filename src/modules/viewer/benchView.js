// TASKS.csv #6117 — one bench of a block model in the 3D view: its blocks cut to the bench, and on them the newer holes' grades as dots in the blocks'
// colours. Loaded by the Newer holes pane only. The models themselves are hidden in the drawing, not in the project (compareView.js makeSplit).
// Scene axes: x = E, y = up, z = -N.
import * as THREE from "three";
import { makeVoxelColorResolverRGB } from "../../lib/layers.js";
import { voxelCellShown } from "../../lib/viewer/geomath.js";

const EDGES_UP_TO = 30000; // blocks: with more, their edges are only a grey haze

// the blocks that reach into lo..hi, each cut to it
export function benchBlocks(model, lo, hi) {
  const out = [];
  for (const c of model.cells) {
    const a = Math.max(lo, c.z - c.dz / 2), b = Math.min(hi, c.z + c.dz / 2);
    if (b - a > 1e-6 && Number.isFinite(c.value) && voxelCellShown(model, c)) out.push({ c, x: c.x, y: c.y, z: (a + b) / 2, dx: c.dx, dy: c.dy, dz: b - a });
  }
  return out;
}

const round = () => { // a disc, for a square point
  const k = document.createElement("canvas"); k.width = k.height = 32;
  const g = k.getContext("2d"); g.fillStyle = "#fff"; g.beginPath(); g.arc(16, 16, 15, 0, 2 * Math.PI); g.fill();
  return new THREE.CanvasTexture(k);
};
const points = (at, colours, size, map, order) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(colours, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ size, sizeAttenuation: false, vertexColors: true, map, alphaTest: 0.5, depthTest: false }));
  p.renderOrder = order;
  return p;
};

// samples: compareNewerHoles' points of this bench; origin: the scene's world origin; ratio: the screen's pixels per CSS pixel -> a group
export function benchGroup(model, samples, { lo, hi, origin, ratio = 1 }) {
  const group = new THREE.Group(), blocks = benchBlocks(model, lo, hi), rgb = makeVoxelColorResolverRGB(model), colour = new THREE.Color(), m = new THREE.Matrix4();
  group.name = "newer-holes-bench";
  const set = (v, c) => { const [r, g, b] = rgb(v, c); return colour.setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace); };
  const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial(), Math.max(1, blocks.length));
  mesh.count = blocks.length;
  const lines = blocks.length <= EDGES_UP_TO ? [] : null, y = hi - origin.z;
  blocks.forEach((b, i) => {
    const x = b.x - origin.x, z = origin.y - b.y, top = b.z + b.dz / 2 - origin.z + 0.02;
    m.makeScale(b.dx, b.dz, b.dy).setPosition(x, b.z - origin.z, z); mesh.setMatrixAt(i, m); mesh.setColorAt(i, set(b.c.value, b.c));
    if (lines) { const x0 = x - b.dx / 2, x1 = x + b.dx / 2, z0 = z - b.dy / 2, z1 = z + b.dy / 2; lines.push(x0, top, z0, x1, top, z0, x1, top, z0, x1, top, z1, x1, top, z1, x0, top, z1, x0, top, z1, x0, top, z0); }
  });
  group.add(mesh);
  if (lines?.length) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(lines, 3)); group.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.45 }))); }
  if (samples.length) {
    const at = [], ink = [], fill = [], dark = new THREE.Color("#1a2028");
    for (const s of samples) { at.push(s.x - origin.x, y + 0.05, origin.y - s.y); ink.push(dark.r, dark.g, dark.b); const c = set(s.hole); fill.push(c.r, c.g, c.b); }
    const map = round();
    group.add(points(at, ink, 15 * ratio, map, 20), points(at, fill, 10 * ratio, map, 21));
  }
  return group;
}

export function dropGroup(group) {
  group?.parent?.remove(group);
  group?.traverse((o) => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.dispose(); if (o.isInstancedMesh) o.dispose(); });
}
