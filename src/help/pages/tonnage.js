// The grade-tonnage table, the Block calculator and the choice of how unsampled metres are read, written from the notes the dialogs themselves carry (see src/help/content.js for the
// page format). Density in block models is on the Grade-tonnage page, where the tonnes are made.
// TASKS.csv #3899 (T4) — rewritten to the rule of plan_fable 3.2: short summaries and fields, the detail behind "More". The Unsampled metres page follows
// TASKS.csv #3920 (barren by default, at half the lowest grade), which had left it saying "there is no default".
import { MINE_DESIGN_ENABLED } from "../../lib/features.js"; // TASKS.csv #3897 — no pointer to a switched-off tool
export default [
  {
    id: "grade-tonnage",
    area: "3D Modelling",
    title: "Grade-tonnage",
    // TASKS.csv #3980 — the card; #4400 / #4401 (manual review) — cut-offs, a density, the table in view; the other density routes folded; opened
    // from the Estimation pane; walk-through on Macpass, the shipped sample with specific gravity
    line: "A cut-off table for one block model: volume, grade, and tonnes with a density.",
    picture: { help: "cutoff", alt: "A grade histogram cut at a cut-off; the blocks at or above it make up each row of the table." },
    shot: { src: "3d-modelling/grade-tonnage-table.webp", alt: "The Grade-tonnage result on Macpass zinc-lead-silver, with Interpolated ringed: 1 % of the volume lies between holes." }, // TASKS.csv #4540 (manual review) — after the #4614 fix
    cautions: ["Not a Mineral Resource or Reserve: report nothing from it as one.", "No density, no tonnes: none is assumed."],
    keys: ["Cut-offs", "Density (t/m³)", "Table columns"],
    strip: ["Estimation: Grade-tonnage", "Density: use the SG", "Read Interpolated first"],
    summary: "A cut-off table for one block model, on one screen that follows every change: blocks, volume and mean grade at or above each cut-off, and tonnes and metal with a density.",
    more: "Grade-tonnage is in the Estimation pane, under the block model it reads. It never changes the model's grades. Only blocks classed interpolated and the Grade-tonnage curve are beside the table.",
    notFor: [
      "With few holes behind the model, read Interpolated and Beyond the samples before the tonnes.",
      "Where holes are far apart the estimate is smoothed, so tonnes and metal above a high cut-off usually come out too low (see Grade estimation).", // TASKS.csv #5402
      "It counts every block of the model at or above each cut-off" + (MINE_DESIGN_ENABLED ? "; for a pit or a stope use Pit shell or Stope outlines." : "."),
    ],
    fields: [
      { name: "Cut-offs", gist: "comma-separated, in the model's unit", what: "The grades of the table, separated by commas; a spread in the model's unit is filled in.", choose: "Bracket the grades that matter (Geochem > Grade stats), not a round list." },
      { name: "Density (t/m³)", gist: "empty: the blocks' own, or no tonnes", what: "One density for every block. Empty, the densities kept with the blocks count, their mean in grey. Use the SG of this model's holes fills it with their specific gravity mean.", choose: "A measured value for the rock the blocks are in." },
      { name: "Table columns", gist: "read Interpolated first", what: "Blocks, Volume, Mean grade, Tonnes and metal, then Interpolated, Mostly one hole, Beyond the samples, From the log and No density.", choose: "A high tonnage with a low Interpolated share is mostly extrapolated.", more: "How to choose: read the shares before the tonnes. Interpolated is the share of the volume between holes. From version 0.2.52 it leaves out blocks with every sample on one side, at any tilt: estimate an older model again before comparing. Mostly one hole is the share in blocks with at least 95 % of the weight from one hole. Beyond the samples is the share of the metal in blocks above or below every sample that informs them. From the log is the share from a log that filled unsampled metres." },
      { name: "One-hole check", gist: "from an Estimation result", what: "At each cut-off, the hole whose samples give the most metal, and the metal left when the estimate is made again without that hole. A fall of 20 % or more is brown.", choose: "A large fall says the figure leans on one hole, not that the hole is wrong: look at its assays and what is drilled round it.", more: "Only the holes listed are left out, one at a time, with the run's own search and variogram; another hole may matter more. It takes about one more estimate per hole listed. The figures are saved with the block model and written to the CSV. A saved model has no samples: to check one, estimate again." }, // TASKS.csv #6055
      { name: "Density by", what: "A density per logged code, or a density model; Density covers the rest.", more: "Fill the densities from a log's mean per code takes each code's mean of a density log. Keep this density with the block model writes one per block: every tonnage tool then uses them, unless you type a density there, and the exports carry a DENSITY column." },
      { name: "Limits from the set", what: "A block counts only when it meets every limit on the other elements, such as an arsenic penalty." },
      { name: "Inside the solid / Count", what: "Counts only the blocks inside a closed solid, by centre or by share." },
      { name: "By bench / Bench height (m) / Datum (m) / at cut-off", what: "Splits the figures into benches, for one cut-off." },
      { name: "Export CSV", what: "Saves the table as shown, with the cut-offs, the density used and the notes." },
      { name: "Export", what: "3D Modelling > Block models: the model's card has CSV, VTK and a zip with OMF.", choose: "OMF for Leapfrog, Micromine or Datamine; see Export: what goes where." },
    ],
    warnings: [
      { says: "required for tonnes", means: "Enter a density to get tonnes: no default is assumed.", do: "Type a density, or press Use the SG of this model's holes." },
      { says: "Blocks at this cut-off with no density: left out of the row…", do: "Type a default Density, or fill the missing codes." },
      { says: "Closed at its search or reach limit: volume assumed.", do: "Treat the figures inside it as conceptual, not a measured volume." },
      { says: "SKN body: no volume. Misses its samples.", means: "GeoStrix withholds the solid's own volume, for the reason given. The blocks inside it are counted because you asked for them, and the exported table says the same.", do: "Rebuild the solid before you use these figures." }, // TASKS.csv #5720
      { says: "n density value(s) outside min–max t/m³ left out of the mean…", do: "Check those rows in Data QC, then fix or accept them." },
      { says: "Enter the bench height: the floors sit at the datum plus whole benches.", do: "Type the bench height in metres." },
    ],
    howto: { folded: true,
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "On the 3D Modelling ribbon, open Estimation; estimate Zn and add the block model (see Grade estimation).",
        "In the Estimation pane, press Grade-tonnage.",
        "Keep the cut-offs; press Use the SG of this model's holes.",
        "Read Interpolated first, then the tonnes; Export CSV.",
      ],
    },
    related: ["grade-estimation", "block-calculator", "unsampled-metres", "pit-shell", "block-models", "grade-statistics", "export-formats"],
  },
  {
    // TASKS.csv #6117 — a block model against holes drilled after it
    id: "newer-holes",
    area: "3D Modelling",
    title: "Newer holes",
    line: "A block model against holes drilled later.",
    picture: { diagram: "newerHoles", alt: "A newer hole through three benches of blocks; beside each bench, the mean of the holes and of the model." },
    cautions: ["Not a reconciliation with mined tonnes."],
    keys: ["Newer holes", "Difference"],
    strip: ["Model's card: Newer holes", "Bench", "Difference"],
    summary: "Compares the mean grade of newer holes with the model's along the same metres, for each bench. It changes neither.",
    more: "A sample is one hole through one bench, its assays weighted by length; at least half of the bench must be assayed and inside the model. Holes that meet in one block are averaged first, so close blast holes do not outweigh the rest. Blast holes are sampled another way than core, which is not corrected. The model's own top cut and its value for unsampled metres are used for the newer holes too.",
    notFor: ["One hole against one block always scatters: read the means, not single holes."],
    fields: [
      { name: "Newer holes", gist: "not used by this model", what: "The holes compared: those the estimate did not use, those checked in Holes, or a value of a collar field such as the year or the type.", choose: "A hole the model used is always left out. An imported model does not say which it used, so choose with care.", more: "A solid or trend that limited the estimate may have been drawn with the newer holes; the model does not record that." },
      { name: "Bench (m) / Datum (m)", what: "The height of a bench, and an elevation where one starts." },
      { name: "Difference", gist: "model less holes", what: "Red: the model is higher. Blue: lower. A colour needs 10 % or more, and more than chance (two standard errors).", more: "With fewer than 5 samples no difference is given. In the plot the grey bar is what may be chance." },
      { name: "Least distance (m)", what: "Under Fine-tune: leaves out newer samples closer than this to a hole the model used. Holes drilled beside older ones flatter the model." },
      { name: "In the 3D view", what: "The chosen bench's blocks, with a dot for each hole in the blocks' colours. Step through the benches with the arrows, the table or the plot." },
      { name: "CSV / Level plan", what: "The table with its settings; the plan of the chosen bench." },
    ],
    warnings: [
      { says: "The holes it used are not recorded.", do: "Choose the newer holes yourself, for example by year." },
      { says: "Too few samples", do: "Add holes, or use a higher bench." },
    ],
    howto: { folded: true,
      sample: "WA lode gold",
      steps: [
        "File > Open Sample Project > WA lode gold.",
        "Check only the older holes in the Holes list. In Estimation, set Samples from to the checked holes, estimate Au and add the block model (see Grade estimation).",
        "In Block models, open the model's card and press Newer holes.",
        "Read All first, then the benches with a colour; press a bench to see it in the 3D view.",
      ],
    },
    related: ["grade-estimation", "grade-tonnage", "block-models"],
  },
  {
    id: "block-calculator",
    area: "3D Modelling",
    title: "Block calculator",
    // TASKS.csv #3980 — the card; #4541 / #4542 / #4599 (manual review) — models, formula, name and unit in view; the grammar folded; its own
    // figure (a block missing an input is left out); walk-through on Macpass, the button under Fine-tune…
    line: "A new block model from a formula over block models.",
    picture: { diagram: "blockCalc", alt: "A Zn block model plus k times a Pb block model makes ZnEq; the two blocks missing in Pb are left out of ZnEq." },
    cautions: ["Not a resource figure; every factor is yours."],
    keys: ["Block models, with the name each has in the formula", "Formula"],
    strip: ["Estimation: Block calculator", "Formula: Zn + 0.8 * Pb", "Calculate, then the unit"],
    summary: "Makes a block model from a formula over models on the same blocks, such as a zinc equivalent. A block missing an input is left out, not zeroed.",
    more: "The result is added as an ordinary block model, a snapshot that does not change when its inputs do. A partial block stays partial; where the inputs' filled shares differ, the smallest is used. It is not a resource or reserve figure: its output is for colouring, filtering and comparing.",
    notFor: [
      "It estimates nothing: it combines models already on identical blocks.",
    ],
    fields: [
      { name: "Block models, with the name each has in the formula", gist: "one, then its set", what: "The models the formula reads; the first one sets the blocks.", more: "Each model has a name in the formula: letters, digits and _, starting with a letter." },
      { name: "Formula", gist: "names, numbers and + - * /", what: "Names, numbers, + - * / ^ ( ), for example Zn + 0.8 * Pb with your own factor.", more: "Comparisons are < <= > >= = !=; and / or / not; if(condition, if true, if false); functions min, max, abs, sqrt, log, log10, exp, round, floor, ceil. Put your factors in the new model's name, so the figure is traceable." },
      { name: "Name / Unit", gist: "unit required", what: "Under the figures, after Calculate: the name is the formula until you type another; the unit is not guessed." },
      { name: "Calculate / Add block model", what: "Calculate shows the blocks calculated, the mean and range, and the blocks left out; Add block model keeps it.", choose: "Check them against what you expect before adding." },
      { name: "Colour as …", what: "Gives the new model the first input's ramp and range, to compare by eye." },
      { name: "Export", what: "3D Modelling > Block models: the model's card has CSV, VTK and a zip with OMF.", choose: "See Export: what goes where." },
    ],
    warnings: [
      { says: "Added \"name\". It is a snapshot: it does not change when its inputs do.", do: "Run the calculator again if you re-estimate an input." },
      { says: "State the unit of the new value first", do: "Type the unit of what the formula produces." },
      { says: "Letters, digits and _, starting with a letter", do: "Rename it, for example Au or au_gt." },
      { says: "Used twice", do: "Give each model a different name." },
    ],
    howto: { folded: true,
      sample: "Macpass",
      steps: [
        "File > Open Sample Project > Macpass zinc-lead-silver, Yukon.",
        "Estimate Zn with Pb under Also estimate other elements…, then Add the set (see Grade estimation).",
        "In the Estimation pane, press Block calculator.",
        "Pick the Zn model, then Add the rest of its set from the same list.",
        "Type Zn + 0.8 * Pb, with your own factor for 0.8, and press Calculate.",
        "Name it ZnEq, type the unit %, and press Add block model.",
      ],
    },
    related: ["grade-estimation", "grade-tonnage", "block-models", "export-formats"],
  },
  {
    id: "unsampled-metres",
    area: "3D Modelling",
    title: "Unsampled metres inside a sampled hole",
    // TASKS.csv #3980 — the card; #4543 / #4544 (manual review) — the three readings and the default in view, the rest folded; its own figure
    // of one hole read three ways. A choice inside Grade shell and Grade estimation, not a tool of its own.
    line: "How Grade shell and Grade estimation read core logged but not assayed.",
    picture: { diagram: "unsampledThree", alt: "One hole with an unassayed stretch between two high samples, read as barren (a low bar), not known (the neighbours' grade carried in) and from a log (a dotted bar)." },
    cautions: ["By default they are barren, at half the lowest grade."],
    keys: ["Unsampled metres inside a sampled hole", "Value of the unsampled metres"],
    summary: "A choice in Grade shell and Grade estimation: core logged but not assayed is barren at a value, not known (left out), or read from a downhole log. It changes the grade and the tonnes: note which you used.",
    more: "Core is often left unsampled because it looked barren. Read as not known, those metres are left out and nearby grades carry into them.",
    notFor: [
      "It does not remove assays: only the metres with no sample are affected.",
    ],
    fields: [
      { name: "Unsampled metres inside a sampled hole", gist: "barren, not known, or from a log", what: "not known: left out; barren: a value I type; from a downhole log I pick.", choose: "Not known when you do not know why core was skipped; barren when it was visibly barren." },
      { name: "Value of the unsampled metres", gist: "blank: half the lowest grade", what: "The number the barren metres take, in the element's unit; 0 when no sample is above zero.", choose: "A detection limit or a background you can defend." },
      { name: "Downhole log that fills the unsampled metres / factor", what: "The metres take the log's reading times your factor: 1 when it already reads the element." },
      { name: "Also the n hole(s) drilled but never assayed for the element…", what: "Off by default: also fills the holes with no sample of the element.", choose: "Tick it only when those holes are really barren." },
      { name: "The percent line", what: "How much of the drilled core is sampled; under 60 % it turns the warning colour." },
    ],
    warnings: [
      { says: "Read as barren by default, at half the lowest Au grade…", do: "Type another value, or choose not known." },
      { says: "Type the value they take (a detection limit, a background or 0).", do: "Type the value." },
      { says: "Pick the log that reads the same metal; none is matched for you.", do: "Pick a log, or choose another reading." },
    ],
    howto: { folded: true,
      sample: "WA lode gold",
      steps: [
        "File > Open Sample Project > WA lode gold.",
        "On the 3D Modelling ribbon, open Grade shell and choose Au.",
        "Open Fine-tune… and read the line on how much core is sampled.",
        "Build once as barren, once as not known, and compare Volume.",
      ],
    },
    related: ["grade-shell", "grade-estimation", "grade-tonnage", "downhole-logs"],
  },
];
