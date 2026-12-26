// TASKS.csv #5779 — one structure type's oriented picks for the Structures pane's small stereonet: how many are oriented, their mean plane and
// clustering (the Stereonet's own fisherStats), and their poles as one SVG path, so thousands of picks are one element.
import { fisherStats, projectPole } from "./stereonet.js";

const number = (v) => v !== null && v !== "" && v !== undefined && Number.isFinite(Number(v));

// rows: the Structure layer; shown: { [hole]: false } when only the checked holes are modelled, else null
export function typePicks(rows, type, shown = null) {
  const picks = []; let n = 0;
  for (const r of rows || []) {
    if (String(r.value ?? "") !== type || shown?.[r.hole_id] === false) continue;
    n++;
    if (number(r.dip) && number(r.azimuth)) picks.push({ dip: Number(r.dip), azimuth: Number(r.azimuth) });
  }
  return { n, picks, stats: fisherStats(picks) }; // stats: null under two picks
}

// dots of no length for a round-capped stroke, on a net of radius r centred on (c, c); poles that fall on the same half pixel are drawn once
export function polePath(picks, c, r) {
  const at = new Set();
  for (const p of picks) { const { x, y } = projectPole(p.azimuth, p.dip); if (Number.isFinite(x) && Number.isFinite(y)) at.add(`M${Math.round((c + x * r) * 2) / 2} ${Math.round((c - y * r) * 2) / 2}h0`); }
  return [...at].join("");
}
