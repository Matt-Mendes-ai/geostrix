// TASKS.csv #4406 — one screenshot for a whole area page (the website's area index and the PDF's area chapter), shown right under the area's heading.
// Keyed by the area's English name: { Geophysics: { src: "geophysics/ribbon.webp", alt: "A sentence the manual translates (scripts/manual/locales)" } }.
// src is a WebP under website/help/img/, as for a Help page's `shot`; test/manual4321.test.mjs checks the file, its size and the alt's translations.
// It lives here, not in src/help, so the app never carries it.
export const AREA_SHOTS = {
  // TASKS.csv #4406 — the Geophysics ribbon, numbered left to right, captured from a test Electron (side 4, 2026-12-28; OMF and Cell budget moved to 3D Modelling, #5944)
  Geophysics: { src: "geophysics/ribbon.webp", alt: "The Geophysics ribbon. Surveys: 1, Magnetics; 2, Gravity; 3, Radiometrics; 4, IP / Resistivity; 5, EM; 6, MT / AMT; 7, Point survey; 8, Inversion. Models: 9, Block models. Drillholes: 10, Downhole logs." },
};
