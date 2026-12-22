// TASKS.csv #5368 — the 3D View's start card is for a project with nothing to look at. Holes are one kind of content among many: a terrain, a map, a
// solid, a surface, a block model, planned holes, design lines or a section each take the card away. A new collection the view draws goes in the call.
export const nothingToShow = ({ terrain = null, layers = {}, ...lists }) =>
  !terrain && !Object.values(layers || {}).some((rows) => rows?.length) && !Object.values(lists).some((list) => list?.length);
