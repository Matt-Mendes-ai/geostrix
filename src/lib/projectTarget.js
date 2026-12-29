// TASKS.csv #2287 (review #2174) — the CRS that imported files are reprojected INTO. While the project CRS is not set, project.epsg holds a placeholder
// (EPSG:3156, BC UTM 9N, #615): an MGA GeoTIFF was moved 21,500 km into it and an MGA claim's area came out 3.2x too large. No target then:
// the importers keep the file's own coordinates and say so (their 'no project CRS' branches).
export const projectTargetEpsg = (project) => (project?.crsSet === false ? null : project?.epsg ?? null);
// TASKS.csv #5304 — the project works on a local mine grid (#2180), tied or not: a file's CRS never replaces it
export const onLocalGrid = (project) => project?.crsSet === false && !!project?.localGrid;
// TASKS.csv #5304 — what a block model's files say they are in on a local grid: its blocks are square to that grid, so they are written in its own numbers (as a
// mesh is, #2225) and never through the tie, which would turn them. Export text: English
export function gridFrameText({ localGrid: g }) {
  const rl = g.rlOffset != null && g.rlOffset !== "" ? Number(g.rlOffset) : 0;
  return `local grid${g.name ? ` "${g.name}"` : ""}, no EPSG code${g.tie?.epsg ? ` (tied to EPSG:${g.tie.epsg})` : ""}${rl ? `; heights are elevations, grid RL = elevation ${rl < 0 ? "-" : "+"} ${Math.abs(rl)} m` : ""}`;
}
