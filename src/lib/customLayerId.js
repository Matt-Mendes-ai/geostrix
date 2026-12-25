// TASKS.csv #5777 — the one place a custom layer's id is made. Everything that replaces, styles or removes a layer finds it by the id, so
// two layers with one id is a loss of data, and the time alone is not enough: a loop makes several within a millisecond.
// The count keeps two of one millisecond apart for certain (five random letters alone met about once in 30 runs of 2,000).
let made = 0;
export const newCustomLayerId = (prefix = "custom_") => `${prefix}${Date.now()}_${Math.random().toString(36).slice(2, 7)}_${(made++).toString(36)}`;

// a borehole EM layer: the one of this file and component keeps its id (its style goes with it); another file never takes it
export const emLayerId = (layers, file, comp) => {
  const own = layers.find((l) => l.em?.file === file && l.em?.component === comp);
  if (own) return own.id;
  const base = `custom_em_${String(file || "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40)}_${comp}`;
  return layers.some((l) => l.id === base) ? newCustomLayerId(`${base}_`) : base;
};
