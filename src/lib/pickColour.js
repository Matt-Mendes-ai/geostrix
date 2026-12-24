// TASKS.csv #5636 — change a category's colour where it is seen (the 3D legend's swatch, the dot on a layer's chip): the computer's own
// colour box, opened where the click was. Loaded with the legend and the layer panel, not at startup.
let open = null;

export function hexColour(c) {
  const s = String(c || "").trim();
  if (/^#[0-9a-f]{6}$/i.test(s)) return s.toLowerCase();
  if (/^#[0-9a-f]{3}$/i.test(s)) return `#${[...s.slice(1)].map((x) => x + x).join("")}`.toLowerCase();
  const rgb = s.match(/^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (rgb) return `#${rgb.slice(1, 4).map((v) => Math.min(255, +v).toString(16).padStart(2, "0")).join("")}`;
  const hsl = s.match(/^hsl\(\s*([\d.]+)[,\s]+([\d.]+)%[,\s]+([\d.]+)%/i);
  if (!hsl) return "#888888";
  const h = +hsl[1] / 30, sat = +hsl[2] / 100, l = +hsl[3] / 100, a = sat * Math.min(l, 1 - l);
  return `#${[0, 8, 4].map((n) => { const k = (n + h) % 12; return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); }).join("")}`;
}

export function pickColour(current, onPick, at = {}) {
  open?.remove();
  const el = document.createElement("input");
  el.type = "color"; el.value = hexColour(current); el.tabIndex = -1;
  el.style.cssText = `position:fixed;left:${Math.round(at.x || 0)}px;top:${Math.round(at.y || 0)}px;width:1px;height:1px;opacity:0;pointer-events:none`;
  el.addEventListener("input", () => onPick(el.value));
  el.addEventListener("change", () => { el.remove(); if (open === el) open = null; });
  document.body.appendChild(open = el);
  el.getBoundingClientRect(); // laid out before the click, or the box opens at the window's corner
  el.click();
}

// the codes a legend row stands for: those of the layer drawn with its label and colour
export function codesOfRow(rows, layerKey, label, color, labelOf, colorOf) {
  const codes = new Set();
  for (const r of rows || []) if (r.value != null && r.value !== "") codes.add(String(r.value));
  return [...codes].filter((v) => labelOf(layerKey, v) === label && colorOf(layerKey, v) === color);
}

// a layer whose categories have colours of their own on screen (not one colour, not coloured by a number, not a numeric layer)
export const recolourable = (layerKey, layers, styles, meta) => !!layers?.[layerKey]?.length && !meta?.[layerKey]?.numeric && !styles?.[layerKey]?.color && !styles?.[layerKey]?.colourBy;
