// TASKS.csv #5984 — where a 3D DC / IP survey's electrodes stand, over its blocks: a circle receives, a triangle sends, a red diamond is a remote, joined to the receivers with its
// distance. One set of points for each kind, the same size on screen at any zoom; over everything, as the hole names are (the ground would hide half of them).
import * as THREE from "three";
import { markScale, readingsOf, rolesOf } from "../dcip3dReadings.js";
import { makeTextSprite, fitScreenLabels } from "./textSprite.js";
import { disposeThreeGroup } from "./disposeGroup.js";

const NAME = "electrodes", SIZE = { r: 9, c: 11, m: 17 };
const PATHS = {
  r: (g) => { g.arc(32, 32, 22, 0, 2 * Math.PI); g.fillStyle = "#ffffff"; g.fill(); g.lineWidth = 9; g.strokeStyle = "#1a2028"; g.stroke(); },
  c: (g) => { g.moveTo(5, 10); g.lineTo(59, 10); g.lineTo(32, 58); g.closePath(); g.fillStyle = "#1a2028"; g.fill(); g.lineWidth = 5; g.strokeStyle = "#ffffff"; g.stroke(); },
  m: (g) => { g.moveTo(32, 4); g.lineTo(60, 32); g.lineTo(32, 60); g.lineTo(4, 32); g.closePath(); g.fillStyle = "#c23b22"; g.fill(); g.lineWidth = 6; g.strokeStyle = "#ffffff"; g.stroke(); },
};
function mark(kind) {
  const canvas = document.createElement("canvas"), g = canvas.getContext("2d");
  canvas.width = canvas.height = 64; g.beginPath(); PATHS[kind](g);
  const t = new THREE.CanvasTexture(canvas); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
// ends: electrodes as three.js points, relative to the scene's origin. near: { mid, apart }: seen from far off, where they would run together over the blocks, they are drawn smaller
function points(kind, ends, order, near = null) {
  const p = new THREE.Points(new THREE.BufferGeometry().setFromPoints(ends), new THREE.PointsMaterial({ map: mark(kind), size: SIZE[kind], sizeAttenuation: false, transparent: true, depthTest: false, depthWrite: false, alphaTest: 0.05 }));
  p.userData.ownsMap = true; p.userData.kind = kind; p.renderOrder = 900 + order;
  if (near?.apart) p.onBeforeRender = (renderer, _s, camera) => {
    const h = renderer.getRenderTarget()?.height || renderer.domElement.height / renderer.getPixelRatio(), perM = camera.isPerspectiveCamera ? (h * camera.projectionMatrix.elements[5]) / (2 * camera.position.distanceTo(near.mid)) : (camera.zoom * h) / (camera.top - camera.bottom);
    p.material.size = SIZE[kind] * Math.max(0.5, markScale(near.apart * perM, 0.6 * SIZE.r, 1)); // under half its size a mark is no longer seen on the colours
  };
  return p;
}
const away = (m) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);

// models: those that show their electrodes. A run's two models share theirs: drawn once. -> whether anything changed
export function drawElectrodes(root, origin, models) {
  const runs = new Map();
  for (const m of models) { const d = readingsOf(m), k = m.params?.generatedAt || m.id; if (d && !(runs.get(k)?.n >= d.n)) runs.set(k, d); }
  const { x: ox, y: oy, z: oz } = origin, sign = `${ox},${oy},${oz}|${[...runs].map(([k, d]) => `${k}:${d.n}`).join("|")}`;
  let group = root.children.find((c) => c.name === NAME);
  if (group?.userData.sign === sign) return false;
  if (group) { disposeThreeGroup(group); root.remove(group); }
  if (!runs.size) return !!group;
  group = new THREE.Group(); group.name = NAME; group.userData.sign = sign;
  const at = ([x, y, z]) => new THREE.Vector3(x - ox, z - oz, oy - y);
  for (const d of runs.values()) {
    const { receivers, currents, remotes, shared, box, apart } = rolesOf(d), of = (list) => list.map((i) => at(d.electrodes[i]));
    const ends = shared ? [...new Set([...receivers, ...currents])] : receivers;
    const mid = at([(box[0] + box[1]) / 2, (box[2] + box[3]) / 2, receivers.reduce((a, i) => a + d.electrodes[i][2], 0) / receivers.length]);
    if (!shared && currents.length) group.add(points("c", of(currents), 0, { mid, apart }));
    group.add(points("r", of(ends), 1, { mid, apart }));
    if (!remotes.length) continue;
    for (const { i, m } of remotes) {
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints([mid, at(d.electrodes[i])]), new THREE.LineDashedMaterial({ color: 0xc23b22, dashSize: m / 60, gapSize: m / 90, transparent: true, opacity: 0.8 }));
      line.computeLineDistances(); group.add(line);
      const name = makeTextSprite(away(m), { color: "#8a1d1d" });
      name.position.copy(at(d.electrodes[i]));
      name.onBeforeRender = (renderer, _s, camera) => { fitScreenLabels({ children: [name] }, camera, renderer.getRenderTarget()?.height || renderer.domElement.height / renderer.getPixelRatio()); name.updateMatrixWorld(); };
      group.add(name);
    }
    group.add(points("m", of(remotes.map((r) => r.i)), 2));
  }
  root.add(group);
  return true;
}
