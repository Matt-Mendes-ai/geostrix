// Releases what a discarded three.js group holds on the GPU (moved out of ViewerModule.jsx).
export function disposeThreeGroup(group) {
  // TASKS.csv #312 — skip shared prototype geometries (module-level singletons still referenced by
  // every other layer), and give an InstancedMesh batch its own .dispose() so its instance buffers
  // are released (disposing the geometry/material alone would not, and the geometry is shared anyway).
  // TASKS.csv #4779 — and a label's own canvas texture (userData.ownsMap): disposing its material leaves the texture on the GPU
  group.traverse((obj) => { if (!obj.geometry?.userData?.sharedProto) obj.geometry?.dispose?.(); if (obj.userData?.ownsMap) obj.material?.map?.dispose?.(); obj.material?.dispose?.(); obj.dispose?.(); });
}
