// TASKS.csv #3910 (platform redesign P8, design.md section 5) — the trend helper: one to four candidate trends ranked from the project's own data,
// each with a strength (strong, fair, weak), a plain reason and its warnings. Where a candidate comes from, best-supported source first:
//   1. measured structures (oriented core picks, outcrop readings): the mean plane of one kind (lib/trend.js planeFromPoles, the stereonet's
//      fisherStats / fabricShape for how tightly they agree; a girdle is a fold, not one plane, and is left out);
//   2. shapes already modelled (a surface's best-fit plane) and logged contacts (the best-fit plane of one unit's tops): "from a model, not a
//      measurement";
//   3. the grade itself: the plane the samples at or above the cut-off lie on (lib/samplesTrend.js), tested against the drilling (#3782,
//      lib/drillingPlane.js): a plane that is just the drill pattern is said so, weak, and never pre-selected;
//   4. the geology map: the direction mapped contacts run (direction only, tilt unknown).
// No deposit style is assumed and every candidate is a suggestion with its reason, never a fact (#264). Pure: the caller hands over the points.
import { planeFromPoles, poleOf, planeFromPoints, cleanTrend } from "./trend.js";
import { fisherStats, fabricShape } from "./stereonet.js";
import { samplesTrendByArea, samplesTrend } from "./samplesTrend.js";
import { planeVsDrilling } from "./drillingPlane.js";
import { fitPlane } from "./vein.js";
import { t as tr } from "./i18n.js";
import { inMetresXY, figuresOff, mapUnitMetres } from "./metreUnits.js"; // TASKS.csv #5367

export const MAX_CANDIDATES = 4, PER_SOURCE = 2, AGREE_DEG = 20, MIN_PICKS = 3, MIN_TOPS = 3, FEW_READINGS = 10, FAR_M = 1000, FAR_TURN = 5;
export const STRENGTH_RATIOS = { gentle: 2, medium: 3, strong: 5 }; // Step 3, 'How strongly?': medium is the start
const RANK = { structures: 1, model: 2, contacts: 2, grade: 3, map: 4 };
const LEVEL = { strong: 3, fair: 2, weak: 1 };
const deg = 180 / Math.PI;
const n360 = (a) => ((a % 360) + 360) % 360;
const r0 = (v) => Math.round(v);
const finite = (p) => [p?.x, p?.y, p?.z].every(Number.isFinite);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const poleAngle = (a, b) => Math.acos(Math.min(1, Math.abs(dot(poleOf(a.dip, a.dipAzimuth), poleOf(b.dip, b.dipAzimuth))))) * deg;
const strikeAngle = (a, b) => { const d = Math.abs(n360(a - b)) % 180; return Math.min(d, 180 - d); }; // two strikes as axes, 0-90

// ---------- words ----------
// the strike as an axis (0-180) in four words; the tilt in four steps; the dip direction in eight
function strikeWords(dipAzimuth) {
  const s = n360(dipAzimuth - 90) % 180;
  if (s < 22.5 || s >= 157.5) return tr("north–south");
  if (s < 67.5) return tr("north-east to south-west");
  if (s < 112.5) return tr("east–west");
  return tr("north-west to south-east");
}
function towardsWords(az) {
  const i = Math.round(n360(az) / 45) % 8;
  return [tr("to the north"), tr("to the north-east"), tr("to the east"), tr("to the south-east"), tr("to the south"), tr("to the south-west"), tr("to the west"), tr("to the north-west")][i];
}
// "Runs north-east to south-west and tilts steeply to the south-east." — a direction-only candidate: "…; its tilt is unknown."
export function describeCandidate(c) {
  if (!c) return "";
  const strike = strikeWords(c.dipAzimuth);
  if (c.directionOnly) return tr("Runs {strike}; its tilt is unknown.", { strike });
  const towards = towardsWords(c.dipAzimuth);
  if (c.dip < 10) return tr("Lies nearly flat.");
  if (c.dip < 35) return tr("Runs {strike} and tilts gently {towards}.", { strike, towards });
  if (c.dip < 60) return tr("Runs {strike} and tilts moderately {towards}.", { strike, towards });
  if (c.dip < 80) return tr("Runs {strike} and tilts steeply {towards}.", { strike, towards });
  return tr("Runs {strike} and stands nearly upright.", { strike });
}
export const strengthWord = (s) => ({ strong: tr("strong"), fair: tr("fair"), weak: tr("weak") })[s] || s;
// the numbers behind the words, for those who read them: "dip 62° → 135°" / "strike 045°"
// TASKS.csv #5733 — a nearly flat plane whose direction the readings do not fix (flatOnly) gives its dip alone
export const candidateNumbers = (c) => (c.flatOnly ? tr("Dip {dip}°", { dip: +Number(c.dip).toFixed(1) }).replace(/^./, (x) => x.toLowerCase()) : c.directionOnly ? tr("strike {s}°", { s: String(r0(n360(c.dipAzimuth - 90) % 180)).padStart(3, "0") }) : tr("dip {dip}° → {az}°", { dip: c.dip < 10 ? +Number(c.dip).toFixed(1) /* #4260 (3) — 0.5 read 1 */ : r0(c.dip), az: String(r0(c.dipAzimuth)).padStart(3, "0") }));

// ---------- the candidates, one source at a time ----------
// TASKS.csv #5736 — two groups of readings of one kind: how far apart their mean planes are, and whether that is more than their scatter gives by chance (Watson's test
// of two means at 1 %, Fisher's k pooled within the groups; F(2, 2m) at 1 % is m (100^(1/m) - 1)): 6 near and 5 far readings of ONE plane, 10° of scatter, else differed 1 time in 4
function meansApart(a, b, tests = 1) { // tests: how many pairs are looked at, so that many sets do not find one by chance
  const R = (rows) => (rows.length < 2 ? rows.length : fisherStats(rows.map((p) => ({ dip: p.dip, azimuth: p.dipDir, dipDir: p.dipDir }))).R);
  const mean = (rows) => planeFromPoles(rows.map((p) => poleOf(p.dip, p.dipDir))), n = a.length + b.length, ang = poleAngle(mean(a), mean(b));
  const m = Math.max(1, n - 2), off = Math.max(0, n - R(a) - R(b)) / m; // 1 / k
  return { ang, sure: ang > deg * Math.sqrt(2 * m * ((100 * tests) ** (1 / m) - 1) * off * (1 / a.length + 1 / b.length)) };
}
// TASKS.csv #5737 — the two imported sets of one kind whose mean planes differ most, past AGREE_DEG and past their scatter; null where none do. Two directions WITHIN one set are not
// looked for: a blind test found sets 30° apart, 10° of scatter, in 9 to 17 % of made-up cases with 20 to 40 readings
function setsApart(rows) {
  const by = new Map(); for (const r of rows) if (r.set != null) by.set(r.set, [...(by.get(r.set) || []), r]);
  const S = [...by].filter(([, v]) => v.length >= MIN_PICKS), tests = (S.length * (S.length - 1)) / 2; let worst = null;
  for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) { const g = meansApart(S[i][1], S[j][1], tests); if (g.sure && g.ang > AGREE_DEG && !(worst?.n >= g.ang)) worst = { a: S[i][0], b: S[j][0], n: g.ang }; }
  return worst;
}
// structures: [{ kind, dip, dipDir, x?, y?, set? }] (a pick's azimuth is its dip direction) -> one candidate per kind with enough readings; a kind that
// lies on no one plane (a fold, or sets that disagree) goes to noPlane as 'n kind' (TASKS.csv #5734)
function fromStructures(structures, zone, noPlane) {
  const byKind = new Map();
  for (const s of structures || []) {
    const flat = s?.dip === 0; // #5733: any direction is the same plane
    if (!Number.isFinite(s?.dip) || (!flat && !Number.isFinite(s?.dipDir))) continue;
    const k = String(s.kind ?? "").trim() || tr("structure");
    if (!byKind.has(k)) byKind.set(k, []);
    byKind.get(k).push(flat ? { ...s, dipDir: 0 } : s);
  }
  const out = [];
  for (const [kind, rows] of byKind) {
    if (rows.length < MIN_PICKS) continue;
    const plane = planeFromPoles(rows.map((p) => poleOf(p.dip, p.dipDir)));
    if (!plane) continue;
    const st = fisherStats(rows.map((p) => ({ dip: p.dip, azimuth: p.dipDir, dipDir: p.dipDir })));
    const fab = st ? fabricShape(st.s1, st.s2, st.s3, rows.length) : null;
    const n = rows.length;
    if (fab?.shape === "girdle") { noPlane.push(`${n} ${kind}`); continue; } // a fold: no one mean plane (TrendsPanel refuses it too)
    const s1 = st ? st.s1 : plane.s1;
    let strength = st?.noPreferred ? "weak" : s1 >= 0.75 && n >= FEW_READINGS ? "strong" : s1 >= 0.55 ? "fair" : "weak";
    const warnings = [];
    if (n < FEW_READINGS) { warnings.push(tr("From only {n} readings.", { n })); if (strength === "strong") strength = "fair"; }
    if (st?.noPreferred) warnings.push(tr("The readings are no more aligned than random planes."));
    const placed = rows.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
    if (zone && placed.length) {
      const away = (p) => Math.hypot(Math.max(zone.x0 - p.x, 0, p.x - zone.x1), Math.max(zone.y0 - p.y, 0, p.y - zone.y1)) * mapUnitMetres(); // #5608: map units, feet in some projects
      const far = placed.map(away).sort((a, b) => a - b)[Math.floor((placed.length - 1) / 2)];
      if (far > FAR_M) { warnings.push(tr("The readings are far from this zone (about {km} km).", { km: (far / 1000).toFixed(1) })); if (strength === "strong") strength = "fair"; }
      // TASKS.csv #5736 — nothing is weighed or left out: how far the ones beyond FAR_M turn the mean of the rest, said past FAR_TURN degrees
      const gone = new Set(placed.filter((p) => away(p) > FAR_M)), near = rows.filter((p) => !gone.has(p));
      const turn = gone.size && near.length >= MIN_PICKS ? poleAngle(plane, planeFromPoles(near.map((p) => poleOf(p.dip, p.dipDir)))) : 0;
      if (turn > FAR_TURN && meansApart(near, [...gone]).sure) { warnings.push(tr("Readings over {km} km away ({n}) turn it by {deg}°.", { km: FAR_M / 1000, n: gone.size, deg: r0(turn) })); if (strength === "strong") strength = "fair"; }
    }
    const two = setsApart(rows);
    if (two) { warnings.push(tr("Sets {a} and {b} differ by {n}°.", { ...two, n: r0(two.n) })); if (strength === "strong") strength = "fair"; }
    out.push({ id: `structures:${kind}`, source: "structures", kind, dip: plane.dip, dipAzimuth: plane.dipAzimuth, n, strength, score: s1, flatOnly: plane.dip < 10 && !(st?.alpha95 < plane.dip) /* #5733 — the 95 % cone about the mean pole holds the upright */,
      reason: tr(n === 1 ? "The mean of {n} {kind} reading." : "The mean of {n} {kind} readings.", { n, kind }), warnings });
  }
  return out;
}
// how planar a point set is (RMS off its plane over its extent): strong under 10 %, fair under 25 %
const planarStrength = (rough) => (rough == null ? "weak" : rough < 0.1 ? "strong" : rough < 0.25 ? "fair" : "weak");
// surfaces: [{ id, name, pts }] -> the best-fit plane of each modelled shape; never strong (a model, not a measurement)
// TASKS.csv #4209 (Kendal review) — two builds of one surface were two cards, each 'agreeing' with the contacts it was built from: one card per name (the
// newest build), the unit it was built from kept (from) so it is never a second witness of that unit's contacts, and a closed shell said as one
const drillPattern = () => tr("This is also the direction of your drilling: it may be the drill pattern, not the rock.");
const closedCaution = () => tr("a closed shell: this is its flattening plane, not a contact").replace(/^./, (x) => x.toUpperCase()) + ".";
function fromModels(surfaces) {
  const out = [], byName = new Map();
  for (const s of surfaces || []) byName.set(s?.name ?? s?.id, s);
  for (const s of byName.values()) {
    const pts = inMetresXY((s?.pts || []).filter(finite)); // #5367
    if (pts.length < 3) continue;
    const fit = fitPlane(pts);
    if (fit && fit.collinearity < 0.02) continue; // along a line: no plane
    const plane = planeFromPoints(pts);
    if (!plane) continue;
    const rough = fit && Number.isFinite(fit.planarity) ? fit.planarity : null;
    const strength = planarStrength(rough) === "strong" ? "fair" : planarStrength(rough);
    const warnings = [tr("From a model, not a measurement.")];
    if (rough != null && rough >= 0.25) warnings.push(tr("The shape is far from one plane."));
    if (s.closed) warnings.push(closedCaution()); // #4209
    out.push({ id: `model:${s.id ?? s.name}`, source: "model", kind: s.name, from: s.from ?? null, dip: plane.dip, dipAzimuth: plane.dipAzimuth, n: pts.length, strength, score: rough == null ? 0 : 1 - rough,
      reason: tr("The best-fit plane of the modelled shape {name}.", { name: s.name || tr("the surface") }), warnings });
  }
  return out;
}
// units: [{ code, pts }] (one top per hole) -> the best-fit plane of each unit's logged tops: the contacts the holes cut
function fromContacts(units, drillingPts) {
  const out = [];
  for (const u of units || []) {
    const pts = (u?.pts || []).filter(finite);
    if (pts.length < MIN_TOPS) continue;
    const fit = fitPlane(pts);
    if (fit && fit.collinearity < 0.02) continue;
    const plane = planeFromPoints(pts);
    if (!plane) continue;
    const rough = fit && Number.isFinite(fit.planarity) ? fit.planarity : null;
    let strength = planarStrength(rough);
    if (strength === "strong" && pts.length < 8) strength = "fair";
    const warnings = [tr("From logged contacts, not a measurement.")];
    if (pts.length < 8) warnings.push(tr("From only {n} contacts.", { n: pts.length }));
    const dv = drillingPts?.length ? planeVsDrilling({ ...plane, ratios: samplesTrend(pts)?.ratios }, drillingPts, pts.length, { usedPts: pts }) : null;
    if (dv?.drilling) { warnings.push(drillPattern()); strength = "weak"; }
    out.push({ id: `contacts:${u.code}`, source: "contacts", kind: u.code, dip: plane.dip, dipAzimuth: plane.dipAzimuth, n: pts.length, strength, score: rough == null ? 0 : 1 - rough, drilling: !!dv?.drilling,
      reason: u.base ? tr("The best-fit plane of {n} logged bases of {code}.", { n: pts.length, code: u.code }) /* #4209 — a cover unit's contacts are its base */ : tr("The best-fit plane of {n} logged tops of {code}.", { n: pts.length, code: u.code }), warnings });
  }
  return out;
}
// grade: { element, cutoff, unit, pts } (the samples at or above the cut-off); drillingPts: every sample of the area, grade ignored
function fromGrade(grade, drillingPts) {
  const pts = (grade?.pts || []).filter(finite);
  if (pts.length < 8) return [];
  const area = samplesTrendByArea(pts), st = area?.trend;
  if (!st) return [];
  const flat = st.ratios.int / (st.ratios.min || 1); // how much flatter than thick the grade lies
  let strength = flat >= 4 && st.n >= 30 ? "strong" : flat >= 2 ? "fair" : "weak";
  const warnings = [];
  const dv = drillingPts?.length ? planeVsDrilling(st, drillingPts, st.n, { usedPts: pts }) : null;
  if (dv?.drilling) { warnings.push(drillPattern()); strength = "weak"; }
  if (area.leftOut) warnings.push(tr("{n} samples in other areas more than 500 m away were left out.", { n: area.leftOut.toLocaleString() }));
  return [{ id: `grade:${grade.element}`, source: "grade", kind: grade.element, dip: st.dip, dipAzimuth: st.dipAzimuth, pitch: st.pitch, n: st.n, strength, score: flat, drilling: !!dv?.drilling,
    reason: tr("The plane the {n} {el} samples at or above {cut} {unit} lie on.", { n: st.n.toLocaleString(), el: grade.element, cut: grade.cutoff, unit: grade.unit || "" }).replace(/\s+\./, "."), warnings }];
}
// mapContacts: [{ name, lines: [[[x, y], ...], ...] }] -> the direction the mapped contacts run (length-weighted, as axes: doubled angles)
function fromMap(mapContacts) {
  let sx = 0, sy = 0, len = 0, n = 0;
  for (const c of mapContacts || []) for (const line of c?.lines || []) {
    for (let i = 1; i < (line?.length || 0); i++) {
      const dx = line[i][0] - line[i - 1][0], dy = line[i][1] - line[i - 1][1], l = Math.hypot(dx, dy);
      if (!(l > 0)) continue;
      const a = 2 * Math.atan2(dx, dy); sx += l * Math.sin(a); sy += l * Math.cos(a); len += l;
    }
    n++;
  }
  if (!(len > 0) || n < 1) return [];
  const R = Math.hypot(sx, sy) / len; // 1 = every contact runs one way, 0 = no grain
  if (R < 0.2) return [];
  const strike = n360((Math.atan2(sx, sy) * deg) / 2) % 180;
  return [{ id: "map", source: "map", kind: null, dip: 90, dipAzimuth: n360(strike + 90), directionOnly: true, n, strength: R >= 0.6 ? "fair" : "weak", score: R,
    reason: tr("The direction {n} mapped contacts run.", { n }), warnings: [tr("Tilt unknown: the trend stretches along this direction and assumes no tilt.")] }];
}

// ---------- the ranked list ----------
// -> { candidates: [...] (at most MAX_CANDIDATES, best first; each { id, source, kind, dip, dipAzimuth, pitch?, directionOnly?, n, strength,
//    reason, warnings, words, numbers, drilling?, agreesWith: [ids], suggested }), suggestedId, none: bool, noneText, noPlaneText }
export function trendCandidates({ structures = [], surfaces = [], units = [], grade = null, drillingPts = null, mapContacts = [], max = MAX_CANDIDATES } = {}) {
  const drill = (drillingPts || []).filter(finite);
  const zone = drill.length ? drill.reduce((b, p) => ({ x0: Math.min(b.x0, p.x), x1: Math.max(b.x1, p.x), y0: Math.min(b.y0, p.y), y1: Math.max(b.y1, p.y) }), { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity }) : null;
  const noPlane = [], all = [...fromStructures(structures, zone, noPlane), ...fromModels(surfaces), ...(figuresOff() ? [] /* #5367: tops and grades sit on hole paths, wrong in feet */ : [...fromContacts(units, drill), ...fromGrade(grade, drill)]), ...fromMap(mapContacts)];
  // two independent candidates (different sources) within AGREE_DEG of each other agree: the strongest support a beginner can be shown
  for (const c of all) c.agreesWith = [];
  const apart = (a, b) => (!a.directionOnly && !b.directionOnly ? poleAngle(a, b) : a.flatOnly || b.flatOnly ? NaN /* #5733: no direction to compare */ : strikeAngle(a.dipAzimuth - 90, b.dipAzimuth - 90));
  for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
    const a = all[i], b = all[j];
    if (a.source === b.source || a.drilling || b.drilling) continue;
    if ((a.source === "model" && b.source === "contacts" && a.from != null && a.from === b.kind) || (b.source === "model" && a.source === "contacts" && b.from != null && b.from === a.kind)) continue; // #4209 — not a second witness
    if (apart(a, b) <= AGREE_DEG) { a.agreesWith.push(b.id); b.agreesWith.push(a.id); }
  }
  const support = (c) => LEVEL[c.strength] + (c.agreesWith.length ? 0.5 : 0) - (c.drilling ? 2 : 0);
  all.sort((a, b) => support(b) - support(a) || RANK[a.source] - RANK[b.source] || b.score - a.score || b.n - a.n);
  // at most PER_SOURCE from one source while another source has a candidate (four kinds of core picks would hide the grade and the contacts)
  const cap = Math.max(1, max), candidates = [], left = [];
  for (const c of all) (candidates.length < cap && candidates.filter((o) => o.source === c.source).length < PER_SOURCE ? candidates : left).push(c);
  for (const c of left) if (candidates.length < cap) candidates.push(c);
  candidates.sort((a, b) => all.indexOf(a) - all.indexOf(b));
  // TASKS.csv #4209 — a plane through fewer than 8 contacts (or a model built from them) is shown, never pre-selected; nor, #5735, the mean of fewer than 8 readings
  const fewUnits = new Set((units || []).filter((u) => (u?.pts || []).filter(finite).length < 8).map((u) => u.code));
  const tooFew = (c) => ((c.source === "contacts" || c.source === "structures") && c.n < 8) || (c.source === "model" && c.from != null && fewUnits.has(c.from));
  const best = candidates.find((c) => !c.drilling && !tooFew(c) && LEVEL[c.strength] >= LEVEL.fair) || null;
  for (const c of candidates) {
    c.suggested = c === best;
    c.words = describeCandidate(c);
    c.numbers = candidateNumbers(c);
    const off = best && c !== best && !c.drilling && LEVEL[c.strength] >= LEVEL.fair ? apart(c, best) : 0;
    if (off > AGREE_DEG) c.warnings.push(tr("Differs from the suggested one by {n}°.", { n: r0(off) })); // #5734
    if (c.agreesWith.length) {
      const other = candidates.find((o) => c.agreesWith.includes(o.id));
      if (other) c.agreeText = tr("These two agree: {a} and {b}.", { a: c.reason.replace(/\.$/, ""), b: other.reason.replace(/\.$/, "").replace(/^./, (x) => x.toLowerCase()) });
    }
  }
  const none = !best, noPlaneText = noPlane.length ? tr("These readings do not lie on one plane: {list}.", { list: noPlane.join(", ") }) : null;
  return { candidates, suggestedId: best?.id || null, none, noPlaneText,
    noneText: none ? `${noPlaneText || tr("Your data does not show a clear direction. That is common with few holes.")} ${tr("Carry on without a trend; you can add one later.")}` : null };
}

// ---------- into Model settings' trend store ----------
// What follows the trend (Step 1): the grade model, one rock or vein, or everything (TrendsPanel's TREND_USERS; faults keep their own, #679)
export const FOLLOW_TOOLS = { grade: ["gradeShell", "estimation"], rock: ["implicit", "alteration", "explicit"], everything: ["implicit", "alteration", "gradeShell", "estimation", "geoml", "explicit"] };
// a candidate (or a typed { dip, dipAzimuth }) and a strength -> a trend for lib/trend.js: a plane stretched along both its lines; a direction-only
// candidate stretches along its strike only (an upright plane, pitch 0, the other two axes equal: no tilt assumed)
export function trendFromCandidate(c, strength = "medium", name = null) {
  const k = STRENGTH_RATIOS[strength] || STRENGTH_RATIOS.medium;
  if (!c || !Number.isFinite(c.dipAzimuth) || (!c.directionOnly && !Number.isFinite(c.dip))) return null;
  const label = name || (c.directionOnly ? `Trend: strike ${r0(n360(c.dipAzimuth - 90) % 180)}°` : c.flatOnly ? `Trend: ${r0(c.dip)}°` : `Trend: ${r0(c.dip)}° → ${r0(n360(c.dipAzimuth))}°`);
  if (c.directionOnly) return cleanTrend({ name: label, dip: 90, dipAzimuth: c.dipAzimuth, pitch: 0, ratios: { max: k, int: 1, min: 1 } });
  return cleanTrend({ name: label, dip: c.dip, dipAzimuth: c.dipAzimuth, pitch: Number.isFinite(c.pitch) ? c.pitch : 90, ratios: { max: k, int: k, min: 1 } });
}
// the store's next state: the trend added (or replacing the one this helper wrote before, `id`) and used by the tools that follow it
export function withHelperTrend(state, trend, follow = "everything", id = "trend_helper") {
  if (!trend) return state;
  const s = state || { trends: [], use: {} };
  const t = { ...trend, id, fromHelper: true };
  const trends = (s.trends || []).some((x) => x.id === id) ? s.trends.map((x) => (x.id === id ? t : x)) : [...(s.trends || []), t];
  const use = { ...(s.use || {}) };
  for (const tool of FOLLOW_TOOLS[follow] || FOLLOW_TOOLS.everything) use[tool] = id;
  return { ...s, trends, use };
}


// ---------- TASKS.csv #3917: "I know my trend" from three points clicked in the 3D view, or from a modelled or imported surface ----------
export const LINE_DEG = 5, FLAT_DIP = 2; // three points within 5° of a line fix no plane; a plane under 2° gives no direction along the ground
// pts: three { x, y, z } (east, north, up) -> a candidate like the typed one ({ id: "typed", source: "points", dip, dipAzimuth, words, numbers,
// note }) or { error } said plainly: too few, the same place, or nearly in a line
export function planeFromThreePoints(pts) {
  const P = inMetresXY((pts || []).filter((p) => [p?.x, p?.y, p?.z].every(Number.isFinite))); // #5367
  if (P.length < 3) return { error: tr("Click three points: {n} so far.", { n: P.length }) };
  const [a, b, c] = P;
  const u = { x: b.x - a.x, y: b.y - a.y, z: b.z - a.z }, v = { x: c.x - a.x, y: c.y - a.y, z: c.z - a.z };
  const n = { x: u.y * v.z - u.z * v.y, y: u.z * v.x - u.x * v.z, z: u.x * v.y - u.y * v.x };
  const lu = Math.hypot(u.x, u.y, u.z), lv = Math.hypot(v.x, v.y, v.z), ln = Math.hypot(n.x, n.y, n.z);
  if (!(lu > 0.01) || !(lv > 0.01) || Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z) <= 0.01) return { error: tr("Two of the points are in the same place: click three different points.") };
  // the smallest angle of the triangle: nearly 0 when the three points lie almost in a line
  const angAt = (p, q, r) => { const s = { x: q.x - p.x, y: q.y - p.y, z: q.z - p.z }, t = { x: r.x - p.x, y: r.y - p.y, z: r.z - p.z }; return Math.acos(Math.max(-1, Math.min(1, (s.x * t.x + s.y * t.y + s.z * t.z) / (Math.hypot(s.x, s.y, s.z) * Math.hypot(t.x, t.y, t.z))))) * deg; };
  const minAng = Math.min(angAt(a, b, c), angAt(b, a, c), angAt(c, a, b));
  if (!(ln > 0) || minAng < LINE_DEG) return { error: tr("The three points lie nearly in a line: click one well off the line of the other two.") };
  const nz = n.z < 0 ? -1 : 1, nx = n.x * nz / ln, ny = n.y * nz / ln, nzz = n.z * nz / ln; // the upward normal leans towards the dip direction
  const dip = Math.acos(Math.min(1, nzz)) * deg, dipAzimuth = dip < 1e-6 ? 0 : n360(Math.atan2(nx, ny) * deg);
  return knownCandidate({ source: "points", dip, dipAzimuth });
}
// a surface's points -> its best-fit plane, with how far the surface strays from it (RMS off the plane over its extent) as the strength;
// along a line: { error }
export function surfaceTrend(name, pts, { closed = false } = {}) { // closed: #4209
  const P = inMetresXY((pts || []).filter(finite)); // #5367
  if (P.length < 3) return { error: tr("{name} has too few points to fit a plane.", { name: name || tr("the surface") }) };
  const fit = fitPlane(P);
  if (fit && fit.collinearity < 0.02) return { error: tr("{name} lies along a line, so it doesn't fix a plane.", { name: name || tr("the surface") }) };
  const plane = planeFromPoints(P);
  if (!plane) return { error: tr("{name} has too few points to fit a plane.", { name: name || tr("the surface") }) };
  const rough = fit && Number.isFinite(fit.planarity) ? fit.planarity : null;
  // TASKS.csv #4209 — 'Strength: strong' for any modelled surface (a fault's own typed dip, a surface whose leave-one-out miss was 131 m): a model, at most fair
  const c = knownCandidate({ source: "surface", dip: plane.dip, dipAzimuth: plane.dipAzimuth, strength: planarStrength(rough) === "strong" ? "fair" : planarStrength(rough) });
  c.warnings = [tr("From a model, not a measurement."), ...(closed ? [closedCaution()] : [])];
  c.spread = rough == null ? null : tr("It strays {pct} % of its extent from that plane on average.", { pct: Math.round(rough * 100) });
  c.reason = tr("The best-fit plane of {name}.", { name: name || tr("the surface") });
  return c;
}
function knownCandidate({ source, dip, dipAzimuth, strength = null }) {
  const c = { id: "typed", source, dip, dipAzimuth, strength, agreesWith: [], warnings: [] };
  c.words = describeCandidate(c);
  c.numbers = candidateNumbers(c);
  if (dip < FLAT_DIP) c.note = tr("It lies flat (a tilt under {d}°) and gives no direction along the ground.", { d: FLAT_DIP });
  return c;
}
