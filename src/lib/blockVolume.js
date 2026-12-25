// one block's volume, a partial one by its filled share (coverage). On its own since TASKS.csv #5725: opening a project reads it, and lib/gradeTonnage.js loads on use
export const blockVolume = (c) => (Number.isFinite(c.coverage) ? c.coverage : 1) * c.dx * c.dy * c.dz;
