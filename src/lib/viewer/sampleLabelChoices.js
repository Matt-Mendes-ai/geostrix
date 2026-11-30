// TASKS.csv #4244 — what a surface sample can be labelled with: no label, its id, an element, or a text field of the samples (Lith1, Lith2, alteration ...)
import { t as tr } from "../i18n.js";
import { textAttrFieldGroups } from "../textAttrFields.js";

export const sampleLabelChoices = (surfaceElements, surfaceSamples) => [
  ["none", tr("No label")], ["id", tr("Sample ID")],
  ...(surfaceElements || []).map((e) => [`el:${e.symbol}`, e.symbol]),
  ...textAttrFieldGroups(surfaceSamples).main.map((f) => [`f:${f}`, f]),
];
