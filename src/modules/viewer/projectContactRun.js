// "Project contact to depth": the draped trace swept down-dip (lib/projectedContact.js), registered exactly like an imported solid (#148), in
// implicitMeshesRef / implicitSurfaces, so it gets show / hide, remove, query, export, persistence and section intersection for free. Tagged type
// "projected_contact" with the parameters that made it, so it can never be mistaken for a GemPy result: it is a geometric extrapolation of outcrop
// data, nothing more. TASKS.csv #5888 — moved out of ViewerModule.jsx, loaded with the first projection.
import * as THREE from "three";
import { orientationAt } from "../../lib/mapLayers.js";
import { projectedContact } from "../../lib/projectedContact.js";
import { sampleTerrainElevation } from "../../lib/viewer/geomath.js";
import { notice, asFailure } from "../../lib/notices.js";
import { t as tr } from "../../lib/i18n.js";

export function projectContact({ settings, contact, layer, measurements }, { implicitGroupRef, implicitMeshesRef, originRef, setImplicitSurfaces, setNotices, terrain }) {
  const o = originRef.current;
  const meas = measurements.map((r) => ({ ...r }));
  let fromData = 0, fromManual = 0;
  const orient = (x, y) => {
    const hit = meas.length ? orientationAt(x, y, meas, settings.radius) : null;
    if (hit) { fromData++; return hit; }
    fromManual++;
    return { dip: settings.manualDip, dipDir: settings.manualDipDir };
  };
  const { vertices, indices, clampedDips: clamped, tooLong } = projectedContact(contact.lines, orient, (x, y) => sampleTerrainElevation(terrain, x, y), { depth: settings.depth });
  if (tooLong) { setNotices((p) => [...p, asFailure(notice("That contact is too long to project."))]); return; }
  if (vertices.length < 9) { setNotices((p) => [...p, asFailure(notice("That contact is too short to project."))]); return; }
  const scene = new Float32Array(vertices.length);
  for (let i = 0; i < vertices.length; i += 3) { scene[i] = vertices[i] - o.x; scene[i + 1] = vertices[i + 2] - o.z; scene[i + 2] = o.y - vertices[i + 1]; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(scene, 3));
  geo.setIndex(new THREE.BufferAttribute(indices, 1));
  geo.computeVertexNormals();
  const labelFor = (v) => layer.categories?.find((c) => c.value === v)?.label || v || "(no value)";
  const color = layer.categories?.find((c) => c.value === contact.units[0])?.color || "#c8a24a";
  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide, transparent: true, opacity: 0.7 }));
  const name = `Projected contact: ${labelFor(contact.units[0])} | ${labelFor(contact.units[1])}`;
  const nVerts = vertices.length / 3;
  mesh.userData = { tip: `${name}\n${settings.depth} m down-dip from the mapped trace` };
  implicitGroupRef.current?.add(mesh);
  const id = `impl_${Date.now()}_mapproj`;
  implicitMeshesRef.current[id] = mesh;
  const total = fromData + fromManual || 1;
  setImplicitSurfaces((p) => [...p, {
    id, name, visible: true, color, opacity: 0.7,
    vertexCount: nVerts, faceCount: indices.length / 3,
    type: "projected_contact", relationships: [], closure: null,
    params: {
      tool: "surface map dip projection", mapLayer: layer.name, attribute: layer.styleField, contact: contact.units,
      depthM: settings.depth, measurementTypes: settings.classes, searchRadiusM: settings.radius,
      fallbackDip: settings.manualDip, fallbackDipDirection: settings.manualDipDir,
      traceVerticesDipFromMeasurements: fromData, traceVerticesDipFromFallback: fromManual, dipsClampedTo10: clamped,
      snapToleranceM: settings.tolerance, createdAt: new Date().toISOString(),
    },
  }]);
  const pct = Math.round((100 * fromData) / total);
  setNotices((p) => [...p, notice("{name}: {v} m of mapped contact projected {depth} m below surface ({nVerts} vertices). Dip came from outcrop measurements along {pct}% of the trace{v2}{v3}. A straight dip extrapolation, not a model: check it against drilling.", { name, v: Math.round(contact.lengthM).toLocaleString(), depth: settings.depth, nVerts: nVerts.toLocaleString(), pct, v2: fromManual ? tr(" and from the typed {manualDip}°→{manualDipDir}° along the rest (no chosen measurement within {radius} m)", { manualDip: settings.manualDip, manualDipDir: settings.manualDipDir, radius: settings.radius }) : "", v3: clamped ? tr("; {clamped} sub-10° dip(s) were steepened to 10°", { clamped }) : "" })]);
}
