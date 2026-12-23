// TASKS.csv #5418, #5425 — the parts of a map file that could not be used: which go, and how they are said. One rule for GeoJSON, KML and map layers.
import { t as tr } from "./i18n.js";
import { pointInPolygon } from "./pointInPolygon.js";

// parts: a feature's parts, [[x, y, ...], ...] each. place(vertex, part no., vertex no.) -> { x, y } in the project's CRS, or null. A point that CRS cannot
// hold (latitude 90 in Web Mercator) comes back as NaN: a line is split there, and a ring goes, an outer one with its holes.
// ring: the parts are rings. rings (when the reader knows): [outer ring's part no., ring no.] per part; without it a hole is found by where it lies.
// A vertex the file itself has wrong is null in its part (KML, #5431): the same.
// -> { pieces: [{ k, pts }], bad: [{ k, hole }], failed: vertices with no place }
export function placeParts(parts, place, { ring = false, rings = null } = {}) {
  let failed = 0;
  const bad = [], placed = parts.map((part, k) => {
    let pts = [], gap = false;
    const pieces = [pts];
    part.forEach((v, i) => {
      const p = place(v, k, i);
      if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) { pts.push(p); return; }
      failed++; gap = true;
      if (pts.length) pieces.push((pts = []));
    });
    if (gap) bad.push({ k });
    return gap ? (ring ? [] : pieces.filter((q) => q.length > 1)) : pieces.filter((q) => q.length);
  });
  if (ring && bad.length) {
    const good = parts.map((p) => p.filter(Boolean));
    const inside = (k, j) => j !== k && good[k].length > 0 && pointInPolygon(good[k][0][0], good[k][0][1], good[j].map(([x, y]) => ({ x, y })));
    const depth = (k) => parts.reduce((n, _, j) => n + (inside(k, j) ? 1 : 0), 0);
    const outer = (k) => (rings?.[k] ? rings[k][0] : depth(k) % 2 === 0 ? k : parts.findIndex((_, j) => inside(k, j) && depth(j) === depth(k) - 1));
    for (const b of bad) b.hole = outer(b.k) !== b.k;
    const lost = new Set(bad.filter((b) => !b.hole).map((b) => b.k));
    placed.forEach((_, k) => { if (lost.has(outer(k))) placed[k] = []; });
    return { pieces: placed.flatMap((q, k) => q.map((pts) => ({ k, pts }))), bad: bad.filter((b) => !b.hole || !lost.has(outer(b.k))), failed };
  }
  return { pieces: placed.flatMap((q, k) => q.map((pts) => ({ k, pts }))), bad, failed };
}

// TASKS.csv #5418 (Codex review 2, A2-014 / A2-015 / A2-013) — what was damaged in the file and left out, in one line, with each part behind More: a hole
// dropped filled its boundary, a line was split and points went, without a word. -> { text, more } or null
export function damagedSaid(damaged) {
  if (!damaged?.length) return null;
  const names = [...new Set(damaged.map((d) => String(d.feature)))];
  return {
    text: tr("{n} damaged part(s) left out: features {list}", { n: damaged.length.toLocaleString(), list: names.slice(0, 5).join(", ") + (names.length > 5 ? ", …" : "") }),
    more: damaged.slice(0, 200).map((d) => (d.hole ? tr("Feature {f}, part {p} (hole)", { f: d.feature, p: d.part }) : tr("Feature {f}, part {p}", { f: d.feature, p: d.part }))).join("\n") + (damaged.length > 200 ? "\n…" : ""),
  };
}
