// TASKS.csv #1966 — the Getting started page of the offline help (see src/help/content.js for the page format)
// TASKS.csv #3899 (T4) — rewritten to the rule of plan_fable 3.2: a short summary, the Basic / Advanced diagram, detail behind "More".
export default [
  { // TASKS.csv #3887 — the First steps guide: its screens are src/help/guide.js, shown (translated) by src/help/FirstSteps.jsx
    id: "first-steps",
    area: "Getting started",
    title: "First steps",
    summary: "Six steps: add data, check it, look in 3D, sections and logs, lay out a page, export.", // TASKS.csv #4332 — the same six words as the screens and the workflow diagram
    guide: true,
    notFor: [], fields: [], warnings: [],
    related: ["first-project", "help-start"],
  },
  {
    id: "help-start",
    area: "Getting started",
    title: "Using GeoStrix Help",
    // TASKS.csv #4430 / #4431 / #4574 — one caution (it was said three times), the Search line folded into the Help menu entry (the manual has no search
    // box, and F1 opens the open tool's page before the list), the Language setting moved here from Save, the related pages First steps and First project
    line: "Press ? in a tool's header, or open Help > GeoStrix Help.",
    picture: { diagram: "basicAdvanced", alt: "The tabs in two groups: Basic holds StrixViewer, Maps and Layout; Advanced holds the specialist tabs." },
    cautions: ["Help never picks numbers for you: each page says how to choose."],
    keys: ["? in a tool's header", "Help > GeoStrix Help"],
    strip: ["Open a sample", "All tools", "Click the ?"],
    summary: "Press ? in a tool's header for its page; Help > GeoStrix Help has the list of pages and the search box.",
    more: "Where a page talks about a value, it says how to pick one from your data. On the website, each tab is one page: use the list at the side, or your browser's Find (Ctrl+F). The pages are in English for now; tool names and button labels follow the interface's language.",
    notFor: [],
    fields: [
      { name: "? in a tool's header", gist: "opens that tool's page", what: "Opens that tool's page beside it." },
      { name: "Help > GeoStrix Help", gist: "the list of pages, and search", what: "Opens the list of pages, grouped by tab, and the search box. F1 does the same when no tool is open; with a tool open it shows that tool's page.", more: "Search finds the pages that hold every word you type, best first." },
      { name: "Feedback (menu bar)", gist: "a problem, an idea or a comment", what: "Report a problem, or send an idea or a comment, by email. Nothing is sent without you." }, // #6062
      { name: "Tasks (left of Basic tools / All tools)", gist: "a goal, then its tool", what: "Ten goals, each with what your project has and one button that opens the tool.", more: "A goal you start stays shown at the bottom left while you change tabs (Back returns to it, the cross closes it). It never switches Basic tools or All tools. If the project lacks something, the button reads Add and opens the import." },
      { name: "Basic tools / All tools (top right of the ribbon)", gist: "All tools shows every tool", what: "Basic tools shows the everyday tools; All tools shows every one.", more: "How to choose: If a page names a tool you cannot see, switch to All tools." },
      { name: "Language", gist: "the interface's language", what: "Changes the interface's language; remembered on this computer.", more: "English, Español, Português (Brasil), Français and العربية (right to left), in the list at the right end of the status bar." },
    ],
    warnings: [],
    howto: {
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "Switch to All tools (top right of the ribbon).",
        "Press StrixViewer > View > 3D slice, then click the ? in the pane's header: its page opens beside it.",
        "Help > GeoStrix Help opens the list of pages and the search box.",
      ],
    },
    related: ["first-steps", "first-project"],
  },
];
