// TASKS.csv #5298 — "Link outlines" (#903 / #894 / #874) moved out of ViewerModule.jsx into the lazily loaded viewer/importSolid.js for startup size:
// the same solid, list entry, re-link in place and refusal as before. Synthetic outlines only.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as THREE from "three";
import { linkWireframe } from "../src/modules/viewer/importSolid.js";

const rect = (y, cx, cz, w, h, name) => ({ name, ax: 0, ay: y, bx: 1000, by: y, contacts: [{ kind: "outline", unit: "Ore", points: [[cx - w / 2, cz - h / 2], [cx + w / 2, cz - h / 2], [cx + w / 2, cz + h / 2], [cx - w / 2, cz + h / 2]].map(([x, z]) => ({ x, y, z })) }] });

function viewer(sections) {
  const st = { surfaces: [], notices: [] };
  const c = {
    sections, boundaries: [], wireframeEnds: "flat", originRef: { current: { x: 500, y: 50, z: 500 } },
    implicitGroupRef: { current: new THREE.Group() }, implicitMeshesRef: { current: {} },
    setImplicitSurfaces: (f) => { st.surfaces = f(st.surfaces); }, setNotices: (f) => { st.notices = f(st.notices); },
  };
  Object.defineProperty(c, "implicitSurfaces", { get: () => st.surfaces });
  return { c, st };
}

test("#5298 linking a body's section outlines (now loaded on use): a closed solid in the scene and the list, its volume told; a re-link replaces it in place", async () => {
  const { c, st } = viewer([rect(0, 500, 500, 80, 50, "S1"), rect(50, 500, 500, 80, 50, "S2"), rect(100, 520, 490, 60, 40, "S3")]);
  await linkWireframe(c, "Ore");
  assert.equal(st.surfaces.length, 1); const s = st.surfaces[0];
  assert.equal(s.type, "explicit_wireframe"); assert.equal(s.params.body, "Ore"); assert.deepEqual(s.params.sections, ["S1", "S2", "S3"]);
  assert.match(s.name, /^Ore \(wireframe, 3 sections\)$/); assert.equal(s.closure, "closed");
  assert.equal(c.implicitGroupRef.current.children.length, 1); assert.ok(c.implicitMeshesRef.current[s.id]);
  assert.equal(st.notices.length, 1); assert.doesNotMatch(String(st.notices[0].message ?? st.notices[0].text ?? st.notices[0]), /Error/);
  await linkWireframe(c, "Ore");
  assert.equal(st.surfaces.length, 1, "re-linking replaces"); assert.equal(st.surfaces[0].id, s.id); assert.equal(c.implicitGroupRef.current.children.length, 1);
});

test("#5298 outlines that cannot be linked are refused with a notice, nothing added", async () => {
  const { c, st } = viewer([rect(0, 500, 500, 80, 50, "S1"), { ...rect(0.5, 520, 500, 80, 50, "S1b") }]);
  await linkWireframe(c, "Ore");
  assert.equal(st.surfaces.length, 0); assert.equal(st.notices.length, 1); assert.ok(st.notices[0] instanceof Error);
});

test("#5298 ViewerModule keeps one line for it: the lazy import with the state it needs", () => {
  const v = viewerWithSidebar();
  assert.match(v, /const linkWireframe = async \(name\) => \(await import\("\.\/viewer\/importSolid\.js"\)\)\.linkWireframe\(\{ sections, boundaries, wireframeEnds, originRef, implicitGroupRef, implicitSurfaces, implicitMeshesRef, setImplicitSurfaces, setNotices \}, name\)/);
  assert.doesNotMatch(v, /linkPlanOutlines/);
});
