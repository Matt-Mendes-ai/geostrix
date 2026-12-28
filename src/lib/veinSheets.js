// TASKS.csv #5985 — one vein code, one flat sheet or several parallel ones? Two sheets cut by the same holes were grouped by the distance between them alone
// (closer than the larger of 15 m and four times the thickness = one), so two 10 m veins 20 m apart became one sheet inside the barren rock between them.
// Asked of the holes instead, inside each group the distance leaves whole. A group is split where
//   1. more than half of its holes, and at least 3, cut the code on both sides of rock that is not the vein;
//   2. that rock is at least 1 m thick and at least half as thick as the vein (true thicknesses): from there on the one sheet, drawn at the middle, is mostly
//      waste. Thinner is a waste band in one vein; a break between samples or a stretch not logged is no rock at all;
//   3. the pairing agrees from hole to hole: the level between the two, read from the other holes near by, falls in the rock of the hole and not in its vein;
//   4. the two do not close on each other inside the drilling: that is a fold's two limbs or a vein that splits, and flat sheets cannot meet.
// Repeated on each part, so three sheets or more come out too. The order of the rows changes nothing.
// Pure: intercepts { holeId, from, to, hw, fw } (world), the vein's normal; tested in test/veinSheets5985.test.mjs.
import { sheetedPlanes, planeFrame, sharedNormal } from "./sheetedPlanes.js";
import { isNotLogged } from "./notLogged.js";

export const WASTE_M = 1, WASTE_SHARE = 0.5, MIN_HOLES = 3, MOST = 0.5, MAX_IN_VEIN = 0.2, MAX_SPREAD = 0.35, NEAREST = 4, MEETS = 0.4;
const dot = (n, p) => n[0] * p.x + n[1] * p.y + n[2] * p.z;
const midOf = (p) => ({ x: (p.hw.x + p.fw.x) / 2, y: (p.hw.y + p.fw.y) / 2, z: (p.hw.z + p.fw.z) / 2 });
const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;

// each intercept across the vein: its middle's offset along the normal, half its true thickness, and its place in the plane
function across(intercepts, normal) {
  const { n, u, v } = planeFrame(normal);
  return intercepts.map((p, i) => { const a = dot(n, p.hw), b = dot(n, p.fw), m = midOf(p); return { i, holeId: String(p.holeId), from: p.from, to: p.to, d: (a + b) / 2, t: Math.abs(a - b), u: dot(u, m), v: dot(v, m) }; });
}

// the holes of a list with their cuts across the vein, those with nothing but a waste band between them taken as one; gaps: the rock between neighbours
function holesOf(cuts, thick, isRock) {
  const by = Map.groupBy(cuts, (c) => c.holeId), least = 0.99 * Math.max(WASTE_M, WASTE_SHARE * thick); // 0.99: exactly half is enough, whatever the rounding
  return [...by.keys()].sort().map((id) => {
    const own = by.get(id).sort((a, b) => a.d - b.d || a.from - b.from), gaps = [];
    for (let k = 1; k < own.length; k++) {
      const a = own[k - 1], b = own[k], lo = a.d + a.t / 2, hi = b.d - b.t / 2, [p, q] = a.from <= b.from ? [a, b] : [b, a];
      if (hi - lo > 1e-6) gaps.push({ lo, hi, mid: (lo + hi) / 2, w: hi - lo, apart: b.d - a.d, split: hi - lo >= least && isRock(id, p.to, q.from) });
    }
    return { id, own, gaps: gaps.filter((g) => g.split), u: mean(own.map((c) => c.u)), v: mean(own.map((c) => c.v)) };
  });
}

// the level at each hole from the other holes near by that have rock there (null when there are none)
function levelAt(h, marks) {
  const near = marks.filter((m) => m.h !== h).map((m) => ({ m, r: Math.hypot(m.h.u - h.u, m.h.v - h.v) })).sort((a, b) => a.r - b.r || (a.m.h.id < b.m.h.id ? -1 : 1)).slice(0, NEAREST);
  if (!near.length) return null;
  let s = 0, w = 0; for (const { m, r } of near) { const k = 1 / Math.max(r, 1) ** 2; s += k * m.g.mid; w += k; }
  return s / w;
}

// a plane through z over (u, v), or the mean when the holes stand on a line
function trend(pts) {
  const cu = mean(pts.map((p) => p.u)), cv = mean(pts.map((p) => p.v)), cz = mean(pts.map((p) => p.z));
  let uu = 0, uv = 0, vv = 0, uz = 0, vz = 0; for (const p of pts) { const a = p.u - cu, b = p.v - cv, z = p.z - cz; uu += a * a; uv += a * b; vv += b * b; uz += a * z; vz += b * z; }
  const det = uu * vv - uv * uv, size = uu + vv; let a = 0, b = 0;
  if (det > 1e-3 * size * size) { a = (uz * vv - vz * uv) / det; b = (vz * uu - uz * uv) / det; } else if (size > 0) { const [p, q] = uu >= vv ? [1, uv / uu] : [uv / vv, 1], l = Math.hypot(p, q), k = (uz * p + vz * q) / l / size; a = (k * p) / l; b = (k * q) / l; }
  return (p) => cz + a * (p.u - cu) + b * (p.v - cv);
}

// where one group splits -> { low: [cut], high: [cut] } | null
function splitAt(cuts, thick, isRock) {
  const holes = holesOf(cuts, thick, isRock), need = Math.max(MIN_HOLES, Math.floor(MOST * holes.length) + 1);
  if (holes.filter((h) => h.gaps.length).length < need) return null;
  let best = null;
  const starts = [...new Set(holes.flatMap((h) => h.gaps.map((g) => g.mid)))].sort((a, b) => a - b);
  for (const start of starts.length > 60 ? starts.filter((_, i) => i % Math.ceil(starts.length / 60) === 0) : starts) {
    const pick = (level) => holes.flatMap((h) => { const l = level(h); if (l == null || !h.gaps.length) return []; const g = h.gaps.reduce((a, b) => (Math.abs(b.mid - l) < Math.abs(a.mid - l) ? b : a)); return [{ h, g }]; });
    let marks = pick(() => start);
    for (let it = 0; it < 4; it++) { const was = marks; marks = pick((h) => levelAt(h, was)); if (marks.length === was.length && marks.every((m, i) => m.g === was[i].g)) break; }
    let between = 0, inVein = 0; const agree = [];
    for (const h of holes) {
      const l = levelAt(h, marks); if (l == null) continue;
      const m = marks.find((x) => x.h === h);
      if (m && l > m.g.lo - thick / 2 && l < m.g.hi + thick / 2) { between++; agree.push(m); } else if (h.own.some((c) => Math.abs(l - c.d) < c.t / 2)) inVein++;
    }
    if (between < need || inVein > MAX_IN_VEIN * holes.length) continue;
    const apart = marks.map((m) => ({ u: m.h.u, v: m.h.v, z: m.g.apart })), at = trend(apart), usual = mean(apart.map((p) => p.z));
    if (Math.sqrt(mean(apart.map((p) => (p.z - at(p)) ** 2))) > MAX_SPREAD * usual) continue;
    const wide = holes.map(at), least = wide.reduce((a, b) => Math.min(a, b)), most = wide.reduce((a, b) => Math.max(a, b));
    if (least < MEETS * most || least < thick) continue; // they close on each other
    if (!best || between - inVein > best.score) best = { score: between - inVein, marks: agree };
  }
  if (!best) return null;
  const low = [], high = [];
  for (const h of holes) {
    const own = best.marks.find((m) => m.h === h), l = own ? own.g.mid : levelAt(h, best.marks);
    for (const c of h.own) (c.d < l ? low : high).push(c);
  }
  return low.length && high.length ? { low, high } : null;
}

/**
 * intercepts: as buildVeinModel's, with from / to; normal: the vein's (upward); thick: its mean true thickness
 * isRock(holeId, from, to): is this stretch, not the vein, known to be other rock? (default: yes, a vein log lists only the veins)
 * refit: the normal was fitted through every intercept at once. Through two parallel sheets that plane is tilted (60 degrees read 72 with sheets 60 m apart),
 * so it is fitted again with each sheet about its own middle
 * -> { sheets: [{ ids: [index], rms: off its own plane, twice: [the holes that still cut it twice with rock between] }] by offset, normal, byRock: were any split by the holes }
 */
export function veinSheets(intercepts, { normal, thick = 0, isRock = () => true, refit = false, maxSheets = 12 }) {
  let r = sheetsOn(intercepts, normal, thick, isRock, maxSheets), n = normal;
  if (refit && r.byRock) for (let it = 0; it < 4; it++) {
    const pts = intercepts.map((p) => { const m = midOf(p); return [m.x, m.y, m.z]; }), next = sharedNormal(r.sheets.map((g) => g.ids).filter((g) => g.length > 1), pts);
    if (!next) break;
    const s = sheetsOn(intercepts, next, thick * mean(intercepts.map((p) => Math.abs(dot(next, p.hw) - dot(next, p.fw)))) / (mean(intercepts.map((p) => Math.abs(dot(normal, p.hw) - dot(normal, p.fw)))) || 1), isRock, maxSheets);
    if (!s.byRock) break;
    const same = JSON.stringify(s.sheets.map((g) => g.ids)) === JSON.stringify(r.sheets.map((g) => g.ids)); r = s; n = next; if (same) break;
  }
  return { ...r, normal: n };
}

function sheetsOn(intercepts, normal, thick, isRock, maxSheets) {
  const cuts = across(intercepts, normal), own = mean(cuts.map((c) => c.t)), gapM = Math.max(15, 4 * thick), done = []; // own: the logged one (thick is the built sheet's, thinner where one place has two cuts)
  // gapM: farther apart than this is another sheet, whatever the holes say
  let byRock = false;
  const byDistance = (list) => { const sh = sheetedPlanes(list.map((c) => midOf(intercepts[c.i])), { normal, gapM, minPoints: 1, maxSheets }); return sh.ok ? sh.sets[0].sheets.map((s) => s.ids.map((k) => list[k])) : [list]; };
  const work = [[cuts, false]]; // [a part, already apart from its neighbours by distance]
  while (work.length) {
    const [part, apart] = work.pop(), s = done.length + work.length + 1 < maxSheets ? splitAt(part, own, isRock) : null;
    if (s) { byRock = true; work.push([s.low, false], [s.high, false]); continue; }
    const more = apart ? [part] : byDistance(part);
    if (more.length > 1) work.push(...more.map((p) => [p, true])); else done.push(part);
  }
  const groups = done.sort((a, b) => mean(a.map((c) => c.d)) - mean(b.map((c) => c.d)));
  return { byRock, sheets: groups.map((g) => { const at = mean(g.map((c) => c.d)); return { ids: g.map((c) => c.i), rms: Math.sqrt(mean(g.map((c) => (c.d - at) ** 2))), twice: twiceCut(g, isRock) }; }) };
}

// the holes that cut one group more than once with rock of 1 m or more between
const twiceCut = (cuts, isRock) => holesOf(cuts, 0, isRock).filter((h) => h.gaps.length).map((h) => h.id);
export const holesTwice = (intercepts, normal, isRock = () => true) => twiceCut(across(intercepts, normal), isRock);

// the stretch between two cuts of a hole: other rock, or not known? Known where the hole's lithology log says so over half of it or more; a hole with no
// lithology log is read from the vein log alone, which lists the veins only (listed). 'Not logged', lost core and the vein's own left-out rows are no rock
export function rockBetween({ litho, rows, ofVein, listed }) {
  const by = (list, ok) => Map.groupBy((list || []).filter((r) => Number(r.to) > Number(r.from) && ok(r)), (r) => String(r.hole_id));
  const logged = by(litho, () => true), blank = by([...(litho || []), ...(rows || [])], (r) => isNotLogged(r.value) || ofVein(r)), rock = by(litho, (r) => !isNotLogged(r.value) && !ofVein(r));
  const share = (list, from, to) => { let end = from, sum = 0; for (const r of (list || []).slice().sort((a, b) => a.from - b.from)) { const a = Math.max(end, Number(r.from)), b = Math.min(to, Number(r.to)); if (b > a) { sum += b - a; end = b; } } return sum / (to - from); };
  return (id, from, to) => share(blank.get(id), from, to) < 0.5 && (logged.has(id) ? share(rock.get(id), from, to) >= 0.5 : listed);
}
