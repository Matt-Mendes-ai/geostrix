// TASKS.csv #4264 — the label of a logged interval that lies above the model's first modelled top (modelCheck.js re-exports it): its own file so that the 3D View reads it without
// loading the model check (about 3.6 kB of the first screen's JavaScript)
export const ABOVE_TOPS = "above tops"; // short: it has to fit a strip-log column
// TASKS.csv #5498 — what the cells of the last model in no unit are. Under a cover (belowBase: its unit, known by its base) they are the rock BELOW it,
// not above a top; with some lower contacts in the block (someBases) they can be either, so neither is said. Project text: English.
export const notModelledText = (lb) => (lb.belowBase ? `below the base of ${lb.belowBase} (not modelled)` : lb.someBases ? "not modelled" : `above the top of ${lb.units[0]?.name || "the model"} (not modelled)`);
export const notModelledShort = (lb) => (lb.belowBase ? "below base" : lb.someBases ? "not modelled" : ABOVE_TOPS);
