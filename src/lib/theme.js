// TASKS.csv #238 — software-design-specialist audit finding: "no design system (116 hardcoded hex
// colors, ~1000 inline style objects, zero CSS custom properties)." This file is the single source
// of truth for the color palette GeoStrix actually uses (extracted from real usage counts across
// src/ — grep'd quoted hex literals, not invented/guessed values).
//
// ─────────────────────────────────────────────────────────────────────────────────────────────
// THE TWO FORMS, AND WHICH ONE TO USE WHERE  (the CSS-vs-JS boundary — read this before adding a
// color anywhere)
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Every value below exists in TWO forms that must stay in sync:
//   1. a CSS custom property `--color-<kebab-name>` declared on `:root` in styles/app.css
//   2. the JS constant `colors.<camelName>` in this file
//
// USE FORM 1 — `"var(--color-border)"` — for anything the BROWSER will style: app.css class rules,
// and inline `style={{}}` objects (a `var()` reference works fine as an inline style value, and is
// resolved by the CSS engine at computed-value time). This is the default and covers the large
// majority of the app. It is also the form that makes theming cheap: swapping the values on :root
// restyles the whole app with ZERO React re-renders, which matters for this project's standing
// performance priority — JS constants baked into inline styles would need every component to
// re-render to change a theme.
//
// USE FORM 2 — `colors.border` — only where the color is consumed as a JS *value* rather than by
// the CSS engine, because a `var()` reference is meaningless in those places:
//   • three.js material/scene colors (`new THREE.Color(...)`, `material.color.set(...)`,
//     `renderer.setClearColor(...)`) — WebGL, not CSS.
//   • canvas 2D drawing (`ctx.fillStyle`, `ctx.strokeStyle`).
//   • SVG *presentation attributes* in JSX (`fill="#..."`, `stroke="#..."`). Attributes don't
//     resolve `var()`; only the `style` property does. Use `fill={colors.textMuted}` there.
//   • any color that gets SERIALIZED OUT OF THE DOCUMENT — see the next paragraph.
//
// ─────────────────────────────────────────────────────────────────────────────────────────────
// THE EXPORT BOUNDARY (a real trap this migration hit — don't undo it)
// ─────────────────────────────────────────────────────────────────────────────────────────────
// A CSS custom property does not survive leaving the document. Several components serialize a live
// <svg> subtree to a STANDALONE file (XMLSerializer -> .svg, or -> PNG via a blob URL): StripLog,
// SectionWindow, StereonetModal, FenceDiagramModal, DownholeStructurePlot, GeochemModule (the <svg> it
// exports is GeochemPlot's — #385), and lib/striplogSvg.js (which builds SVG as a string). In an exported file there is no :root to
// resolve `var(--color-*)` against, so those colors would render unstyled. Those files therefore
// keep literal hex on purpose and were deliberately excluded from the var() migration. If you ever
// need a token there, inline the resolved value (form 2) — never a `var()` reference.
// TASKS.csv #3900 T2 — inside the exported <svg>. Their window furniture (ordinary HTML around the figure) takes the font-size tokens since
// #3900, so it follows the text size setting; nothing of it is serialized.
// Electron's printToPDF / window.print() paths (LayoutModule, the cross-section pop-out) are NOT
// affected: those print the live document, where :root is present.
// TASKS.csv #1090 — the exclusion is about var() ONLY. It is not a reason to keep screen-sized text in an exported
// figure: an image placed on a Layout page is scaled to fit, so 8-11 px labels on a wide figure printed at 1-5 pt. A
// figure drawn to be exported sizes its text on the print scale (printPt below) times exportScale(its width).
//
// ─────────────────────────────────────────────────────────────────────────────────────────────
// ADOPTION STATUS (TASKS.csv #310) — read this before assuming "it's all var() now"
// ─────────────────────────────────────────────────────────────────────────────────────────────
// #238 landed the tokens; #310 finished the part of the migration that CAN be finished. Measured
// by script (count of raw quoted hex literals in src/ that are exactly equal to a token's value,
// excluding the seven export-boundary files above and this file's own definitions):
//     before #310: 310 raw uses across 46 files    after #310: 134 across 28 files
// The 176 that were converted were all CSS-in-JS style objects. The 134 that REMAIN are not an
// unfinished sweep — they are the cases where var() cannot work and must stay literal hex:
//   • SVG presentation attributes written as JSX attributes — `fill="#..."`, `stroke="#..."`
//     (GeochemPlot, VariogramModal, GradeStatistics, CorrelationMatrix, LayoutModule's page canvas).
//   • lucide's `color="#..."` prop, which the library forwards to the svg's `stroke` ATTRIBUTE.
//     If you want a token on an icon, use `style={{ color: "var(--color-…)" }}` instead — lucide
//     defaults stroke to currentColor, so that resolves correctly.
//   • three.js / canvas 2D values (CompassRose.js, AxisGizmo.js, ViewerModule's materials).
//   • DEFAULT colors persisted into the .geostrix.json project file (store.jsx's boundary/litho-
//     group/OMF/terrain defaults). These are DATA, not styling — a var() written into a save file
//     would be meaningless to any other reader of that file, and would break on export.
// So: the "redeclare :root and the app restyles" promise now holds for the DOM. It does not, and
// cannot, hold for the WebGL scene, canvas overlays and standalone SVG exports — those would need
// theme.js's JS constants re-read and the scene rebuilt, which is a separate piece of work.
//
// A KNOWN SEMANTIC ODDITY IN THE NAMES, deliberately NOT renamed here (a rename is a decision for
// Matt, not a refactor): --color-success-bg #1e3629 / --color-success-text #8fd9ab and
// --color-danger-bg #2a1f1f / --color-danger-text #e0a0a0 are DARK-background/light-text pairs in
// an otherwise white app. They are used on purpose (the solid dark-green Export PDF button on the
// Layout tab, the add-on's Download and each geoML section's Model button are the app's only filled buttons, one per pane, and that is a useful hierarchy signal; TASKS.csv #704), but the names
// read as if lifted from a dark theme, and a LIGHT advisory pair (--color-warn-bg cream /
// --color-warn-text brown) does the same job elsewhere — so the app currently has two competing
// advisory styles. If they stay, names like --color-primary-btn-bg / --color-notice-inverse-bg
// would stop the next reader assuming success-bg is a pale green.
//
// ─────────────────────────────────────────────────────────────────────────────────────────────
// NOT A REBRAND
// ─────────────────────────────────────────────────────────────────────────────────────────────
// Every value below is copied verbatim from its current, already-shipped usage. No color was
// changed, merged, or "cleaned up" — near-duplicate greys that differ by a shade got their own
// distinct names rather than being unified, because unifying them would be a visual change and this
// pass is a refactor, not a redesign. Values are grouped by the semantic role they already play
// (checked against real call sites, not guessed from the hex code alone).
//
// KNOWN NEAR-DUPLICATE CLUSTERS, left alone deliberately (documented here as the inventory output
// so a future pass can decide about them explicitly rather than by accident):
//   • muted greys: textSecondary #55606e / textFaint #6b7684 / textCaption #7b8794 /
//     textDisabled #9aa5b3 / textMuted #94a1b0 — five tones within ~20 units of each other.
//   • light rules/surfaces: border #d9dce1 / divider #dde1e6 / borderSubtle #e6e8eb /
//     hoverBg #eef1f5, plus a long tail of one-to-three-use light greys (#eceef1, #e0e3e8,
//     #eef1f4, #eef0f3, #f0f2f4, #e7e9ec, #e3e6ea, #f0f1f3) NOT tokenized here at all.
//   • bg #ffffff / bgSubtlest #fafbfc / bgInset #fbfbfc — the last two differ by one unit on one
//     channel and are almost certainly the same intent, but merging them is a (tiny) visual change
//     and so is out of scope for a refactor pass.
import { textBump } from "./textSize.js"; // TASKS.csv #3900 — uiFontPx
// TASKS.csv #3966 — a view's stored background: one equal to the old grey default was never picked (old projects turn white); a picked one stays
export const viewBgOf = (c) => (typeof c === "string" && c && c.toLowerCase() !== colors.viewBgOld ? c : colors.viewBg);
export const colors = {
  tileBg: "#eef4f1", // TASKS.csv #5853 — a side panel's square buttons (--color-tile-bg), their symbols, the chosen picture
  tileIcon: "#2f6b55",
  chosenBg: "#fdf5e6",
  // Core surfaces
  bg: "#ffffff",
  bgSubtle: "#f4f5f7", // input fields, hover backgrounds, subtle panels
  bgSubtlest: "#fafbfc", // sub-toolbar background
  bgInset: "#fbfbfc", // chart/plot backdrop, inset note boxes
  viewBg: "#ffffff", // TASKS.csv #3966 — every view's default background (3D view, Maps plan, captures); --color-view-bg
  viewBgOld: "#f4f5f7", // #3966 — the 3D view's old default: a stored bgColor equal to it reads as 'not picked'
  paper: "#ffffff", // #3966 — the Layout paper, on screen and in every export; --color-paper

  // Borders
  border: "#d9dce1", // the standard border color — by far the most common single value in the app
  borderLight: "#c7ccd3", // secondary/lighter border (e.g. a disabled or de-emphasized control)
  divider: "#dde1e6", // tab bar / section divider, close to `border` but used distinctly
  borderSubtle: "#e6e8eb", // the lightest rule — table row separators

  // Text
  text: "#1a2028", // primary text
  textStrong: "#2a3340", // a slightly softer near-black used for table body text
  textSecondary: "#55606e", // labels, secondary body text — the single most-used color in the app
  // TASKS.csv #384 — muted/faint/caption are one AA-passing grey now (4.98:1 on white, 4.57:1 on bgSubtle).
  textMuted: "#65717e", // placeholders, section-label uppercase captions
  textFaint: "#65717e", // tab labels, some captions
  textCaption: "#65717e", // small explanatory captions under controls
  textDisabled: "#9aa5b3", // the "hidden"/off state of a visibility toggle

  // Accent (gold — this app's primary brand/highlight color, used for active states and emphasis)
  accent: "#e2a63c",
  accentDark: "#8a6a1f", // modal titles, stronger emphasis on light backgrounds

  // Selection / info (blue)
  selectedBg: "#eaf1fa",
  selectedBorder: "#a9c6e0",
  info: "#4a9be0",
  link: "#2a65cc", // TASKS.csv #5443 — blue text; info is too pale to read
  guide: "#e0407b", // TASKS.csv #999 — Layout smart guides
  primary: "#2f6fe0", // the solid/active blue (an engaged tool button, a bbox highlight)
  tierBasic: "#276b43", // TASKS.csv #3890 — the Basic module tabs' stripe and caption (app.css --color-tier-basic)
  tierBasicBg: "#e8f3ec",
  tierAdvanced: "#2a62c9", // the Advanced module tabs'
  tierAdvancedBg: "#e9f0fc",

  // Success / positive / primary-action (green) — this app's "primary button" color pair
  successBg: "#1e3629",
  successText: "#8fd9ab", // on the dark success background only
  successFg: "#2d7b4d", // TASKS.csv #384, #5672 — success text on light backgrounds (5.18:1 on white, 4.56:1 on the selected blue)
  successBorder: "#3d6b52",
  successBorderSoft: "#4a6b4a", // the softer green outline on the updater's own buttons

  // Danger / destructive / error (red)
  dangerBg: "#2a1f1f",
  dangerText: "#e0a0a0", // on the dark danger background only
  dangerBgSoft: "#fdeceb", // TASKS.csv #579 — light flagged-row background (dangerBg is dark)
  dangerFg: "#b23a2e", // TASKS.csv #384 — danger text on light backgrounds (5.94:1 on white)
  // TASKS.csv #1121 — a planned hole, the same colour in the 3D view, the section, the level plan and the rig KML (it was
  // cyan, brown, purple and orange): an orange that reads on the dark 3D background, on white paper and on imagery
  planned: "#e27f1a",
  dangerBorder: "#4a2f2f",
  dangerBorderStrong: "#5a2a2a", // an unmapped/invalid field's own border
  dangerIcon: "#8a5555",
  dangerIconStrong: "#a95555", // a brighter destructive icon (row delete)
  dangerSolid: "#c0392b", // a stronger, solid red used for e.g. fault/structure symbology and hard errors
  dangerAlt: "#d9534f", // an alternate error red used in residual/QA readouts

  // Warning / advisory (amber on cream — the "heads up, not an error" note box)
  warnBg: "#fdf4e6",
  warnBorder: "#edd9b7",
  warnText: "#7a4a1f",
  warnTextStrong: "#6b4e20",

  // Misc surfaces
  hoverBg: "#eef1f5",
  tooltipBg: "#dde1e6",

  // TASKS.csv #3947 — the terrain's default colour in the 3D View, the Maps hillshade's grey for flat ground (lib/terrainColour.js), and the
  // ground line of a section (4.5:1 on white)
  terrain: "#b4b4b4",
  terrainLine: "#767676",
};

// TASKS.csv #305 — TYPE SCALE, the JS mirror of the `--font-size-*` custom properties declared on
// :root in styles/app.css. Same two-forms rule as `colors` above and for exactly the same reason:
// use `"var(--font-size-base)"` everywhere the BROWSER will do the styling (app.css rules and inline
// style objects — that is essentially the whole app), and reach for these plain numbers only where a
// var() is meaningless: canvas 2D `ctx.font`, three.js sprite/label rendering, an SVG `font-size`
// PRESENTATION ATTRIBUTE, or anything serialized out of the document into a standalone .svg/.png.
// Numbers, not "10px" strings, because that is the form those consumers want (ctx.font arithmetic,
// SVG attribute values); append "px" at the call site if you need a CSS string.
// KEEP IN SYNC WITH app.css — change a value in one, change it in the other.
// TASKS.csv #585 — the PRINT scale, for text drawn on a Layout page (and images made to be placed on one). The
// five-step fontSizes above are SCREEN sizes; the page used ad-hoc 6 / 6.4 / 7.5 / 8.25 / 13.5 pt literals, the
// smallest under the legibility floor of a plotted A4 / A3. Points, as the page renders them: 1 pt = 96/72 px.
export const printPt = { caption: 7, small: 8, body: 10, label: 12, heading: 16 };
export const printPx = (pt) => Math.round(((pt * 96) / 72) * 100) / 100;
// TASKS.csv #1090 — the widest a Layout page places an image (page px; #585 measured it for the DC/IP section). A
// figure `width` px wide is scaled by PLACED_W / width there, so its text must be drawn at printPx(pt) * width /
// PLACED_W to print at pt. exportScale(width, basePx, pt) is the factor that takes a figure's screen text size basePx
// to that (never below 1: a narrow figure keeps its screen sizes).
export const PLACED_W = 700;
export const exportScale = (width, basePx = 11, pt = printPt.small) => Math.max(1, (printPx(pt) * (width / PLACED_W)) / basePx);

// TASKS.csv #3892 — mirrors app.css :root --font-weight-title: the side-panel section headings are bold
// TASKS.csv #3956 — the empty cards' soft shadows, value-for-value with app.css --shadow-*
export const shadows = {
  card: "0 6px 18px rgba(20, 40, 30, 0.08), 0 1px 3px rgba(20, 40, 30, 0.06)",
  lift: "0 4px 12px rgba(39, 107, 67, 0.14)",
  chip: "0 1px 2px rgba(39, 107, 67, 0.12)",
  pop: "0 8px 24px rgba(20, 40, 30, 0.16)",
};

export const fontWeights = { title: 700 };
// TASKS.csv #4069 — the button roles ("GeoStrix gold"), the JS mirror of app.css's --btn-* tokens, value for value (test/buttonRoles4069.test.mjs keeps them equal). A button
// is styled by the .gs-btn classes, not by these: they are for the places a var() means nothing (a canvas, an exported file) and for the contrast test.
export const buttons = {
  primaryBg: "#e2a63c", primaryBgHover: "#d99b2d", primaryBgActive: "#c98f2a", primaryText: "#3a2a06", primaryBorder: "#c98f2a",
  secondaryBg: "#ffffff", secondaryBgHover: "#f4f5f7", secondaryBgActive: "#e6e8eb", secondaryText: "#1a2028", secondaryBorder: "#c7ccd3",
  quietText: "#8a6a1f", quietBgHover: "#fdf8ec", quietBgActive: "#fbf3e1",
  dangerBg: "#ffffff", dangerBgHover: "#fdeceb", dangerText: "#b23a2e", dangerBorder: "#e3b4ae",
  disabledBg: "#f4f5f7", disabledText: "#9aa5b3", disabledBorder: "#e6e8eb",
  iconText: "#55606e", radius: "6px", weight: "500",
};


// TASKS.csv #3900 — FROZEN: these are now the sizes of text INSIDE figures (charts, SVG plots, exports), which do not follow the window's text
// size setting. They equal app.css's five tokens at --text-bump 0 (Normal). Text a canvas or three.js draws as window furniture on screen takes
// uiFontPx(step) instead: the same step plus the setting's bump (a capture for the Layout sheet or a file keeps fontSizes).
export const fontSizes = {
  xs: 10, // captions, counts, units, badges
  sm: 11, // secondary labels, uppercase section captions
  base: 12, // body text and every control
  lg: 14, // panel and modal titles
  xl: 17, // the one-per-screen heading
};
export const uiFontPx = (step) => fontSizes[step] + textBump();
