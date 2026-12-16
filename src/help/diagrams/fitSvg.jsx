// TASKS.csv #5220 — an <svg> whose labels stay inside it, in every language and at every text size: the labels are laid out here (layoutLabels, figureText.js) before they are drawn, so the app's Help,
// the manual's static pages and the test all see the same layout. A diagram draws <FitSvg viewBox="…"> where it drew <svg>. Text under a rotate() is left alone; data-max on a <text> keeps it
// narrower than that (a column header among others).
import React, { useSyncExternalStore } from "react";
import { layoutLabels, LINE_EM, figurePx } from "./figureText.js";
import { shapeStrokes } from "./figureStrokes.js";
import { TEXT_BUMP, textSize, subscribeTextSize } from "../../lib/textSize.js"; // the window's text size: the labels are laid out at the size they are drawn

const textOf = (c) => (Array.isArray(c) ? c.map(textOf).join("") : typeof c === "string" || typeof c === "number" ? String(c) : null);

// one walk of the drawing: each text is handed to `each`, which answers with the element to draw in its place
function walk(node, shift, px, each, shape, paint) {
  if (Array.isArray(node)) return React.Children.toArray(node).map((n) => walk(n, shift, px, each, shape, paint)); // toArray gives every child a key
  if (!React.isValidElement(node)) return node;
  const { type, props } = node;
  // the diagrams' own small components (T, Arrow ...) hold no state, so they can be drawn here to reach their labels
  if (typeof type === "function") return React.createElement(React.Fragment, { key: node.key }, walk(type(props), shift, px, each, shape, paint));
  if (type === "text") {
    const text = textOf(props.children), size = px[props.style?.fontSize] ?? (typeof props.style?.fontSize === "number" ? props.style.fontSize : px["var(--fig-note-size)"]);
    if (text == null || /rotate|scale|matrix/.test(props.transform || "")) return node;
    return each(node, { text, x: Number(props.x || 0) + shift.x, y: Number(props.y || 0) + shift.y, anchor: props.textAnchor || "start", size, weight: props.style?.fontWeight ?? props.fontWeight ?? 400, mono: /mono/.test(props.style?.fontFamily || ""), max: Number(props["data-max"] || 0) }, shift);
  }
  const stroke = props.style?.stroke ?? props.stroke ?? paint;
  if (shape && stroke && stroke !== "none" && typeof type === "string" && !props.transform) for (const pts of shapeStrokes(type, (k) => props[k])) shape(pts.map(([a, b]) => [a + shift.x, b + shift.y]), type);
  if (props.children === undefined) return node;
  const move = /^\s*translate\(\s*([-\d.]+)[ ,]*([-\d.]+)?\s*\)\s*$/.exec(props.transform || "");
  if (props.transform && !move) return node; // rotated or scaled groups are drawn as they are
  const next = move ? { x: shift.x + Number(move[1]), y: shift.y + Number(move[2] || 0) } : shift;
  return React.cloneElement(node, undefined, ...React.Children.toArray(props.children).map((c) => walk(c, next, px, each, shape, stroke)));
}

export function FitSvg({ viewBox, children, ...rest }) {
  const [x, y, w, h] = String(viewBox).split(/[ ,]+/).map(Number);
  const size = useSyncExternalStore(subscribeTextSize, textSize, textSize), px = figurePx(TEXT_BUMP[size]);
  const labels = [], strokes = [], frames = [];
  walk(children, { x: 0, y: 0 }, px, (node, label) => { labels.push(label); return node; }, (pts, type) => { strokes.push(pts); if (type === "rect") frames.push({ l: pts[0][0], t: pts[0][1], r: pts[2][0], b: pts[2][1] }); });
  const { placed, height } = layoutLabels(labels, { x, y, w, h }, strokes, frames);
  let n = 0;
  const drawn = walk(children, { x: 0, y: 0 }, px, (node, label, shift) => {
    const at = placed[n++], nx = +(at.x - shift.x).toFixed(1), ny = +(at.y - shift.y).toFixed(1);
    if (at.lines.length === 1 && at.x === label.x && at.y === label.y) return node;
    return React.cloneElement(node, { x: nx, y: ny }, at.lines.length === 1 ? at.lines[0] : at.lines.map((l, i) => <tspan key={i} x={nx} dy={i ? `${LINE_EM}em` : 0}>{l}</tspan>));
  });
  return <svg viewBox={`${x} ${y} ${w} ${height}`} {...rest}>{drawn}</svg>;
}
