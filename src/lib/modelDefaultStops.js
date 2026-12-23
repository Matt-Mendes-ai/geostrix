// TASKS.csv #2400 (review #2325, WA uranium) — the legend editor's 'Reset to default' after Classify left Style on 'Classified (stepped)' and
// replaced the estimate's own 17-stop log legend with a linear 2-98 % stretch. The default a model goes back to: continuous colours, and, for a
// model on a log scale (#481 / #1780), the log-spaced ramp it was made with: its property's (resistivity red-to-blue, #1788; the sequential
// ramp for other properties) or the grade ramp of estimates (#702). A linear model goes back to the default gradient (no stops). Pure.
import { logStops, gradeStops, SEQUENTIAL_ANCHORS, conductiveHotStops, spectrumStops } from "./inversion.js";
import { propertyRamp } from "./voxelProperty.js";

export function defaultModelLegend(model) {
  const out = { colorMode: "continuous", stops: [] };
  // TASKS.csv #5396 — a model GeoStrix inverted goes back to the spectrum it was made with (density contrast keeps its own)
  if (model?.source === "simpeg" && model.max > model.min) {
    if (/resist/i.test(model.property || "") && model.min > 0) return { ...out, stops: conductiveHotStops(model.min, model.max) };
    if (/chargeab|phase|suscept|magneti/i.test(model.property || "")) return { ...out, stops: spectrumStops(Math.max(0, /suscept|magneti/i.test(model.property) ? model.min : 0), model.max) };
  }
  if (!model?.logScale || !(model.min > 0) || !(model.max > model.min)) return out;
  if (model.property) return { ...out, stops: logStops(model.min, model.max, propertyRamp(model.property)?.anchors || SEQUENTIAL_ANCHORS) };
  return { ...out, stops: gradeStops(model.min, model.max) };
}
