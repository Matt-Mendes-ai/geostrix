// TASKS.csv #4332 / #4333 / #4429 — the six screens ARE the six steps (the workflow diagram's six cards): the same words in the screen titles, the
// diagrams and the page's summary; each text ends with the menu path to press, as on screen. 'Build a model' and the tab colours are no longer screens:
// the model guide is FIRST_STEPS_NEXT (a line under the list), the tabs are on Using GeoStrix Help. `tutorial` names the website tutorial with the
// screenshots (the manual links it).
// TASKS.csv #3887 (Text and Help batch, T5; plan_fable 4) — the First steps guide: the Basic path in six screens, each one diagram
// (src/help/diagrams), at most 40 words and one button that opens the real thing. Unlike the other Help pages it is translated: the
// screens are English here (the search reads them, as for every page) and FirstSteps.jsx shows each string through tr(), so every
// string below is a key in src/locales/*.json (test/firstSteps3887 holds that, the word limit and the buttons).
// `act` names what the button does (FirstSteps.jsx runs it): an app menu action (the same as the menu item), or "guided" for the
// StrixViewer Model button's first guided tool.
// Fireweed Metals Corp. lets GeoStrix bundle its Macpass drilling on condition that its credit shows with it: the screen that offers the
// sample shows sampleCredits.js's line, untranslated, as the sample card does.
export const FIRST_STEPS_ID = "first-steps";

export const FIRST_STEPS = [
  { title: "Add data", diagram: "filesWhere", alt: "Which file goes where: collars, survey and logs to the holes, assays to Geochem, densities to a density layer.",
    text: "Drop your files on the 3D view, or press Add data. Assays open Geochem's import. No files yet? File > Open Sample Project > Macpass.",
    button: { label: "Try it with the example", act: "sample:yk_macpass" }, credit: "macpass", tutorial: "open-a-sample" },
  { title: "Check it", diagram: "dataCheck", alt: "Data QC lists errors, warnings and notes, worst first.",
    text: "Switch to All tools, then press Data QC. It lists problems in your files, worst first. It fixes nothing.", tutorial: "import-your-files" },
  { title: "Look in 3D", diagram: "mouseKeys", alt: "Left-drag turns the view, right-drag pans and the wheel zooms; T and B look from the top and the bottom, N, S, E and W from that side.",
    text: "Left-drag turns the view, right-drag pans, the wheel zooms. Switch a layer on in the sidebar to colour the holes.", tutorial: "view-and-logs" },
  { title: "Sections and logs", diagram: "sectionFenceLog", alt: "In plan: a section is one line through the holes, a fence is several lines, a strip log is one hole.",
    text: "A section cuts one line through the holes; a strip log shows one hole. StrixViewer > Sections > Draw section, then click two points.",
    button: { label: "Draw my first section", act: "section-guide" }, tutorial: "sections-and-layout" },
  { title: "Lay out a page", diagram: "layoutSheet", alt: "A Layout page: a view, the legend, north arrow and scale bar beside it, the title block along the foot.",
    text: "Layout tab > Sheets puts a view, legend, north arrow and scale bar on a page with a title block.",
    button: { label: "Open Layout", act: "module-layout" }, tutorial: "sections-and-layout" },
  { title: "Export", diagram: "exportShort", alt: "Four exports: OMF for Leapfrog and Micromine, GeoPackage for QGIS, KMZ for Google Earth, PDF for a printed page.",
    text: "File > Export PDF prints your Layout pages. For another program: StrixViewer > Export, or File > Export Project as OMF. Save Project keeps everything." },
];

// the model guide: a line under the six steps, not a seventh step
export const FIRST_STEPS_NEXT = {
  text: "What next: the Model button opens a guide, seven steps from your data to a checked model. A model is not a resource estimate.",
  button: { label: "Build a model", act: "guided" }, tutorial: "build-a-model",
};
