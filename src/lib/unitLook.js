// TASKS.csv #5516 (Matt's yes, 2026-12-28) — a block-model file that holds only rock units is a model of units, as GeoStrix's own are: a cell's value is the
// number of its unit, with a colour and a name each. Every tool that needs a grade leaves such a model out by those names (geologyForward.js categoricalModels).
import { colorForLithology } from "./layers.js";

// units: the column's names, their number in the list + 1 being the value; colours: { name: "#rrggbb" } the file gives, else the colour the logs give the same name
export const unitLook = (units, colours = {}) => ({
  colorMode: "discrete",
  stops: units.map((label, i) => ({ value: i + 1, color: colours[label] || colorForLithology(label), label })),
  valueLabels: Object.fromEntries(units.map((label, i) => [i + 1, label])),
});
// a model read in a worker, where the project's colours are not known: { ..., look: { units, colours } } -> its look, given on the page
export const withLook = ({ look, ...model }) => (look ? { ...model, ...unitLook(look.units, look.colours) } : model);
