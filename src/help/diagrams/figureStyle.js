// TASKS.csv #5206 (the figure standard, docs/figure-standard.md; Matt 2026-12-15: "let's do this") — the one place a Help figure takes its colours, line weights, markers and label sizes from.
// The values are CSS variables (src/styles/app.css, --fig-*: light and dark), so a figure restyles with the theme and follows the text size; nothing here is a colour. Pure, no imports.
// Rules the standard sets, kept here so a figure cannot drift:
// - a role, not a hue: ink (primary lines and type), include (examples that are in), context (what surrounds them), active (the chosen range: a fill AND its own boundary line);
// - never colour alone: membership is a FILLED marker (in) against an OPEN one (out) and the figure's key names both; measured geometry is a solid line, inferred geometry a LABELLED dashed one;
// - line weights 1 / 1.5 / 2.5 px at display size (vector-effect: non-scaling-stroke), labels 14 px (a note 12 px; 10 / 9 pt printed), numerals tabular;
// - the project's geology colours, approved ramps and warning colours stay as they are: a figure passes them in as they are (they are not roles).
export const FIG = {
  ink: "var(--fig-ink)",
  include: "var(--fig-include)",
  context: "var(--fig-context)",
  activeFill: "var(--fig-active-fill)",
  activeLine: "var(--fig-active-line)",
  surface: "var(--fig-surface)",
};
export const FIG_TOKENS = ["--fig-ink", "--fig-include", "--fig-context", "--fig-active-fill", "--fig-active-line", "--fig-surface", "--fig-w-context", "--fig-w-boundary", "--fig-w-focus", "--fig-label-size", "--fig-note-size"];
export const FIG_COLOUR_TOKENS = FIG_TOKENS.filter((t) => !/-w-|-size$/.test(t)); // the ones with a dark value

const nonScaling = { vectorEffect: "non-scaling-stroke" };
export const WEIGHT = { context: "var(--fig-w-context)", boundary: "var(--fig-w-boundary)", focus: "var(--fig-w-focus)" };
export const DASH_INFERRED = "5 3"; // an inferred line is dashed AND labelled; a dash that marks a selection limit is labelled as one
export const DASH_AXIS = "3 3"; // a reference line (an azimuth's north line): context, not geometry

// text: a label (14 px) beside its feature, a note (12 px) for the secondary, both with tabular numerals for measurements
export const label = (over) => ({ fontSize: "var(--fig-label-size)", fill: FIG.ink, fontVariantNumeric: "tabular-nums", ...over });
export const note = (over) => ({ fontSize: "var(--fig-note-size)", fill: FIG.context, fontVariantNumeric: "tabular-nums", ...over });

// lines: measured geometry is solid; `ink` for the figure's own, `context` for what surrounds it
export const line = {
  context: { stroke: FIG.context, strokeWidth: WEIGHT.context, ...nonScaling },
  boundary: { stroke: FIG.ink, strokeWidth: WEIGHT.boundary, ...nonScaling },
  focus: { stroke: FIG.ink, strokeWidth: WEIGHT.focus, ...nonScaling },
  include: { stroke: FIG.include, strokeWidth: WEIGHT.focus, ...nonScaling }, // the examples that are in, drawn as lines (traces)
  inferred: { stroke: FIG.ink, strokeWidth: WEIGHT.boundary, strokeDasharray: DASH_INFERRED, ...nonScaling },
  axis: { stroke: FIG.context, strokeWidth: WEIGHT.context, strokeDasharray: DASH_AXIS, ...nonScaling },
};
// the chosen range (a buffer, a slab): a fill and its own boundary line, so it reads without the hue
export const band = { fill: FIG.activeFill, stroke: FIG.activeLine, strokeWidth: WEIGHT.boundary, ...nonScaling };
export const panel = { fill: FIG.surface, stroke: FIG.context, strokeWidth: WEIGHT.context, ...nonScaling };
// markers: filled = in, open = out (both with the surface behind so a line under them does not show through)
export const marker = {
  in: { fill: FIG.include, stroke: FIG.surface, strokeWidth: WEIGHT.context, ...nonScaling },
  out: { fill: FIG.surface, stroke: FIG.context, strokeWidth: WEIGHT.boundary, ...nonScaling },
};
// a label that has to cross a line keeps the surface behind its letters (a halo), so the line never runs through the text
export const halo = { paintOrder: "stroke", stroke: FIG.surface, strokeWidth: 4, strokeLinejoin: "round" };
export const rad = (deg) => (deg * Math.PI) / 180;

// The plain values behind the --fig-* variables (src/styles/app.css), for the renderers that cannot read a CSS variable: canvas 2D (longSectionFigure.js), three.js, an SVG that is exported as a file.
// One table, two readers: test/figureStandard5206.test.mjs pins that app.css holds these same values, so a Help figure (variables) and a canvas figure (this) cannot drift. Dark applies under data-theme="dark".
export const FIG_VALUES = {
  light: { ink: "#163747", include: "#006965", context: "#637784", activeFill: "#ffe5ad", activeLine: "#94600e", surface: "#ffffff" },
  dark: { ink: "#dbe8ef", include: "#4fc3b9", context: "#9db0bc", activeFill: "#4a3912", activeLine: "#f0b24a", surface: "#14212b" },
};
export const figureColours = (theme = "light") => FIG_VALUES[theme === "dark" ? "dark" : "light"];
export const FIG_PX = { context: 1, boundary: 1.5, focus: 2.5, label: 14, note: 12, printLabelPt: 10, printNotePt: 9 }; // line weights and text sizes at display size, for a canvas

// TASKS.csv #5207 — the same three weights as plain numbers, for an SVG ATTRIBUTE (strokeWidth={SW.boundary}: a presentation attribute cannot read a CSS variable); WEIGHT is for a style object.
// Both go with vectorEffect="non-scaling-stroke", so a weight is the weight at display size.
export const SW = { context: 1, boundary: 1.5, focus: 2.5 };
// a typed weight, put on the nearest of the three
export const weightOf = (n) => (n <= 1.2 ? "context" : n <= 2 ? "boundary" : "focus");
// the label / note text sizes for a helper that takes the old token step ("xs" | "sm" | ...)
export const sizeVar = (step) => (step === "sm" ? "var(--fig-label-size)" : step === "xs" ? "var(--fig-note-size)" : `var(--font-size-${step})`);
// the old role names the diagram helpers pass (ink(1.4, "accent"), fill("text-muted")) -> the figure roles; a status colour (danger, info ...) stays the page's own
const ROLE = { text: "var(--fig-ink)", "text-muted": "var(--fig-context)", border: "var(--fig-context)", accent: "var(--fig-include)", "accent-dark": "var(--fig-active-line)", bg: "var(--fig-surface)", "bg-subtle": "var(--fig-surface)" };
export const roleColour = (c) => ROLE[c] ?? `var(--color-${c})`;
