// TASKS.csv #314 (#330 Leapfrog review) — GemPy can return NaN vertex coordinates; FastAPI serialises NaN
// as JSON null with HTTP 200, so a broken surface used to arrive looking like a success and be built into a
// mesh with NaN positions (invisible, and poisoning its bounding box, so "zoom to surface" went nowhere).
// Every triangle touching a bad vertex is dropped. The bad vertices stay in the array (indices must not
// shift) but are moved onto a finite vertex so the mesh's bounding box stays true; nothing references them.
// TASKS.csv #4636 (audit of 5dd0fc2, GS-16) — every face is checked too, whether or not a vertex is bad: three
// whole-number indices into the vertex array. A face pointing past it, at a negative or fractional index, or not
// a triple, is dropped and counted in invalidFaces (droppedFaces counts both kinds). The early return when every
// vertex was finite let [0, 1, 3] on three vertices through.
// -> { vertices, faces, badVertices, droppedFaces, invalidFaces }; a clean mesh comes back as the same arrays
export function sanitizeMesh(vertices, faces) {
  const n = vertices?.length || 0, inF = faces || [];
  const ok = (v) => Array.isArray(v) && v.length >= 3 && Number.isFinite(v[0]) && Number.isFinite(v[1]) && Number.isFinite(v[2]);
  const bad = new Set();
  for (let i = 0; i < n; i++) if (!ok(vertices[i])) bad.add(i);
  const index = (i) => Number.isInteger(i) && i >= 0 && i < n;
  const wellFormed = (f) => Array.isArray(f) && f.length === 3 && index(f[0]) && index(f[1]) && index(f[2]);
  let invalidFaces = 0;
  const cleanF = inF.filter((f) => {
    if (!wellFormed(f)) { invalidFaces++; return false; }
    return !(bad.has(f[0]) || bad.has(f[1]) || bad.has(f[2]));
  });
  const droppedFaces = inF.length - cleanF.length;
  if (!bad.size) return { vertices, faces: droppedFaces || !faces ? cleanF : faces, badVertices: 0, droppedFaces, invalidFaces };
  if (bad.size === n) return { vertices: [], faces: [], badVertices: n, droppedFaces: inF.length, invalidFaces };
  const anchor = vertices.find(ok);
  const cleanV = vertices.map((v, i) => (bad.has(i) ? [anchor[0], anchor[1], anchor[2]] : v));
  return { vertices: cleanV, faces: cleanF, badVertices: bad.size, droppedFaces, invalidFaces };
}
