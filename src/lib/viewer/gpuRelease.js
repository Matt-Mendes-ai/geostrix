// TASKS.csv #5277 (Matt: the window crashed while he made a bunch of imported DXF surfaces visible) — a mesh that is hidden keeps its GPU buffers (three.js frees them only on
// dispose), so hiding 30 big surfaces freed nothing (measured: 413 MB of GPU memory before and after hiding seven 0.4M-triangle meshes). geometry.dispose() frees the GPU copy only;
// the arrays stay on the CPU (picking, sections, volumes and export read them) and three uploads the geometry again the next time the mesh is drawn. A drawing copy (#795)
// shares the mesh's attributes through a geometry of its own: it is released with its mesh. Small meshes are left alone (a re-upload each time they are shown would cost more
// than the memory they hold). Pure: the objects only need .visible, .geometry and .userData.
export const GPU_RELEASE_MIN_TRIANGLES = 50000;

const trianglesOf = (g) => ((g?.index ? g.index.count : g?.attributes?.position?.count) || 0) / 3;

// meshes: id -> mesh. -> the number of meshes whose GPU copy was released by this call
export function releaseHiddenGpu(meshes, minTriangles = GPU_RELEASE_MIN_TRIANGLES) {
  let released = 0;
  for (const mesh of Object.values(meshes || {})) {
    const g = mesh?.geometry;
    if (!g || typeof g.dispose !== "function") continue;
    const ud = mesh.userData || (mesh.userData = {});
    if (mesh.visible !== false) { delete ud.gpuReleased; continue; } // shown: three uploads it again by itself
    if (ud.gpuReleased || trianglesOf(g) < minTriangles) continue;
    g.dispose();
    ud.lod?.child?.geometry?.dispose?.();
    ud.gpuReleased = true;
    released++;
  }
  return released;
}
