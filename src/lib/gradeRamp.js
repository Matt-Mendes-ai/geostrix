// TASKS.csv #5706 — with ONE element shown, its classes draw in a ramp that separates them by hue as well as lightness (one hue's lightness
// steps sank into the grade shell of the same hue). With several shown, each element keeps its own hue (#3879). Only classes GeoStrix seeds
// from now on carry `ramp` (seedBreaks), so saved colours stay; a class the user edits loses `seeded` and keeps the user's colour.
// two "#rrggbb" colours, t of the way from the first to the second
const mixHex = (a, b, t) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");

export const GRADE_RAMP = ["#bccbea", "#50b89a", "#a87a08", "#a12f37", "#421262"]; // darkens steadily (L 81, 68, 54, 38, 18): read by lightness alone too
export const NEUTRAL_SHELL = 0xc7cbd0;

// the ramp colour of class i of n
export function rampColour(i, n) {
  const at = n > 1 ? (i / (n - 1)) * (GRADE_RAMP.length - 1) : GRADE_RAMP.length - 1;
  const lo = Math.floor(at);
  return lo === at ? GRADE_RAMP[lo] : mixHex(GRADE_RAMP[lo], GRADE_RAMP[lo + 1], at - lo);
}

const takes = (b) => b.seeded && b.ramp;
// the styles as the view shows them: the same object unless exactly one element is shown and it has classes that take the ramp.
// hueColor keeps the stored colour, for ownStyle
let shownNow = -1; // how many elements the view shows (-1: no view yet)
export const noteShown = (n) => { shownNow = n; };
export function rampWhileSingle(styles, shown) {
  const sym = shown?.length === 1 ? shown[0] : null, breaks = styles[sym]?.breaks;
  if (!breaks?.some(takes) || breaks.length < 2) return styles;
  return { ...styles, [sym]: { ...styles[sym], breaks: breaks.map((b, i) => (takes(b) ? { ...b, color: rampColour(i, breaks.length), hueColor: b.color } : b)) } };
}
// the classes of an element the view does not draw now, as it would draw them: in the ramp unless it shows several elements
export const classesAsShown = (breaks) => (shownNow === 0 || shownNow === 1 ? rampWhileSingle({ e: { breaks } }, ["e"]).e.breaks : breaks);
// an edited shown style back to what is stored: an untouched class gets its own hue back; an edited one keeps what the user chose
export function ownStyle(style) {
  if (!style?.breaks?.some((b) => b.hueColor)) return style;
  return { ...style, breaks: style.breaks.map(({ hueColor, ...b }) => (hueColor && takes(b) ? { ...b, color: hueColor } : b)) };
}
// a new grade shell's colour: a pale neutral while at most one element is shown (the grades read through it), unless a surface has it already
export const newShellColour = (used, next) => (shownNow <= 1 && !used.includes(NEUTRAL_SHELL) ? NEUTRAL_SHELL : next(used));
