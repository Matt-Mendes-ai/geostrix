// TASKS.csv #139 — FENCE / PANEL DIAGRAM GEOMETRY.
//
// The projection math behind the hole-to-hole lithology correlation panel. Lives here, not in the
// component, for the usual reason this codebase splits things that way: a best-fit line and a set of
// projected distances have checkable right answers, so they get verified in plain Node against cases
// worked out by hand BEFORE any SVG exists (see the TASKS.csv #139 notes for the numbers).
//
// THE CENTRAL HONESTY PROBLEM: HOLES ARE NEVER COLLINEAR.
// A fence diagram flattens a 3D set of holes onto a single vertical plane. That plane is a lie of
// exactly the size of each hole's perpendicular distance from it — a hole 80 m off the section line is
// drawn as though it sat on the line, and any contact correlated across it inherits that 80 m of
// horizontal error. Software that hides this is how people end up correlating units that are nowhere
// near each other in space.
//
// So this module does three things rather than one:
//   1. Chooses the panel line honestly — by TOTAL LEAST SQUARES (the principal axis of the collar
//      cloud in plan), not ordinary least squares. OLS minimises vertical (northing) residuals only,
//      which makes the fitted line depend on which way you happen to have the map turned and blows up
//      entirely for a north-south drill line (infinite slope). The principal axis is rotation-
//      invariant and always defined, which is the only sane behaviour when "the drill line" could run
//      any direction. The user can also just type an azimuth when they know the section they want.
//   2. Returns each hole's PERPENDICULAR OFFSET from that line, signed, so the UI can show it per hole
//      and flag the ones that are being distorted most. That number is the diagram's error bar.
//   3. Projects the whole desurveyed TRACE, not just the collar. An inclined hole wanders in plan as
//      it goes down, so its offset at the toe is usually not its offset at the collar; drawing it as a
//      straight vertical bar under its collar would misplace every deep contact. Each trace vertex is
//      projected independently, so a hole drilled along the section leans across the panel the way it
//      actually does in the ground.
//
// Coordinates in: real-world easting/northing/elevation (the frame collars are in). Coordinates out:
// `s` metres along the section line and `z` metres elevation — a true-scale vertical panel, so a 45°
// hole is drawn at 45°.

const EPS = 1e-12;

/**
 * Principal axis (total-least-squares line) of a set of plan-view points.
 * @param {Array<{x:number,y:number}>} pts
 * @returns {{origin:{x,y}, dir:{x,y}, azimuth:number}|null} dir is a unit vector; azimuth is the
 *   compass bearing of dir in degrees (0 = north, 90 = east), normalised to [0,180).
 */
export function bestFitLine(pts) {
  const n = pts?.length || 0;
  if (n < 2) return null;
  let mx = 0, my = 0;
  for (const p of pts) { mx += p.x; my += p.y; }
  mx /= n; my /= n;
  // Covariance of the centred cloud. The principal eigenvector of [[sxx,sxy],[sxy,syy]] is the axis
  // that minimises the sum of SQUARED PERPENDICULAR distances — which is the line a geologist means by
  // "the drill line", and unlike a y-on-x regression it does not care how the map is rotated.
  let sxx = 0, syy = 0, sxy = 0;
  for (const p of pts) { const dx = p.x - mx, dy = p.y - my; sxx += dx * dx; syy += dy * dy; sxy += dx * dy; }
  let dirx, diry;
  if (Math.abs(sxy) < EPS) {
    // Already axis-aligned: the principal axis is whichever of x/y has the larger spread. Handled
    // explicitly because the general formula below is 0/0 here.
    if (sxx >= syy) { dirx = 1; diry = 0; } else { dirx = 0; diry = 1; }
  } else {
    // Largest eigenvalue of a symmetric 2x2, then its eigenvector.
    const tr = sxx + syy, det = sxx * syy - sxy * sxy;
    const lam = tr / 2 + Math.sqrt(Math.max(0, (tr / 2) * (tr / 2) - det));
    dirx = lam - syy; diry = sxy;
    const L = Math.hypot(dirx, diry);
    if (L < EPS) { dirx = 1; diry = 0; } else { dirx /= L; diry /= L; }
  }
  const L2 = Math.hypot(dirx, diry) || 1;
  dirx /= L2; diry /= L2;
  return { origin: { x: mx, y: my }, dir: { x: dirx, y: diry }, azimuth: dirToAzimuth(dirx, diry) };
}

/** Unit direction -> compass bearing in [0,180). A section line has no "forward", so 200° and 20° are
 *  the same section and are reported identically rather than as two different answers. */
export function dirToAzimuth(dx, dy) {
  let a = (Math.atan2(dx, dy) * 180) / Math.PI; // atan2(east, north) = compass bearing
  a = ((a % 180) + 180) % 180;
  return a;
}

/** Compass bearing (degrees, 0 = north) -> unit direction in (easting, northing). */
export function azimuthToDir(azDeg) {
  const r = (azDeg * Math.PI) / 180;
  return { x: Math.sin(r), y: Math.cos(r) };
}

/**
 * Project one plan point onto the section line.
 * @returns {{s:number, offset:number}} s = signed metres along `dir` from the line origin;
 *   offset = signed perpendicular metres (positive to the LEFT of `dir`, i.e. the standard 2D cross
 *   product sign, so the sign is meaningful and consistent, not just a magnitude).
 */
export function projectToLine(p, line) {
  const dx = p.x - line.origin.x, dy = p.y - line.origin.y;
  return {
    s: dx * line.dir.x + dy * line.dir.y,
    offset: line.dir.x * dy - line.dir.y * dx,
  };
}

/**
 * Build the whole panel: every selected hole's trace projected into (s, elevation), in drill-line
 * order, plus the numbers the UI needs to be honest about the projection.
 *
 * @param traces  [{hole_id, md[], wx[], wy[], wz[]}] — real-world desurveyed traces. Taken as arrays
 *                rather than desurveyed here on purpose: ViewerModule has already built these once for
 *                the 3D scene, and re-desurveying would be both wasted work and a second place for the
 *                answer to drift from what is drawn in 3D.
 * @param opts.azimuth  fixed section bearing in degrees; omit to fit the principal axis of the collars
 * @returns {{line, holes:[{hole_id, s, offset, maxAbsOffset, pts:[{md,s,z,offset}]}], sRange, zRange}}
 */
// TASKS.csv #1552 (review #1497, Lawyers) — the panel opened on all 446 holes along a best-fit line through collars spread across the
// district, and its line could not be placed. A saved cross-section (the 3D View's, {ax, ay, bx, by, corridor}) gives the line, from
// its start (s = 0) towards its end, and its corridor picks the holes.
export function lineFromSection(sec) {
  const ax = Number(sec?.ax), ay = Number(sec?.ay), bx = Number(sec?.bx), by = Number(sec?.by);
  const L = Math.hypot(bx - ax, by - ay);
  if (![ax, ay, bx, by].every(Number.isFinite) || !(L > 0)) return null;
  const dir = { x: (bx - ax) / L, y: (by - ay) / L };
  return { origin: { x: ax, y: ay }, dir, azimuth: dirToAzimuth(dir.x, dir.y), length: L };
}
// the holes that lie mainly in the corridor: at least `share` of the trace's length within `corridor` m of the line and alongside it
// (to `corridor` m past its ends). 'Any part of the hole' took 52 of Lawyers' holes for one ±100 m section, 35 of them crossing it
// steeply and flagged as far off it; a fence draws the whole hole, so the hole should be mostly on the section.
export function holesInCorridor(traces, line, corridor, share = 0.5) {
  if (!line || !(corridor > 0)) return [];
  const out = [];
  const inside = (x, y) => { const pr = projectToLine({ x, y }, line); return Math.abs(pr.offset) <= corridor && pr.s >= -corridor && pr.s <= (line.length ?? Infinity) + corridor; };
  // TASKS.csv #5043 — the share of a segment inside: its offset and distance along the line change evenly, so each limit cuts it at one place
  const insideShare = (x0, y0, x1, y1) => {
    const a = projectToLine({ x: x0, y: y0 }, line), b = projectToLine({ x: x1, y: y1 }, line);
    let t0 = 0, t1 = 1;
    for (const [u, v, lo, hi] of [[a.offset, b.offset, -corridor, corridor], [a.s, b.s, -corridor, (line.length ?? Infinity) + corridor]]) {
      if (Math.abs(v - u) < 1e-9) { if (u < lo || u > hi) return 0; continue; }
      const p = (lo - u) / (v - u), q = (hi - u) / (v - u);
      t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q));
    }
    return Math.max(0, t1 - t0);
  };
  for (const t of traces || []) {
    if (!t?.wx?.length) continue;
    if (t.wx.length === 1) { if (inside(t.wx[0], t.wy[0])) out.push(t.hole_id); continue; }
    let tot = 0, inLen = 0;
    for (let i = 0; i < t.wx.length - 1; i++) {
      const seg = Math.hypot(t.wx[i + 1] - t.wx[i], t.wy[i + 1] - t.wy[i], t.wz[i + 1] - t.wz[i]);
      tot += seg;
      inLen += seg * insideShare(t.wx[i], t.wy[i], t.wx[i + 1], t.wy[i + 1]);
    }
    if (tot > 0 ? inLen / tot >= share : inside(t.wx[0], t.wy[0])) out.push(t.hole_id);
  }
  return out;
}
// With more than FENCE_MANY holes the panel opens on those within `limit` m of the best-fit line through all of them, not on every
// hole; the rest stay in the list to tick. -> { ids, trimmed }
export const FENCE_MANY = 40;
// TASKS.csv #2220 (review #2174, WA gold) — a project drilled in fans from a few underground sites (collars within padM of each other): the
// holes of the largest site, when most holes belong to fans of three or more. -> [hole_id] | null
export function largestSiteFan(traces, padM = 25) {
  const sites = [];
  for (const t of traces || []) {
    const x = t?.wx?.[0], y = t?.wy?.[0];
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const s = sites.find((q) => Math.hypot(q.x - x, q.y - y) <= padM);
    if (s) s.ids.push(t.hole_id); else sites.push({ x, y, ids: [t.hole_id] });
  }
  if (sites.length < 2) return null;
  const inFans = sites.filter((s) => s.ids.length >= 3).reduce((n, s) => n + s.ids.length, 0), total = sites.reduce((n, s) => n + s.ids.length, 0);
  if (inFans < 0.5 * total) return null;
  const best = sites.reduce((a, b) => (b.ids.length > a.ids.length ? b : a));
  return best.ids.length >= 3 ? best.ids : null;
}
export function initialFenceSelection(traces, limit = 100) {
  let usable = (traces || []).filter((t) => t?.wx?.length > 1);
  const all = usable.map((t) => t.hole_id);
  if (all.length <= FENCE_MANY) return { ids: all, trimmed: 0 };
  // #2220 — fans: open on the largest site's fan (a fan is one panel), not a line fitted through holes from many sites
  const fan = largestSiteFan(usable);
  if (fan) { const keep = new Set(fan); usable = usable.filter((t) => keep.has(t.hole_id)); }
  // the panel refits its line through the holes it shows, so refit through those kept until no kept hole is beyond the limit
  // (the first cut, against the line through all 446, left 9 of its 22 more than 100 m off the refitted line)
  let cur = usable;
  for (let k = 0; k < 8; k++) {
    const p = buildFencePanel(cur);
    const keep = new Set((p?.holes || []).filter((h) => h.maxAbsOffset <= limit).map((h) => h.hole_id));
    if (keep.size < 2) break;
    if (keep.size === cur.length) break;
    cur = cur.filter((t) => keep.has(t.hole_id));
  }
  const ids = cur.map((t) => t.hole_id);
  return ids.length >= 2 && ids.length < all.length ? { ids, trimmed: all.length - ids.length, ...(fan ? { site: fan.length } : {}) } : { ids: all, trimmed: 0 };
}

// TASKS.csv #2064 (review #2013, Woodjam) — 'Drop them from the panel': a fitted line (and a typed azimuth's origin, the collars' centre)
// moves when holes leave, so the farthest hole is dropped and the line refitted, one at a time, until every kept hole is within `limit` m:
// dropping every off-line hole at once against a line skewed by one far hole also dropped good ones. A saved section's line is fixed:
// it only filters. Fewer than two holes left: null, and the caller says the holes lie apart (Woodjam's three prospects 3-5 km apart
// left one proposed hole '165 m off'). -> { ids, dropped } | null
export function dropOffLineSelection(traces, limit, opts = {}) {
  const usable = (traces || []).filter((t) => t?.wx?.length > 1);
  let cur = usable;
  if (opts.line?.dir) {
    const p = buildFencePanel(cur, opts);
    const keep = new Set((p?.holes || []).filter((h) => h.maxAbsOffset <= limit).map((h) => h.hole_id));
    cur = cur.filter((t) => keep.has(t.hole_id));
  } else {
    // which hole to drop: the one whose removal leaves the refitted line closest to every remaining hole (a far stray tilts the fit,
    // so the farthest hole from the tilted line is often a good one); past LOO_MAX holes, the farthest, to stay fast
    const LOO_MAX = 60;
    const spread = (set) => { const p = buildFencePanel(set, opts); return (p?.holes || []).reduce((m, h) => Math.max(m, h.maxAbsOffset), 0); };
    while (cur.length >= 2) {
      const p = buildFencePanel(cur, opts);
      const off = (p?.holes || []).filter((h) => h.maxAbsOffset > limit);
      if (!off.length) break;
      let drop;
      if (cur.length > LOO_MAX) { // the farthest quarter of the off-line holes per refit: one at a time took 3.8 s over Woodjam's 544
        const far = new Set(off.sort((a, b) => b.maxAbsOffset - a.maxAbsOffset).slice(0, Math.max(1, Math.ceil(off.length / 4))).map((h) => h.hole_id));
        cur = cur.filter((t) => !far.has(t.hole_id)); continue;
      }
      {
        let best = Infinity;
        for (const t of cur) { const rest = cur.filter((u) => u !== t); const v = rest.length >= 2 ? spread(rest) : Infinity; if (v < best) { best = v; drop = t.hole_id; } }
      }
      if (drop == null) { cur = []; break; } // two holes still apart: nothing to keep (and no endless loop)
      cur = cur.filter((t) => t.hole_id !== drop);
    }
  }
  return cur.length >= 2 ? { ids: cur.map((t) => t.hole_id), dropped: usable.length - cur.length } : null;
}

export function buildFencePanel(traces, opts = {}) {
  const usable = (traces || []).filter((t) => t && t.wx && t.wx.length > 0);
  if (usable.length < 1) return null;
  const collars = usable.map((t) => ({ x: t.wx[0], y: t.wy[0] }));

  let line;
  if (opts.line?.dir && opts.line?.origin) {
    line = opts.line; // #1552 — a saved section's own line
  } else if (opts.azimuth != null && Number.isFinite(opts.azimuth)) {
    // A typed azimuth still needs an origin; use the collar centroid so `s` stays centred on the data
    // rather than running off to some arbitrary coordinate.
    const mx = collars.reduce((a, c) => a + c.x, 0) / collars.length;
    const my = collars.reduce((a, c) => a + c.y, 0) / collars.length;
    const dir = azimuthToDir(opts.azimuth);
    line = { origin: { x: mx, y: my }, dir, azimuth: dirToAzimuth(dir.x, dir.y) };
  } else {
    line = bestFitLine(collars);
    // One hole (or several stacked at one spot) has no principal axis. Fall back to due north rather
    // than returning null — a single-hole "fence" is a legitimate, if degenerate, thing to look at.
    // TASKS.csv #2064 (review #2013, Woodjam) — one hole: the line follows its own trace in plan (collar to end of hole), so the hole
    // lies on its section; due north left an inclined hole '165 m off' a section through its own collar
    if (!line && usable.length === 1) {
      const t = usable[0], n = t.wx.length - 1, dx = t.wx[n] - t.wx[0], dy = t.wy[n] - t.wy[0], L = Math.hypot(dx, dy);
      if (L > 1) { const dir = { x: dx / L, y: dy / L }; line = { origin: { x: t.wx[0], y: t.wy[0] }, dir, azimuth: dirToAzimuth(dir.x, dir.y) }; }
    }
    if (!line) line = { origin: { x: collars[0].x, y: collars[0].y }, dir: { x: 0, y: 1 }, azimuth: 0 };
  }

  const holes = usable.map((t) => {
    const pts = [];
    let maxAbsOffset = 0;
    for (let i = 0; i < t.wx.length; i++) {
      const pr = projectToLine({ x: t.wx[i], y: t.wy[i] }, line);
      if (Math.abs(pr.offset) > maxAbsOffset) maxAbsOffset = Math.abs(pr.offset);
      pts.push({ md: t.md ? t.md[i] : i, s: pr.s, z: t.wz[i], offset: pr.offset });
    }
    return { hole_id: t.hole_id, s: pts[0].s, offset: pts[0].offset, maxAbsOffset, pts };
  });
  // Drill-line order — the whole point of the panel is that adjacent columns are adjacent in the
  // ground, so a correlation drawn between them is a plausible one.
  holes.sort((a, b) => a.s - b.s);

  let smin = Infinity, smax = -Infinity, zmin = Infinity, zmax = -Infinity;
  for (const h of holes) for (const p of h.pts) {
    if (p.s < smin) smin = p.s; if (p.s > smax) smax = p.s;
    if (p.z < zmin) zmin = p.z; if (p.z > zmax) zmax = p.z;
  }
  return { line, holes, sRange: { min: smin, max: smax }, zRange: { min: zmin, max: zmax } };
}

/**
 * Position along a projected hole at an arbitrary downhole depth, by linear interpolation between
 * trace vertices — how a lithology interval's from/to depths become panel coordinates.
 */
export function panelPointAtDepth(hole, md) {
  const pts = hole?.pts;
  if (!pts || !pts.length) return null;
  if (md <= pts[0].md) return { s: pts[0].s, z: pts[0].z };
  const last = pts[pts.length - 1];
  if (md >= last.md) return { s: last.s, z: last.z };
  for (let i = 0; i < pts.length - 1; i++) {
    if (md >= pts[i].md && md <= pts[i + 1].md) {
      const span = pts[i + 1].md - pts[i].md, f = span <= 0 ? 0 : (md - pts[i].md) / span;
      return { s: pts[i].s + (pts[i + 1].s - pts[i].s) * f, z: pts[i].z + (pts[i + 1].z - pts[i].z) * f };
    }
  }
  return { s: last.s, z: last.z };
}

/**
 * Correlation bands: for each lithology code present in BOTH of two adjacent holes, the quadrilateral
 * joining the code's shallowest occurrence in one to its shallowest occurrence in the other.
 *
 * Deliberately conservative, and the reason is worth stating: a correlation line is an INTERPRETATION,
 * not a measurement. This draws only the simplest defensible one — same code, adjacent holes, first
 * (shallowest) occurrence in each — and leaves everything else to the geologist. It does not attempt to
 * match repeated occurrences of a unit (fault repetition, interbedding), because guessing which of
 * three BSL intervals in hole A corresponds to which of two in hole B is exactly the judgement call
 * this tool has no business making silently.
 *
 * @param a,b  adjacent projected holes (from buildFencePanel), in drill-line order
 * @param byHole  {hole_id: [{value, from, to}]} lithology intervals
 */
export function correlationBands(a, b, byHole) {
  const ra = (byHole[a.hole_id] || []), rb = (byHole[b.hole_id] || []);
  const firstOf = (rows) => {
    const m = new Map();
    for (const r of rows) {
      const k = String(r.value ?? "").trim();
      if (!k) continue;
      if (!m.has(k) || r.from < m.get(k).from) m.set(k, r);
    }
    return m;
  };
  const ma = firstOf(ra), mb = firstOf(rb);
  const out = [];
  ma.forEach((ia, code) => {
    const ib = mb.get(code);
    if (!ib) return;
    const aTop = panelPointAtDepth(a, ia.from), aBot = panelPointAtDepth(a, ia.to);
    const bTop = panelPointAtDepth(b, ib.from), bBot = panelPointAtDepth(b, ib.to);
    if (!aTop || !bTop || !aBot || !bBot) return;
    out.push({ code, aTop, aBot, bTop, bBot });
  });
  return out;
}

// TASKS.csv #1375 (review #1352, Silvertip) — fan holes share a collar, so their labels printed on top of each other (three PAD34 labels at
// 710-711, 222-224). points: [{ id, x, y }] in screen px -> { id: slot }: labels within dx horizontally and dy vertically of one already
// placed go one slot higher (the caller lifts each slot by a label's height), in the order given.
// TASKS.csv #2327 / #2426 — at most FENCE_LABEL_SLOTS labels per stack are drawn (the rest keep their name on the collar's hover): 55
// stacked labels lifted the top of the panel by about 1,000 px, so the RL axis read 500-2,500 m for holes at RL 250-347
export const FENCE_LABEL_SLOTS = 3;
// TASKS.csv #5861 — how many names that rule leaves out, for the chip over the panel
export const hiddenNameCount = (slots) => Object.values(slots || {}).filter((s) => s >= FENCE_LABEL_SLOTS).length;
// the same names for the exported file, which has no hover: left to right, the order of the panel's holes
export const hiddenNames = (slots, holes) => (holes || []).filter((h) => (slots?.[h.hole_id] || 0) >= FENCE_LABEL_SLOTS).map((h) => h.hole_id);
// TASKS.csv #2426 — the vertical exaggeration that makes a long shallow section readable: the length-to-depth ratio over about 3 (a
// panel 3 × wider than tall), rounded down to an offered step; 1 when the section is already deep enough. -> one of FENCE_VE
export const FENCE_VE = [1, 1.5, 2, 3, 5, 10, 20, 50];
export function suggestFenceVe(sRange, zRange) {
  const len = (sRange?.max ?? 0) - (sRange?.min ?? 0), depth = (zRange?.max ?? 0) - (zRange?.min ?? 0);
  if (!(len > 0) || !(depth > 0)) return 1;
  const want = len / depth / 3;
  let best = 1;
  for (const v of FENCE_VE) if (v <= want) best = v;
  return best;
}
export function stackCollarLabels(points, { dx = 40, dy = 12 } = {}) {
  const slots = {}, placed = [];
  for (const p of points) {
    const near = placed.filter((q) => Math.abs(q.x - p.x) < dx && Math.abs(q.y - p.y) < dy);
    const used = new Set(near.map((q) => slots[q.id]));
    let s = 0; while (used.has(s)) s++;
    slots[p.id] = s; placed.push(p);
  }
  return slots;
}
