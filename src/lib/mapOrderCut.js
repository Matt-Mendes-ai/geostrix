// TASKS.csv #3936 (Matt: Model from map on Macpass with the Yukon Bedrock Geology Map from Macrostrat stopped with 'GemPy takes at most 16 units ...
// this order has 27') — a regional compiled map easily has more than 16 units round a project, and a beginner cannot tell which to spare. Before the
// run, Model from map OFFERS a cut of the order down to the limit, each choice with its reason, in three steps, each only while the order is over:
//  1. units mapped only OUTSIDE the drilled area (the collars' box plus a margin: a quarter of its width, at least 1 km) are left out: the model
//     is built where the holes are;
//  2. NEIGHBOURS in the order (so the pile keeps its sequence) are merged when they belong to the same group or formation (the name before ' Gp' /
//     ' Group' / ' Fm' / ' Formation' / ' Suite', or before ':'), then when they carry the same mapped age (the map's age field) AND their names do not
//     say different rocks (#5966): one age is not one rock, and rhyolite with andesite would lose the contact that matters. One pair at a time and no
//     further than the limit: the same rock first, then a pair that touches on the map, then the least mapped unit into its neighbour;
//  3. the units left are ranked by their mapped area inside the drilled area and their length of contact with other units (the evidence a model
//     is fitted to), and the lowest are set to 'other (left out)', listed with their figures.
// Never a deposit style: only the map's own names (with the rock they say), descriptions, ages, areas and contacts. Pure.
//
// input: { layer (features with .parts / .geometry rings in metres), field (the unit field), ageField (or null), order (stratigraphic units,
//          youngest first), units (suggestPileOrder's units: { unit }), pairs (its pairs: { a, b, lengthM }), collars ([{ x, y }]), max }
// -> null when the order is within the limit; else { before, after, merge: { member: merged name }, merged: [{ name, members, why, key, rock }],
//    leftOut: [{ unit, why, reason, areaKm2, contactKm }], kept: [unit], box } — why: 'outside' | 'group' | 'age' | 'rank'
import { GEMPY_MAX_SURFACES } from "./gempyLimits.js";
import { majorLith } from "./lithText.js";

// #5966 — the kind of rock a name says, by its first rock word (English, French, Spanish, Portuguese; accents off): what makes two units of one age one unit
const KINDS = [["felsic", /rh?yolit|riolit|rhyodacit|dacit|felsi[ct]|felsiq/], ["intermediate", /andesit|intermedi/], ["mafic", /basalt|mafi[ct]|mafiq|maficos?/], ["ultramafic", /komatiit|ultrama|peridotit|serpentin/],
  ["sandstone", /sandstone|\bgres\b|arenis|arenit|arkos|wacke|grauvac|grauvaq/], ["mudstone", /shale|mudstone|siltstone|argil|claystone|lutit|pelit|limolit|folhelho/], ["conglomerate", /conglomer/], ["carbonate", /limestone|dolomi|dolosto|calcair|caliz|calcari|marb|marmor|marmol/],
  ["chemical", /chert|iron formation|formation de fer|formacion de hierro|formacao ferr|\bbif\b/], ["quartzite", /quartzit|cuarcit/], ["schist", /schist|esquist|xisto|phyllit|filit/], ["gneiss", /gn[ea]is/], ["granitoid", /granit|granodiorit|tonalit|monzonit/], ["syenite", /syenit|sienit/], ["diorite", /diorit/], ["gabbro", /gabbro|gabro|diabas|dolerit/]];
export function rockKind(...texts) {
  for (const t of texts) {
    const s = String(majorLith(t) ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
    let kind = null, at = Infinity;
    for (const [k, re] of KINDS) { const i = s.search(re); if (i >= 0 && i < at) { at = i; kind = k; } }
    if (kind) return kind;
  }
  return null;
}

const ringArea = (r) => { let a = 0; for (let i = 0; i < r.length - 1; i++) a += r[i][0] * r[i + 1][1] - r[i + 1][0] * r[i][1]; return Math.abs(a) / 2; };
// a ring clipped to a box (Sutherland-Hodgman, one edge at a time)
function clipRing(ring, [x0, y0, x1, y1]) {
  let pts = ring.slice(0, ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? -1 : undefined);
  const edges = [[(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]], [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]], [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]]];
  for (const [inside, cut] of edges) {
    if (!pts.length) break;
    const out = [];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[(i + pts.length - 1) % pts.length], b = pts[i];
      if (inside(b)) { if (!inside(a)) out.push(cut(a, b)); out.push(b); } else if (inside(a)) out.push(cut(a, b));
    }
    pts = out;
  }
  return pts.length >= 3 ? [...pts, pts[0]] : [];
}
// the group or formation a unit name belongs to ('Earn Gp' -> 'earn', 'Earn Group: Portrait Lake' -> 'earn group'), or null
export function groupKey(name) {
  const s = String(name || "").replace(/\s*\(.*\)\s*$/, "").trim();
  const colon = s.indexOf(":");
  if (colon > 0) return s.slice(0, colon).trim().toLowerCase();
  const m = /^(.*?)\s+(Gp|Group|Fm|Formation|Suite|Sequence|Complex|Assemblage)\b/i.exec(s);
  return m && m[1].trim() ? `${m[1].trim().toLowerCase()} ${m[2].toLowerCase().replace(/^gp$/, "group").replace(/^fm$/, "formation")}` : null;
}
const groupLabel = (name) => { const s = String(name || "").replace(/\s*\(.*\)\s*$/, "").trim(); const c = s.indexOf(":"); if (c > 0) return s.slice(0, c).trim(); const m = /^(.*?\s+(?:Gp|Group|Fm|Formation|Suite|Sequence|Complex|Assemblage))\b/i.exec(s); return m ? m[1].trim() : s; };

export function cutMapOrder({ layer, field, ageField = null, order = [], units = [], pairs = [], collars = [], max = GEMPY_MAX_SURFACES } = {}) {
  if (!layer || !field || order.length <= max) return null;
  const before = order.length;
  // the drilled area: the collars' box plus a quarter of its width (at least 1 km)
  const cx = (collars || []).map((c) => Number(c.x)).filter(Number.isFinite), cy = (collars || []).map((c) => Number(c.y)).filter(Number.isFinite);
  let box = null, marginM = 0;
  if (cx.length && cy.length) {
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const v of cx) { if (v < x0) x0 = v; if (v > x1) x1 = v; }
    for (const v of cy) { if (v < y0) y0 = v; if (v > y1) y1 = v; }
    const m = Math.max(1000, 0.25 * Math.max(x1 - x0, y1 - y0));
    box = [x0 - m, y0 - m, x1 + m, y1 + m]; marginM = Math.round(m);
  }
  // each unit's mapped area inside the drilled area (all of it when there are no collars), and its age
  const inside = new Map(), age = new Map();
  for (const f of layer.features || []) {
    const u = String(f.attributes?.[field] ?? "").trim();
    if (!u) continue;
    const rings = f.parts || [f.geometry];
    let a = 0;
    rings.forEach((r, i) => { if (!Array.isArray(r) || r.length < 4) return; const c = box ? clipRing(r, box) : r; const v = c.length ? ringArea(c) : 0; a += i === 0 ? v : -v; });
    inside.set(u, (inside.get(u) || 0) + Math.max(0, a));
    if (ageField && !age.has(u)) { const g = String(f.attributes?.[ageField] ?? "").trim(); if (g) age.set(u, g); }
  }
  const contactM = new Map();
  for (const p of pairs || []) { const L = Number(p.lengthM) || 0; contactM.set(p.a, (contactM.get(p.a) || 0) + L); contactM.set(p.b, (contactM.get(p.b) || 0) + L); }
  const km2 = (u) => (inside.get(u) || 0) / 1e6, ckm = (u) => (contactM.get(u) || 0) / 1000;
  const leftOut = [], merged = [], merge = {};
  let cur = order.slice();
  const membersOf = (u) => merged.find((m) => m.name === u)?.members || [u];
  const areaOf = (u) => membersOf(u).reduce((s, x) => s + km2(x), 0), contOf = (u) => membersOf(u).reduce((s, x) => s + ckm(x), 0);
  // how much a model is fitted to in each unit: its share of the largest mapped area plus its share of the longest contact
  const scorer = () => { let A = 1e-9, C = 1e-9; for (const u of cur) { const a = areaOf(u), c = contOf(u); if (a > A) A = a; if (c > C) C = c; } return (u) => areaOf(u) / A + contOf(u) / C; };
  // 1. only outside the drilled area (not when that would leave a single unit: a model needs two)
  if (box && cur.filter((u) => inside.get(u) > 0).length >= 2) {
    for (const u of cur) if (!(inside.get(u) > 0)) leftOut.push({ unit: u, why: "outside", areaKm2: 0, contactKm: +ckm(u).toFixed(1) });
    cur = cur.filter((u) => inside.get(u) > 0);
  }
  // 2. neighbours of one group / formation, then of one age, merged a pair at a time while over the limit
  const touching = new Set((pairs || []).filter((p) => Number(p.lengthM) > 0).flatMap((p) => [`${p.a}\u0001${p.b}`, `${p.b}\u0001${p.a}`]));
  const words = new Map(units.map((u) => [u.unit, u.description]));
  const mergeBy = (keyOf, why) => {
    if (cur.length <= max) return;
    const score = scorer(), total = new Map();
    const list = cur.map((u) => { const key = keyOf(u); if (key) total.set(key, (total.get(key) || 0) + 1); return { members: [u], top: u, best: score(u), sum: score(u), key, rock: rockKind(u, words.get(u)) }; });
    const cost = (a, b) => {
      if (!a.key || a.key !== b.key) return null;
      const rock = a.rock && b.rock ? (a.rock === b.rock ? 0 : 2) : 1;
      if (why === "age" && rock === 2) return null;
      return [rock, a.members.some((x) => b.members.some((y) => touching.has(`${x}\u0001${y}`))) ? 0 : 1, Math.min(a.sum, b.sum)];
    };
    while (list.length > max) {
      let at = -1, low = null;
      for (let i = 0; i + 1 < list.length; i++) { const c = cost(list[i], list[i + 1]); if (c && (!low || (c[0] - low[0] || c[1] - low[1] || c[2] - low[2]) < 0)) { low = c; at = i; } }
      if (at < 0) break;
      const [a, b] = list.splice(at, 2), main = b.best > a.best ? b : a;
      list.splice(at, 0, { ...main, members: [...a.members, ...b.members], sum: a.sum + b.sum, rock: main.rock, mixed: a.mixed || b.mixed || !a.rock || a.rock !== b.rock });
    }
    cur = list.map((g) => {
      const n = g.members.length;
      if (n < 2) return g.top;
      const label = why === "group" ? groupLabel(g.top) : `${age.get(g.top)} units`; // project data: English
      const name = n === total.get(g.key) && !cur.includes(label) ? label : `${g.top} (+${n - 1})`; // the whole group or age, else its best mapped unit and how many joined it
      for (const m of g.members) merge[m] = name;
      merged.push({ name, members: g.members, why, key: why === "age" ? age.get(g.top) : groupLabel(g.top), rock: g.mixed ? null : g.rock });
      return name;
    });
  };
  mergeBy((u) => groupKey(u), "group");
  if (ageField) mergeBy((u) => age.get(u) || null, "age");
  // 3. the rest ranked by mapped area inside the drilled area and contact length; the lowest left out
  if (cur.length > max) {
    const score = scorer();
    const keep = new Set([...cur].sort((a, b) => score(b) - score(a)).slice(0, max));
    for (const u of cur) if (!keep.has(u)) {
      const members = merged.find((m) => m.name === u)?.members;
      if (members) { for (const x of members) { delete merge[x]; leftOut.push({ unit: x, why: "rank", areaKm2: +km2(x).toFixed(2), contactKm: +ckm(x).toFixed(1) }); } merged.splice(merged.findIndex((m) => m.name === u), 1); }
      else leftOut.push({ unit: u, why: "rank", areaKm2: +areaOf(u).toFixed(2), contactKm: +contOf(u).toFixed(1) });
    }
    cur = cur.filter((u) => keep.has(u));
  }
  return { before, after: cur.length, kept: cur, merge, merged, leftOut, box, marginM };
}

// the map layer with merged units under their merged name (a copy: the project's layer is not changed), for the suggestion and the run
export function mergeUnits(layer, field, merge) {
  if (!layer || !field || !merge || !Object.keys(merge).length) return layer;
  return { ...layer, features: (layer.features || []).map((f) => { const u = String(f.attributes?.[field] ?? "").trim(), m = merge[u]; return m ? { ...f, attributes: { ...f.attributes, [field]: m } } : f; }) };
}
