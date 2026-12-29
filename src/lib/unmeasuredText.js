// TASKS.csv #5863 — what a figure of a 3D DC / IP model says of the ground no reading reaches: it is in the figure (the model shows it in colour), or was left out
import { t as tr } from "./i18n.js";
import { greyClash } from "./layers.js";
import { isStriped } from "./stripes.js"; // TASKS.csv #5877

export const greyWord = (m) => (isStriped({ ...m, unmeasured: "grey" }) ? tr("Hatched") : tr("Grey")); // what "grey" looks like on this model: #5877
export const groundIncluded = () => tr("Includes extrapolated ground.");
export const groundLeftOut = (n) => tr("{n} extrapolated block(s) left out.", { n: n.toLocaleString() });
export const groundCounted = (m) => (!m?.unmeasured ? "" : m.unmeasured === "colour" ? groundIncluded() : tr("Inside the sensitivity limit only."));
// colours that hold a grey hide the unmeasured ground; the next ones without show it in grey again, unless another choice was made in between (greyOff)
export function greyAfter(model, patch) {
  if (!model?.unmeasured) return patch;
  const clash = greyClash({ ...model, ...patch });
  if (clash && model.unmeasured === "grey") return { ...patch, unmeasured: "hide", greyOff: true };
  return !clash && model.greyOff ? { ...patch, unmeasured: "grey", greyOff: undefined } : patch;
}
