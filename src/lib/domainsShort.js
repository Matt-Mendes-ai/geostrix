// TASKS.csv #5388 — why Geochemical domains cannot run yet: the samples first (with none, no element is covered either), then the elements.
export const MIN_SAMPLES = 6;
export const domainsShort = (elements, samples) => (samples < MIN_SAMPLES ? "samples" : elements < 2 ? "elements" : "");
