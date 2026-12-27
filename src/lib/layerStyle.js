import { t as tr } from "./i18n.js"; // TASKS.csv #786 — messages in the interface language
// TASKS.csv #635 — per-layer 3D style (Matt: "the option to edit the styles of each layer, colour, size, type
// (circle, plane, cylinder), etc"). A style is a small override saved in the project's view state
// (viewerUiState.layerStyles[key]); anything not set falls back to the layer's built-in look, so an untouched
// project draws exactly as before. Keys: an interval / point / structure layer's key ("litho", "mnlgy",
// "structure"…), or "custom:<id>" for a custom layer.
//   size     multiplier of the default size (1 = default)
//   opacity  0.1–1 (absent = the layer's default)
//   shape    one of SHAPES[kind] (absent = the first, the default)
//   color    "#rrggbb" = one colour for the whole layer; absent = the layer's category / value colours

export const SHAPES = {
  interval: [
    { id: "cylinder", label: "Cylinder (6 sides)" },
    { id: "smooth", label: "Smooth cylinder" },
    { id: "square", label: "Square prism" },
  ],
  point: [
    { id: "sphere", label: "Sphere" },
    { id: "cube", label: "Cube" },
    { id: "disc", label: "Flat disc" },
    { id: "pillar", label: "Cylinder" },
  ],
  plane: [
    { id: "disc", label: "Disc" },
    { id: "square", label: "Square plane" },
  ],
};

// radial segments for a curved interval (TubeGeometry) in each interval shape
export const TUBE_SEGMENTS = { cylinder: 6, smooth: 16, square: 4 };

export const SIZE_MIN = 0.2, SIZE_MAX = 6;

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const isHex = (c) => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);

// The effective style for one layer: kind = "interval" | "point" | "plane"; defaults = { opacity }.
export function resolveLayerStyle(style, kind, defaults = {}) {
  const s = style || {};
  const shapes = SHAPES[kind] || SHAPES.point;
  const size = Number.isFinite(s.size) && s.size > 0 ? clamp(s.size, SIZE_MIN, SIZE_MAX) : 1;
  const opacity = Number.isFinite(s.opacity) ? clamp(s.opacity, 0.1, 1) : (defaults.opacity ?? 1);
  const shape = shapes.some((x) => x.id === s.shape) ? s.shape : shapes[0].id;
  return { size, opacity, shape, color: isHex(s.color) ? s.color.toLowerCase() : null, ...(kind === "plane" ? { dipPin: s.dipPin === true } : {}) }; // TASKS.csv #4038 - a structure plane's dip pin is off unless asked for
}

// Drops defaults so saved projects only carry what the user changed; null when nothing is left.
export function cleanLayerStyle(style, kind) {
  const s = style || {}, out = {};
  if (Number.isFinite(s.size) && Math.abs(s.size - 1) > 1e-9) out.size = clamp(s.size, SIZE_MIN, SIZE_MAX);
  if (Number.isFinite(s.opacity)) out.opacity = clamp(s.opacity, 0.1, 1);
  const shapes = SHAPES[kind] || SHAPES.point;
  if (s.shape && s.shape !== shapes[0].id && shapes.some((x) => x.id === s.shape)) out.shape = s.shape;
  if (isHex(s.color)) out.color = s.color.toLowerCase();
  if (typeof s.colourBy === "string" && s.colourBy && s.colourBy !== "value") out.colourBy = s.colourBy.slice(0, 120); // TASKS.csv #1697 — a custom layer's colour field
  // TASKS.csv #2405 (review #2325) — the surface samples' label (#1443: "sample_id" or an element symbol): dropped here since #635, so the Style
  // dialog's Label select snapped back to "No label" and nothing was drawn. "none" / blank is the default and is not stored.
  if (typeof s.label === "string" && s.label && s.label !== "none") out.label = s.label.slice(0, 60);
  // TASKS.csv #2367 — a numeric custom layer's colour range, scale and classes (customColour.js); blank / 'auto' / 0 are the defaults
  if (Number.isFinite(s.rampMin)) out.rampMin = s.rampMin;
  if (Number.isFinite(s.rampMax)) out.rampMax = s.rampMax;
  if (s.rampScale === "linear" || s.rampScale === "log") out.rampScale = s.rampScale;
  if (Number.isFinite(s.classes) && s.classes >= 2) out.classes = Math.min(12, Math.round(s.classes));
  // TASKS.csv #3941 — a Mineralization layer's Total sulphides: the codes ticked as sulphides, and the lowest total shown (blank: every interval)
  if (Array.isArray(s.sulphideCodes)) out.sulphideCodes = s.sulphideCodes.filter((c) => typeof c === "string" && c).slice(0, 200).map((c) => c.slice(0, 60));
  if (Number.isFinite(s.sulphideMin) && s.sulphideMin > 0) out.sulphideMin = s.sulphideMin;
  // TASKS.csv #3942 — a Mineralization layer's Width by (a number field or 'code:<mineral>') and the value drawn at full width (blank: auto)
  if (typeof s.widthBy === "string" && s.widthBy) out.widthBy = s.widthBy.slice(0, 120);
  if (Number.isFinite(s.widthFull) && s.widthFull > 0) out.widthFull = s.widthFull;
  // TASKS.csv #3943 — bars along the trace: a Mineralization layer's chosen minerals (up to six ids), or true for the Assays drawn as bars
  if (Array.isArray(s.bars) && s.bars.length) out.bars = s.bars.filter((x) => typeof x === "string" && x).slice(0, 6).map((x) => x.slice(0, 120));
  else if (s.bars === true) out.bars = true;
  if (s.bar === true) out.bar = true; // TASKS.csv #4008 — a numeric custom layer drawn as a bar beside the trace
  if (Array.isArray(s.barFields) && s.barFields.length) out.barFields = [...new Set(s.barFields.filter((x) => typeof x === "string" && x))].slice(0, 6).map((x) => x.slice(0, 120)); // TASKS.csv #4196 — a layer's 0 / 1 columns drawn as bar lanes
  if (s.dipPin === true && kind === "plane") out.dipPin = true; // TASKS.csv #4038 - the Structure planes' pin down each disc's dip (off by default: discs only)
  if (s.slices === true) out.slices = true; // TASKS.csv #3990 — a Mineralization layer's intervals cut into one wedge per mineral
  return Object.keys(out).length ? out : null;
}

// A short "what's changed" summary for menus / tooltips, e.g. "Cube · ×2 · 60% · one colour".
export function describeLayerStyle(style, kind) {
  const c = cleanLayerStyle(style, kind);
  if (!c) return "";
  const parts = [];
  if (c.shape) parts.push(tr((SHAPES[kind] || []).find((x) => x.id === c.shape)?.label || c.shape));
  if (c.size) parts.push(`×${+c.size.toFixed(2)}`);
  if (c.opacity != null) parts.push(`${Math.round(c.opacity * 100)}%`);
  if (c.color) parts.push(tr("one colour"));
  return parts.join(" · ");
}
