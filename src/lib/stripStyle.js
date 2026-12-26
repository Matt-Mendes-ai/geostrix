// TASKS.csv #5779 — the strip log colours its bars by the element's own classes, ticked in the 3D View or not: those it has, else the ones ticking it
// would give. (Out of ViewerModule so it has a test: #5840.)
import { seedBreaks } from "./colorRamp.js";
import { rampWhileSingle } from "./gradeRamp.js";
import { ASSAY_ELEMENT_COLORS, assayHueIndex } from "./legendGroups.js";

// -> (symbol) => that element's style, with its breaks
export function stripStyleMaker(assayStyle, shown, elements, rangeFor) {
  const made = new Map();
  return (sym) => {
    const st = assayStyle[sym];
    if (st?.breaks?.length || shown.includes(sym)) return st;
    if (!made.has(sym)) made.set(sym, rampWhileSingle({ [sym]: { ...st, breaks: seedBreaks(rangeFor(sym) || { min: 0, max: 0 }, st?.color || ASSAY_ELEMENT_COLORS[assayHueIndex(sym, elements) % ASSAY_ELEMENT_COLORS.length]) } }, [sym])[sym]);
    return made.get(sym);
  };
}
