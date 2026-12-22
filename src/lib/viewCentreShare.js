// TASKS.csv #5298 — the 3D view's centre in world coordinates for tools outside it (a PLY import's default placement): at() is set by ViewerModule.jsx.
// TASKS.csv #5302 — and the view's handles for Compare (viewer/compareView.js): refs (its renderer, camera, meshes...), and split(renderer, camera,
// mount, drawMain), which Compare sets to draw two viewports and the render loop calls instead of drawMain while it is set.
// fullX(px): set with it, a pixel's x in the split -> the same point's x in the whole view, for what is found by projection (rays: compareView.js).
export const viewCentre = {};
export const wholeX = (px) => (viewCentre.fullX ? viewCentre.fullX(px) : px);
