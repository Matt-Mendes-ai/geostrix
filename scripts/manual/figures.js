// TASKS.csv #5208 (the figure standard: "Manual — a numbered, reproducible example with a full caption, units, method and source") — the manual's numbered figures, in order:
// the number is the place in this list, so a figure keeps its number on the web pages and in the PDF, and a new figure goes at the END. A figure is drawn from data (src/lib), never by hand;
// its caption and table are made from the same data (site.jsx ManualFigure), so the numbers in the words are the engine's. Manual only: the in-app Help keeps its compact diagram.
export const MANUAL_FIGURES = [
  { id: "section-selection", page: "section-window", diagram: "sectionSelectionPlan", example: "EXAMPLE", simplified: false },
  { id: "section-selection-simple", page: "section-window", diagram: "sectionSelectionSimple", example: "SIMPLIFIED", simplified: true },
  { id: "section-route", page: "section-window", example: "EXAMPLE", route: true, shot: "section-route.webp" }, // TASKS.csv #5227
];
export const figureNumber = (id) => MANUAL_FIGURES.findIndex((f) => f.id === id) + 1;
export const figuresOf = (pageId) => MANUAL_FIGURES.filter((f) => f.page === pageId);
