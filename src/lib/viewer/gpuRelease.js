// TASKS.csv #5277 (Matt: the window crashed while he made a bunch of imported DXF surfaces visible) — a mesh that is hidden keeps its GPU buffers (three.js frees them only on
// dispose), so hiding 30 big surfaces freed nothing (measured: 433 MB of GPU memory before and after hiding a 1.5M-triangle mesh, 343 MB after this). geometry.dispose() frees the GPU
// copy only; the arrays stay on the CPU (picking, sections, volumes and export read them) and three uploads the geometry again the next time the mesh is drawn. That upload is a hitch
// (measured on an integrated GPU: 150-270 ms per million triangles, 233-414 ms for 1.5M), so it is paid only under pressure: while the triangles resident on the GPU (shown ones, and
// hidden ones not yet released) are over RESIDENT_BUDGET, the biggest hidden meshes are released until they are under it. A few big meshes toggled by hand never hitch. A drawing
// copy (#795) shares the mesh's attributes through a geometry of its own: it is released with its mesh. Pure: the objects only need .visible, .geometry and .userData.
export const GPU_RELEASE_MIN_TRIANGLES = 50000;
export const RESIDENT_BUDGET = 6_000_000; // 4.0M resident triangles measured 433 MB of GPU memory on a shared-memory (integrated) GPU: over 6M it runs to about 650 MB

const trianglesOf = (g) => ((g?.index ? g.index.count : g?.attributes?.position?.count) || 0) / 3;

// meshes: id -> mesh. -> the number of meshes whose GPU copy was released by this call
export function releaseHiddenGpu(meshes, budget = RESIDENT_BUDGET, minTriangles = GPU_RELEASE_MIN_TRIANGLES) {
  let resident = 0;
  const hidden = [];
  for (const mesh of Object.values(meshes || {})) {
    const g = mesh?.geometry;
    if (!g || typeof g.dispose !== "function") continue;
    const ud = mesh.userData || (mesh.userData = {});
    if (mesh.visible !== false) { delete ud.gpuReleased; resident += trianglesOf(g); continue; } // shown: three uploads it again by itself
    if (ud.gpuReleased) continue;
    const tris = trianglesOf(g);
    resident += tris;
    if (tris >= minTriangles) hidden.push({ mesh, g, ud, tris });
  }
  if (resident <= budget) return 0;
  hidden.sort((a, b) => b.tris - a.tris);
  let released = 0;
  for (const h of hidden) {
    if (resident <= budget) break;
    h.g.dispose();
    h.ud.lod?.child?.geometry?.dispose?.();
    h.ud.gpuReleased = true;
    resident -= h.tris;
    released++;
  }
  return released;
}
