// TASKS.csv #4031 (guided modelling row 1, design docs/ideas/guided-modelling-design.md) — what the project holds, read once for the guide's seven
// steps: counts and the few judgments each step's line and question need (the layers' order, the cover, a rock that cuts the others, the drill
// spacing). Pure: no React, no three.js, no desurvey, no sidecar, no network, no Data QC. One pass over each table it reads (a test counts the row
// reads on a 200,000-row log), memoized on the store's references: the card asks again on every render and gets the same object back until the
// project changes. The per-hole runs are built here and handed to autoUnits (stackOrder / suggestCover / suggestBody), which would each read the
// log again otherwise.
import { stackOrder, suggestCover, suggestBody, holeRuns, AGREE_MIN, INSIDE_MAX } from "../auto/autoUnits.js"; // holeRuns: #5110
import { siteSpacing, depthSites } from "../auto/autoCommon.js";
import { QUICK_RESOLUTION } from "../auto/autoSurface.js";
import { axisResolution, blockCellsM } from "../modelResolution.js";
import { holeClusters } from "../holeClusters.js";
import { holesOrderPlan } from "../holesOrder.js";
import { DEFAULT_MIN_PCT, leftOutWhy, shareKeeps } from "../stackAddAll.js"; // shareKeeps: #5203 — Add all's rule, 3+ holes kept
import { GEMPY_MAX_SURFACES } from "../gempyLimits.js";
import { leftOutNames } from "../modellingCodes.js";
import { roleForLithology, faultLikeName } from "../layers.js";
import { isFaultCode, mappedFaultFeatures, drawnFaultLines } from "../faultInventory.js";

// the roles the Veins card takes from the lithology log (guidedTools.js veinChoices: BODY_ROLES less breccia) and its vein-set bar
const VEIN_ROLES = new Set(["dyke", "vein", "intrusion", "cross-cutting"]);
export const SET_PER_HOLE = 3;
export const MIN_HOLES = 3; // autoSurface: a surface needs contacts in three or more holes
export const BROAD_HOLES = 6; // autoSurface: under six, "a broad guess"

const fin = (v) => typeof v === "number" && Number.isFinite(v);
const arr = (v) => (Array.isArray(v) ? v : []);

// the store's references the facts depend on (the memo's key)
const KEYS = ["collars", "survey", "layers", "assays", "assayElements", "mapLayers", "terrain", "sections", "explicitSurfaces", "generatedSurfaces", "stratStack", "modellingCodes", "lithoGroups", "surfaceStructures", "voxelModels", "rasters"];
let memo = null;

export function guideFacts(store) {
  const s = store || {};
  if (memo && KEYS.every((k) => memo.refs[k] === s[k])) return memo.facts;
  const facts = readFacts(s);
  memo = { refs: Object.fromEntries(KEYS.map((k) => [k, s[k]])), facts };
  return facts;
}
export const clearGuideFacts = () => { memo = null; }; // tests

function readFacts(s) {
  const layers = s.layers || {}, mc = s.modellingCodes || null, groups = arr(s.lithoGroups);
  const stack = s.stratStack || {}, stackUnits = arr(stack.units);
  const mcByName = new Map(arr(mc?.codes).map((c) => [c.name, c]));
  const roleCache = new Map();
  const roleOf = (v) => { let r = roleCache.get(v); if (r === undefined) { r = mcByName.get(v)?.role || roleForLithology(v); roleCache.set(v, r); } return r; };
  const groupOfCode = new Map();
  for (const g of groups) for (const c of arr(g.codes)) if (!groupOfCode.has(c)) groupOfCode.set(c, g);
  const assign = mc?.assign && Object.keys(mc.assign).length ? mc.assign : null;

  // ---- collars: positions, depths
  const collars = arr(s.collars);
  let holes = 0, positioned = 0;
  const pts = [], holeRows = []; // pts { hole_id, x, y }: holeClusters takes these; holeRows add the length and attitude, for the spacing at depth (#4037)
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, zTop = -Infinity, zBot = Infinity;
  for (const c of collars) {
    if (!c || c.hole_id == null || c.hole_id === "") continue;
    holes++;
    const x = Number(c.x), y = Number(c.y), z = Number(c.z), len = Number(c.length);
    if (!fin(x) || !fin(y)) continue;
    positioned++; pts.push({ hole_id: c.hole_id, x, y }); holeRows.push({ hole_id: c.hole_id, x, y, length: len, azimuth: c.azimuth, dip: c.dip });
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    if (fin(z)) { if (z > zTop) zTop = z; if (fin(len) && len > 0 && z - len < zBot) zBot = z - len; }
  }

  // ---- the lithology log: ONE pass (runs per hole, metres per code, the stack's first depths, vein codes, fault codes)
  const rows = arr(layers.litho);
  const byHole = new Map(), metres = new Map(), stackKeys = new Set(stackUnits), firstAt = stackUnits.length >= 2 ? new Map() : null;
  const veinLitho = new Map();
  let lithoRows = 0, loggedFault = 0, metresAll = 0;
  const firstSet = (h, key, d) => { let m = firstAt.get(h); if (!m) { m = new Map(); firstAt.set(h, m); } const p = m.get(key); if (p === undefined || d < p) m.set(key, d); };
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (!r) continue;
    const h = r.hole_id, v = r.value, f = Number(r.from), tRaw = r.to, t = Number(tRaw);
    lithoRows++;
    if (v == null || v === "" || !fin(f)) continue;
    const code = String(v), to = fin(t) ? t : f;
    let list = byHole.get(h); if (!list) { list = []; byHole.set(h, list); }
    list.push({ unit: code, from: f, to });
    if (to > f) { const e = metres.get(code) || { metres: 0, holes: new Set() }; e.metres += to - f; e.holes.add(h); metres.set(code, e); metresAll += to - f; }
    if (tRaw != null && isFaultCode(code)) loggedFault++;
    const role = roleOf(code);
    if (VEIN_ROLES.has(role)) { const k = `litho:${code}`, e = veinLitho.get(k) || { holes: new Set(), rows: 0 }; e.holes.add(h); e.rows++; veinLitho.set(k, e); }
    if (firstAt) {
      if (stackKeys.has(code)) firstSet(h, code, f);
      const g = groupOfCode.get(code);
      if (g && stackKeys.has(`group:${g.id}`)) firstSet(h, `group:${g.id}`, f);
      if (mc) {
        const eff = (assign && assign[`${h}|${f.toFixed(3)}|${to.toFixed(3)}`]) || g?.name || code;
        if (stackKeys.has(`mcode:${eff}`)) firstSet(h, `mcode:${eff}`, f);
      }
    }
  }
  // runs, top down, one unit per run. TASKS.csv #5110 — autoUnits' own builder (holeRuns, as runsByHole; this had a copy that joined one unit's rows across
  // unlogged gaps), from the rows just read. A gap now splits a unit's run, so the counts below take a contact or a return only where the unit changes
  const runs = new Map();
  let contactHoles = 0;
  const changes = (list, k) => k > 0 && list[k - 1].unit !== list[k].unit;
  for (const [h, list] of byHole) {
    const out = holeRuns(list);
    runs.set(h, out);
    if (out.some((q, k) => changes(out, k))) contactHoles++;
  }
  const order = stackOrder(rows, runs);
  const unitInfo = new Map(order.units.map((u) => [u.unit, u]));
  const cands = order.units.filter((u) => u.holes >= MIN_HOLES).length;
  let coverStarts = 0;
  const cover = suggestCover(rows, () => "", runs);
  if (cover) for (const list of runs.values()) if (list[0]?.unit === cover.unit) coverStarts++;
  // steady: in the same order against the others in AGREE_MIN of the holes (the order test alone). A layered unit (autoUnits) must also not lie
  // inside another rock in INSIDE_MAX of its holes, which interbedded sediments do (Century's shales and siltstones, a palaeochannel's sands):
  // they still stack, so the route counts them as steady and the Strat. stack is the tool for them
  // (a rock the stack does not take, by its role, is not counted: cover and casing, faults, dykes, breccia, veins, a left-out code)
  const steady = [...order.agree].filter(([u, a]) => a >= AGREE_MIN && u !== cover?.unit && !leftOutWhy(roleOf(u))).map(([u]) => u);
  // the rocks the stack can take (in three or more holes; not the cover, not a role the stack leaves out): what 'most rocks swap' is out of
  const eligible = order.units.filter((u) => u.holes >= MIN_HOLES && u.unit !== cover?.unit && !leftOutWhy(roleOf(u.unit))).length;
  // holes where the top of a steady unit is a contact (a run of it under another run)
  const steadySet = new Set(steady);
  let steadyContactHoles = 0;
  for (const list of runs.values()) if (list.some((q, k) => changes(list, k) && steadySet.has(q.unit))) steadyContactHoles++;
  const coverRole = (u) => roleOf(u) === "overburden";
  // TASKS.csv #4036 (walk-through, WA lode gold): a code the stack leaves out by its role (core loss, casing, cover) lies inside other rocks by its nature and is no body to model
  const bodyOrder = { ...order, bodies: order.bodies.filter((u) => !leftOutWhy(roleOf(u)) || ["dyke", "vein", "breccia", "intrusion", "cross-cutting"].includes(roleOf(u))) };
  const body = bodyOrder.bodies.length ? suggestBody(rows, (u) => ["dyke", "vein", "breccia", "intrusion", "cross-cutting"].includes(roleOf(u)), bodyOrder) : null;
  const out = leftOutNames(mc);
  // what Add all ('at least 1 %' of the logged metres, #3999) would add to the stack: the codes it takes, by the same rules
  const inStack = new Set(stackUnits);
  const addable = [...metres].filter(([code, e]) => metresAll > 0 && shareKeeps(e.metres, e.holes.size, (DEFAULT_MIN_PCT / 100) * metresAll) && !inStack.has(code) && !out.has(code) && !leftOutWhy(roleOf(code))).length;
  // TASKS.csv #4037 (walk-through, WA lode gold: 15 steady in step 4, Add all 10, Rock layers 7) — ONE count, the rocks the stack takes: its units, or what Add all would add
  const takes = stackUnits.length >= 2 ? stackUnits.length : addable;
  // and the rocks that return (the run's own check, #2532, said before the run): in a hole a rock comes back after another. Over the run's bar (three
  // holes, half of those with two of the rocks) it asks twice before it solves, so the guide says so first
  const takeSet = new Set(stackUnits.length >= 2 ? stackUnits.filter((u) => !/^(group|mcode):/.test(u)) : [...metres].filter(([code, e]) => metresAll > 0 && shareKeeps(e.metres, e.holes.size, (DEFAULT_MIN_PCT / 100) * metresAll) && !out.has(code) && !leftOutWhy(roleOf(code))).map(([code]) => code));
  let retHoles = 0, retRepeating = 0;
  const retBy = new Map();
  if (takeSet.size >= 2) {
    for (const list of runs.values()) {
      const seen = new Map();
      list.forEach((q, k) => { if (q.to > q.from && takeSet.has(q.unit) && (k === 0 || changes(list, k))) seen.set(q.unit, (seen.get(q.unit) || 0) + 1); }); // the run's own count skips an interval with no length; returns after another unit only (#5110: stackRepeats)
      if (seen.size < 2) continue;
      retHoles++;
      let rep = false;
      for (const [u, c] of seen) if (c > 1) { rep = true; retBy.set(u, (retBy.get(u) || 0) + 1); }
      if (rep) retRepeating++;
    }
  }
  const returns = { holes: retHoles, repeating: retRepeating, over: retHoles >= MIN_HOLES && retRepeating >= retHoles / 2, units: [...retBy].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([unit, n]) => ({ unit, n })) };
  const thinCodes = [...metres].filter(([code, e]) => metresAll > 0 && !shareKeeps(e.metres, e.holes.size, (DEFAULT_MIN_PCT / 100) * metresAll) && !out.has(code) && !leftOutWhy(roleOf(code))).map(([code]) => code);

  // ---- the stack against the holes (#3994's plan, from the first depths gathered in the pass)
  let stackPlan = null;
  if (firstAt) {
    const firstRows = [];
    for (const [h, m] of firstAt) for (const [key, d] of m) firstRows.push({ hole_id: h, from: d, value: key });
    const p = holesOrderPlan(firstRows, stackUnits, (u) => [u]);
    stackPlan = { moves: p.moves.length, order: p.order, contradictions: p.contradictions, same: p.same }; // order: the guide's Sort by the holes (#4035)
  }

  // ---- the other tables, one pass each
  let oriented = 0, faultPicks = 0;
  const pickHoles = new Set(), faultPickHoles = new Set(), faultPickTypes = new Set();
  for (const r of arr(layers.structure)) {
    if (r?.dip == null) continue; // null: a pick with no dip (#6012)
    const dip = Number(r.dip), az = Number(r.azimuth);
    if (!fin(dip) || !fin(az)) continue;
    oriented++; pickHoles.add(r.hole_id);
    const type = `${r.value} ${r.structure_id || ""}`;
    if (faultLikeName(type)) { faultPicks++; faultPickHoles.add(r.hole_id); faultPickTypes.add(`${r.value}|${r.structure_id || ""}`); }
  }
  const veinLog = new Map();
  let veinRows = 0, altRows = 0, densityRows = 0;
  for (const [key, list] of Object.entries(layers)) {
    if (key === "litho" || key === "structure" || !Array.isArray(list)) continue;
    for (const r of list) {
      if (!r) continue;
      if (key === "vein") { veinRows++; if (r.value != null && r.value !== "") { const k = String(r.value), e = veinLog.get(k) || { holes: new Set(), rows: 0 }; e.holes.add(r.hole_id); e.rows++; veinLog.set(k, e); } }
      else if (key === "alt") altRows++;
      else if (key === "sg") densityRows++;
      if (r.from != null && r.to != null && isFaultCode(r.value)) loggedFault++;
    }
  }
  const veins = [...veinLog, ...veinLitho].map(([k, e]) => ({ key: k, holes: e.holes.size, perHole: e.rows / e.holes.size }))
    .sort((a, b) => (a.perHole > SET_PER_HOLE) - (b.perHole > SET_PER_HOLE) || b.holes - a.holes);
  const assays = arr(s.assays), assayHoles = new Set();
  for (const r of assays) if (r) assayHoles.add(r.hole_id);

  // ---- the map: the polygon layer Model from map would open on (MapModelPanel's default) and its units
  const maps = arr(s.mapLayers), polys = maps.filter((l) => l?.geomType === "polygon" && !(l.subcropOutlines || l.subcropFromCollars));
  const mapLayer = polys.find((l) => l.visible !== false) || polys[0] || null;
  let mapUnits = 0, polygons = 0;
  if (mapLayer) {
    const field = mapLayer.styleField || mapLayer.fields?.[0] || Object.keys(mapLayer.features?.[0]?.attributes || {})[0];
    const seen = new Set();
    for (const f of arr(mapLayer.features)) { polygons++; const v = f?.attributes?.[field]; if (v != null && v !== "") seen.add(String(v)); }
    mapUnits = seen.size;
  }

  // ---- drawn contacts, surfaces built
  let sectionContacts = 0, sectionFaults = 0;
  for (const sc of arr(s.sections)) for (const c of arr(sc?.contacts)) { if (c?.kind === "fault") sectionFaults++; else sectionContacts++; }
  const surfaces = arr(s.generatedSurfaces), ids = new Set();
  const strat = new Set(), veinBuilt = new Set(), byType = {};
  for (const x of surfaces) {
    if (!x) continue;
    ids.add(x.id);
    byType[x.type] = (byType[x.type] || 0) + 1;
    if (x.type === "stratigraphic_contact") strat.add(String(x.params?.surface ?? String(x.name || "").replace(/^(Top|Base) of /, "")));
    if (/^vein_/.test(x.type || "") && x.params?.target != null) veinBuilt.add(String(x.params.target));
  }
  // TASKS.csv #4037 — Model from map's fit (#3989): the overall share of the mapped ground the model has right, kept on its "where the model differs" raster; the newest
  let mapFit = null;
  for (const r of arr(s.rasters)) { const p = r?.provenance; if (p && /^Model from map: where the model/.test(String(p.tool || "")) && fin(p.overall)) mapFit = p.overall; }
  const explicit = arr(s.explicitSurfaces);
  const explicitDone = explicit.filter((d) => d?.surfaceId && ids.has(d.surfaceId)), explicitBuilt = explicitDone.length;
  const explicitUnits = new Set(explicitDone.map((d) => String(d.unit || d.name || "").trim()).filter(Boolean)); // #868: the logged unit an explicit surface is the top of
  const groupName = new Map(groups.map((g) => [`group:${g.id}`, g.name]));
  const unitName = (u) => (groupName.has(u) ? groupName.get(u) : String(u).startsWith("mcode:") ? String(u).slice(6) : String(u));
  const stackBuilt = stackUnits.filter((u) => strat.has(unitName(u)) || explicitUnits.has(unitName(u)));

  // ---- the area: the logged holes (the pane's own set: Model settings counts those) in clusters; the drill spacing at half the hole length (#4037:
  // a fan from a pad reads 3 m at the collars), and the box's cells at the quick detail
  const logged = byHole.size ? pts.filter((p) => byHole.has(p.hole_id)) : pts;
  const deep = depthSites(byHole.size ? holeRows.filter((h) => byHole.has(h.hole_id)) : holeRows, s.survey);
  for (const d of deep) { if (d.x < x0) x0 = d.x; if (d.x > x1) x1 = d.x; if (d.y < y0) y0 = d.y; if (d.y > y1) y1 = d.y; }
  const sp = logged.length >= MIN_HOLES ? siteSpacing(deep) : { sites: logged.length, spacing: null };
  const cl = logged.length >= MIN_HOLES ? holeClusters(logged) : null;
  let quickCellM = null, extent = null;
  if (sp.spacing > 0 && x1 >= x0 && zTop > -Infinity) {
    const pad = sp.spacing, bottom = zBot < Infinity ? zBot : zTop - pad;
    extent = [x0 - pad, x1 + pad, y0 - pad, y1 + pad, bottom, zTop];
    const cells = blockCellsM(extent, axisResolution(extent, QUICK_RESOLUTION));
    quickCellM = Math.max(cells[0], cells[1]);
  }

  const faults = {
    picks: faultPicks, pickTypes: faultPickTypes.size, pickHoles: faultPickHoles.size, logged: loggedFault,
    outcrop: arr(s.surfaceStructures).reduce((n, q) => n + arr(q?.rows).filter((r) => r?.cls === "fault").length, 0),
    mapped: mappedFaultFeatures(maps).length, drawn: drawnFaultLines(maps).length, sectionStrings: sectionFaults,
    surfaces: byType.fault || 0, inStack: arr(stack.faults).length,
  };
  return {
    holes, positioned,
    logged: { rows: lithoRows, holes: byHole.size, codes: metres.size, metres: metresAll },
    contacts: { holes: contactHoles, steadyHoles: steadyContactHoles },
    order: { layered: order.order, steady, bodies: order.bodies, candidates: cands, eligible, addable, takes, returns, agree: order.agree, unitInfo, agreeMin: AGREE_MIN, insideMax: INSIDE_MAX },
    cover: cover && !coverRole(cover.unit) ? { unit: cover.unit, starts: coverStarts, of: runs.size } : null,
    coverSet: cover ? coverRole(cover.unit) : false,
    body: body ? { unit: body.unit, holes: unitInfo.get(body.unit)?.holes || 0, inside: unitInfo.get(body.unit)?.inside || 0, role: roleOf(body.unit) } : null,
    thinCodes, leftOut: out.size,
    picks: { oriented, holes: pickHoles.size },
    faults, veins, veinBuilt,
    assays: { rows: assays.length, holes: assayHoles.size, elements: arr(s.assayElements).length },
    alteration: altRows, density: densityRows, veinRows,
    map: { polygons, units: mapUnits, layerId: mapLayer?.id ?? null },
    terrain: !!s.terrain,
    drawn: { sectionContacts, explicit: explicit.length, explicitBuilt },
    stack: { units: stackUnits, built: stackBuilt, relation: stack.relation || "onlap", faults: arr(stack.faults).length, over: Math.max(0, stackUnits.length - GEMPY_MAX_SURFACES), plan: stackPlan },
    fit: { map: mapFit },
    built: { strat: strat.size, faults: byType.fault || 0, veins: veinBuilt.size, explicit: byType.explicit_surface || 0, shells: byType.mineralization_envelope || 0, halos: byType.alteration_envelope || 0, bodies: (byType.unit_body || 0) + (byType.intrusion_body || 0), blocks: arr(s.voxelModels).length },
    area: { sites: sp.sites, spacing: sp.spacing, clusters: cl ? cl.clusters.map((c) => ({ n: c.n, ids: c.ids, spanM: c.spanM, cx: c.cx, cy: c.cy })) : [], gapM: cl?.gapM ?? null, quickCellM, extent },
  };
}
