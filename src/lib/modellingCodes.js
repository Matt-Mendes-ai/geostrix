// TASKS.csv #599 — modelling codes: what each logged interval IS for modelling, separate from what it was
// logged as. Matt: "assign a modelling code for each unit, keeping in mind there could be alternations of
// flows eg dacite and andesite alternating numerous times ... click on the unit in the modelling tab and
// connect to other unit in another drill hole". By default an interval's code is its logged code (or its
// #176 lithology group), so a project without overrides models exactly as before; the geologist overrides
// intervals (DAC -> DAC1 / DAC2 ...) and correlates them between holes.
// Contacts are taken where the code CHANGES down-hole, and only where the unit above is a real younger
// stratigraphic unit: the base of an intrusion, the foot of casing / overburden, a hole start or an unlogged
// gap are never "the top of X" (#495), and roles come from the code list, not from four hard-coded sample
// codes (#496). Pure (no three.js / React), tested in test/modellingCodes.test.mjs.
//
// The stored value (project field `modellingCodes`):
//   { codes:  [{ name, color, role, order }]   // order: smaller = younger (higher in the pile)
//     assign: { [rowKey]: codeName }            // per-interval overrides only
//     ties:   [{ a: rowKey, b: rowKey }] }      // drawn correlations between holes (display)

export const EMPTY_MODELLING_CODES = { codes: [], assign: {}, ties: [] };
export const CODE_ROLES = ["stratigraphic", "intrusion", "cross-cutting", "overburden", "ignore"];
// a unit with one of these roles directly above does NOT make the interval below it a stratigraphic top. TASKS.csv #1684 (review
// #1645, Copley) — overburden is the exception the callers choose: the contact under it is an erosional surface, the BASE of
// overburden, which is what the stack's unit directly below the overburden takes as its top (`underOverburden`), and what
// overburdenBases() lists for the overburden unit itself; on its own a unit's top is still not taken there (#495).
const NOT_A_TOP_ABOVE = new Set(["intrusion", "cross-cutting", "overburden", "ignore"]);
const EPS = 1e-3;

// An interval's identity: hole + depths (millimetre rounding), NOT its logged code, so an override
// survives a corrected lithology code.
export const rowKey = (r) => `${r.hole_id}|${Number(r.from).toFixed(3)}|${Number(r.to).toFixed(3)}`;

export function effectiveCode(row, mc, groupOf) {
  const o = mc?.assign?.[rowKey(row)];
  if (o) return o;
  const g = groupOf ? groupOf(row.value) : null;
  return g || String(row.value ?? "").trim();
}
// TASKS.csv #3148 — effectiveCode for many rows: the row key (two toFixed and a string per row) only when there are overrides, and the
// code of each logged value once. On WA iron's 150,456 strand rows codedRuns took 1.7 s and codesInUse 0.46 s, most of it the keys of an
// empty `assign`. -> (row) => code, the same as effectiveCode(row, mc, groupOf)
export function codeResolver(mc, groupOf) {
  const assign = mc?.assign, hasAssign = !!assign && Object.keys(assign).length > 0;
  const byValue = new Map();
  return (row) => {
    if (hasAssign) { const o = assign[rowKey(row)]; if (o) return o; }
    const v = row.value;
    let c = byValue.get(v);
    if (c === undefined) { const g = groupOf ? groupOf(v) : null; c = g || String(v ?? "").trim(); byValue.set(v, c); }
    return c;
  };
}

// TASKS.csv #810 — does a row belong to a raw-code or group target (codes, named unitName)? Only an explicit override
// in `assign` changes the answer: re-coded INTO the unit it does, re-coded AWAY it does not; the default group
// mapping of effectiveCode is deliberately NOT applied (a group target already lists its member codes).
export function inTargetUnit(row, codes, unitName, assign) {
  const ov = assign?.[rowKey(row)];
  return ov ? (ov === unitName || codes.has(ov)) : codes.has(row.value);
}

export function codeInfo(mc, name, defaultRole = () => "stratigraphic") {
  const c = (mc?.codes || []).find((x) => x.name === name);
  return { name, role: c?.role || defaultRole(name), order: Number.isFinite(c?.order) ? c.order : null, color: c?.color || null, leftOut: !!c?.leftOut /* #4026 */ };
}

// TASKS.csv #6115 — is a unit (a logged code, a litho group { name, codes } or a modelling code { kind: "mcode", name }) the cover? The role set under Modelling codes,
// by the group's name for a group or a grouped code: the reading the contacts use (startsBelowOverburden)
export function isCoverUnit(target, mc, groupOf, defaultRole) {
  const name = target && typeof target === "object" ? target.name : (target && groupOf?.(target)) || target;
  return !!name && codeInfo(mc, name, defaultRole).role === "overburden";
}
// TASKS.csv #6144 — the role a list shows for that unit: `role` (read from its name or its codes), except where the rule above says otherwise about cover
export function shownRole(role, target, mc, groupOf, defaultRole) {
  if (isCoverUnit(target, mc, groupOf, defaultRole)) return "overburden";
  return role === "overburden" ? codeInfo(mc, target && typeof target === "object" ? target.name : groupOf?.(target) || target, defaultRole).role : role;
}

// Per hole, top-down runs of one code: touching rows with the same effective code merge (row splits are
// not contacts, #354). A run records whether something touches it from above (`above`: the run above, or
// null at a hole start or below an unlogged gap).
export function codedRuns(lithoRows, mc, groupOf) {
  const byHole = new Map(), codeOf = codeResolver(mc, groupOf); // #3148
  for (const r of lithoRows || []) {
    if (r == null || r.hole_id == null) continue;
    const f = Number(r.from), t = Number(r.to);
    if (!Number.isFinite(f) || !Number.isFinite(t) || !(t > f)) continue;
    let list = byHole.get(r.hole_id);
    if (!list) byHole.set(r.hole_id, (list = []));
    list.push({ r, f, t });
  }
  const runs = [];
  byHole.forEach((items, hole_id) => {
    items.sort((a, b) => a.f - b.f);
    let cur = null;
    items.forEach(({ r, f: from, t: to }) => {
      const code = codeOf(r);
      if (cur && cur.code === code && Math.abs(from - cur.to) < EPS) { cur.to = Math.max(cur.to, to); cur.rows.push(r); return; }
      const touching = cur && Math.abs(from - cur.to) < EPS;
      const run = { hole_id, code, from, to, rows: [r], above: touching ? cur : null, holeStart: !cur };
      runs.push(run);
      cur = run;
    });
  });
  return runs;
}

// TASKS.csv #1367 — for a raw code or a lithology group: does this interval start right under rows that are never a younger unit
// (a fault, breccia, vein, dyke, no recovery, casing)? Then its start is not a top, as topsForCode decides for a modelling code.
// aboveValues: the logged codes that end where it starts (down-hole) or start where it ends (up-hole). Roles: the code's own
// in Modelling codes (by its group's name when grouped), else defaultRole(name).
export function startsBelowNonUnit(aboveValues, mc, groupOf, defaultRole, { underOverburden = false } = {}) {
  if (!aboveValues?.length) return false;
  return aboveValues.every((v) => {
    const role = codeInfo(mc, (groupOf && groupOf(v)) || String(v ?? "").trim(), defaultRole).role;
    return role === "overburden" ? !underOverburden : NOT_A_TOP_ABOVE.has(role);
  });
}
// TASKS.csv #1684 — does the interval start right under overburden only (its start is the base of overburden)?
export function startsBelowOverburden(aboveValues, mc, groupOf, defaultRole) {
  if (!aboveValues?.length) return false;
  return aboveValues.every((v) => codeInfo(mc, (groupOf && groupOf(v)) || String(v ?? "").trim(), defaultRole).role === "overburden");
}

// TASKS.csv #1684 — the BASES of overburden: where an overburden-role run ends and a logged run begins right below it, whatever
// that unit is (the one contact every hole shares: an erosional surface). `match`: the overburden code's name, a predicate on
// a run, or nothing (every run whose role is overburden). A run that ends at the hole end or above an unlogged gap has no base
// there (skipped.holeEnd); overburden directly on another overburden code continues it.
// -> { bases: [{ hole_id, md, above, below, row (the first row below), ovbRow (the last overburden row) }], skipped: { holeEnd } }
export function overburdenBases(runs, mc, defaultRole, match = null) {
  const isOvb = typeof match === "function" ? match : match ? (r) => r.code === match : (r) => codeInfo(mc, r.code, defaultRole).role === "overburden";
  const belowOf = new Map();
  runs.forEach((r) => { if (r.above) belowOf.set(r.above, r); });
  const bases = [], skipped = { holeEnd: 0 };
  runs.forEach((run) => {
    if (!isOvb(run)) return;
    const b = belowOf.get(run);
    if (!b) { skipped.holeEnd++; return; }
    if (codeInfo(mc, b.code, defaultRole).role === "overburden") return;
    bases.push({ hole_id: run.hole_id, md: run.to, above: run.code, below: b.code, row: b.rows[0], ovbRow: run.rows[run.rows.length - 1] });
  });
  return { bases, skipped };
}

// TASKS.csv #3997 — is this code the cover? On Century, LMST starts 31 of the 34 logged holes at the collar: its top there is the ground,
// never a contact (#2527), so its own top keeps one stray pick and the surface from it is a slab off to one side; the Implicit surface,
// the stack and a body all failed on it. A code that starts at least half the holes, and at least half of the holes that cut it (three or
// more), is the cover; what it rests on (`onto`, most first) says whether its base is an eroding surface over several rocks.
// -> { starts, holes, cut (holes that cut it), onto: [code], cover }
export function collarCover(runs, code) {
  const holes = new Set(), cut = new Set(), belowOf = new Map(), ontoN = new Map();
  let starts = 0;
  for (const r of runs) { holes.add(r.hole_id); if (r.above) belowOf.set(r.above, r); }
  for (const r of runs) {
    if (r.code !== code) continue;
    cut.add(r.hole_id);
    if (r.holeStart) starts++;
    const b = belowOf.get(r);
    if (b && b.code !== code) ontoN.set(b.code, (ontoN.get(b.code) || 0) + 1);
  }
  const onto = [...ontoN].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]))).map(([c]) => c);
  return { starts, holes: holes.size, cut: cut.size, onto, cover: starts >= 3 && 2 * starts >= holes.size && 2 * starts >= cut.size };
}

// The tops ("Top of <code>" interface points) of one code, and why the other starts were not used. #1684: a start directly
// under overburden is counted apart (skipped.underOverburden), and is a top when `underOverburden` is on.
export function topsForCode(runs, code, mc, defaultRole, { underOverburden = false } = {}) {
  const me = codeInfo(mc, code, defaultRole);
  const tops = [];
  const skipped = { holeStart: 0, gap: 0, belowRole: 0, olderAbove: 0, underOverburden: 0 };
  runs.forEach((run) => {
    if (run.code !== code) return;
    if (run.holeStart) { skipped.holeStart++; return; }
    if (!run.above) { skipped.gap++; return; }
    const above = codeInfo(mc, run.above.code, defaultRole);
    if (above.role === "overburden") { if (!underOverburden) { skipped.underOverburden++; return; } }
    else if (NOT_A_TOP_ABOVE.has(above.role)) { skipped.belowRole++; return; }
    // both placed in the pile and the one above is OLDER: overturned, faulted repeat, or an up-hole
    if (me.order != null && above.order != null && above.order > me.order) { skipped.olderAbove++; return; }
    tops.push(run);
  });
  return { tops, skipped };
}

// TASKS.csv #5854 — the BASES of one code, found on their own (they came from the list of logged tops, so a hole that starts in the unit gave
// none). topsForCode's rules turned over: what lies right under must be a logged unit of the pile, not an intrusion, a cross-cutting unit, core
// loss or overburden, nor a younger unit. Each hole gives its shallowest base; a hole with none is counted once, by why its deepest run has none.
// -> { bases: [{ hole_id, md, above: code, below }], leftOut: { holeEnd, gap, belowRole, younger } } (holes)
export function basesForCode(runs, code, mc, defaultRole) {
  const me = codeInfo(mc, code, defaultRole), under = new Map(), next = new Map();
  let prev = null;
  for (const r of runs) { if (r.above) under.set(r.above, r); if (prev && prev.hole_id === r.hole_id) next.set(prev, r); prev = r; } // runs come hole by hole, down each hole
  const bases = new Map(), why = new Map();
  for (const run of runs) {
    if (run.code !== code || bases.has(run.hole_id)) continue;
    const b = under.get(run), info = b && codeInfo(mc, b.code, defaultRole);
    const no = !b ? (next.has(run) ? "gap" : "holeEnd") : NOT_A_TOP_ABOVE.has(info.role) ? "belowRole" : me.order != null && info.order != null && info.order < me.order ? "younger" : null;
    if (no) why.set(run.hole_id, no); else bases.set(run.hole_id, { hole_id: run.hole_id, md: run.to, above: code, below: b.code });
  }
  const leftOut = { holeEnd: 0, gap: 0, belowRole: 0, younger: 0 };
  why.forEach((k, h) => { if (!bases.has(h)) leftOut[k]++; });
  return { bases: [...bases.values()], leftOut };
}

// TASKS.csv #5239 — a folded pile: where a hole crosses an overturned limb or a fold repeat, a younger unit is logged under an older
// one. That contact is the interface between the two, the same surface as their normal contact, so it is a pick of the OLDER unit's
// top, not of the younger one's. pileRank(names, youngest first) gives each unit its place; a code outside the pile has none.
export function pileRank(names) {
  const at = new Map((names || []).map((n, i) => [n, i]));
  return (c) => (at.has(c) ? at.get(c) : null);
}

// The runs of `code` that start right under an OLDER unit of the pile: not tops of `code` (they are picks of the older unit's top).
export function runsUnderOlder(runs, code, rankOf) {
  const me = rankOf(code);
  if (me == null) return [];
  return runs.filter((run) => run.code === code && run.above && run.above.code !== code && rankOf(run.above.code) != null && rankOf(run.above.code) > me);
}

// The runs of a YOUNGER unit of the pile right under `code`: each start is a pick of the top of `code`. isLayer (optional) leaves out a
// code that is not a layer of the pile (an intrusion, a fault).
export function invertedTops(runs, code, rankOf, { isLayer = null } = {}) {
  const me = rankOf(code);
  if (me == null) return [];
  return runs.filter((run) => run.above && run.above.code === code && run.code !== code && rankOf(run.code) != null && rankOf(run.code) < me && (!isLayer || isLayer(run.code)));
}

// Optional starting point for alternating sequences: within each hole, top-down, every run of a chosen
// base code gets base + n (DAC1, DAC2 ...). Only the intervals of `baseCodes` are touched; the numbering
// is per hole, so a flow that pinches out makes the numbers disagree between holes — which is what the
// geologist then fixes by connecting intervals. Returns a NEW assign map.
export function autoNumber(lithoRows, baseCodes, mc, groupOf) {
  const want = new Set(baseCodes);
  const assign = { ...(mc?.assign || {}) };
  const plain = { ...(mc || EMPTY_MODELLING_CODES), assign: {} }; // number from the logged / grouped code
  const counters = new Map(); // `${hole}|${base}` -> n
  codedRuns(lithoRows, plain, groupOf).forEach((run) => {
    if (!want.has(run.code)) return;
    const k = `${run.hole_id}|${run.code}`;
    const n = (counters.get(k) || 0) + 1;
    counters.set(k, n);
    run.rows.forEach((r) => { assign[rowKey(r)] = `${run.code}${n}`; });
  });
  return assign;
}

// TASKS.csv #2532 (review #2486) — numbered children take their base code's role: P set cross-cutting, auto-numbered P1 ... P32 came out
// 'stratigraphic' (their names' guess). For each code the assign map now holds, made from a base code with a role set (base + digits), the
// child gets that role unless it has one of its own. -> the new codes list
export function inheritNumberedRoles(mc, assign, baseCodes) {
  const codes = [...(mc?.codes || [])];
  const roleOf = new Map(codes.filter((c) => c.role).map((c) => [c.name, c.role]));
  const names = new Set(Object.values(assign || {}));
  for (const base of baseCodes || []) {
    const role = roleOf.get(base);
    if (!role) continue;
    const b = String(base);
    for (const n of names) {
      if (!(n.length > b.length && n.startsWith(b) && /^[0-9]+$/.test(n.slice(b.length)))) continue; // base + digits
      const at = codes.findIndex((c) => c.name === n);
      if (at < 0) codes.push({ name: n, role });
      else if (!codes[at].role) codes[at] = { ...codes[at], role };
    }
  }
  return codes;
}

// Connect interval B (another hole) to interval A: B — and the touching rows of B's run — take A's code, and
// the pair is kept as a tie for drawing. Returns the new value.
export function connectIntervals(mc, rowA, rowB, lithoRows, groupOf) {
  const base = mc || EMPTY_MODELLING_CODES;
  const code = effectiveCode(rowA, base, groupOf);
  const run = codedRuns((lithoRows || []).filter((r) => r.hole_id === rowB.hole_id), base, groupOf)
    .find((x) => x.rows.some((r) => rowKey(r) === rowKey(rowB)));
  const assign = { ...base.assign };
  (run ? run.rows : [rowB]).forEach((r) => { assign[rowKey(r)] = code; });
  const ties = (base.ties || []).filter((t) => !(t.a === rowKey(rowA) && t.b === rowKey(rowB)) && !(t.b === rowKey(rowA) && t.a === rowKey(rowB)));
  ties.push({ a: rowKey(rowA), b: rowKey(rowB) });
  const codes = (base.codes || []).some((c) => c.name === code) ? base.codes : [...(base.codes || []), { name: code }];
  return { ...base, assign, ties, codes };
}

// A stack's own top-to-bottom order as the pile order, for the codes the code list hasn't placed. Every
// other entry of the code list (roles, colours, explicit orders) is kept as it is.
export function withPileOrder(mc, names) {
  const base = mc || EMPTY_MODELLING_CODES;
  if (!names?.length) return base;
  const list = (base.codes || []).map((c) => (names.includes(c.name) && !Number.isFinite(c.order) ? { ...c, order: 1000 + names.indexOf(c.name) } : c));
  names.forEach((n, i) => { if (!list.some((c) => c.name === n)) list.push({ name: n, order: 1000 + i }); });
  return { ...base, codes: list };
}

// Every code in use (effective codes of the rows), in pile order then name.
export function codesInUse(lithoRows, mc, groupOf, defaultRole) {
  const names = new Set();
  const codeOf = codeResolver(mc, groupOf); // #3148
  for (const r of lithoRows || []) { const c = codeOf(r); if (c) names.add(c); }
  return [...names].map((n) => codeInfo(mc, n, defaultRole))
    .sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity) || a.name.localeCompare(b.name, undefined, { numeric: true }));
}

// TASKS.csv #4023 (Matt, WA bedded iron, v0.2.8) — delete modelling codes. A code is made by re-coding intervals (auto-number DAC -> DAC1, connecting, the box,
// the code list): the intervals' own overrides are all there is to delete. The imported data are never touched, so a deleted code's intervals go back to their
// logged code (or its lithology group), exactly as 'Back to the logged code' does; a code that only the log has (no override) has nothing to delete.
// -> Map(code -> the number of intervals re-coded to it)
export function codeOverrides(mc) {
  const m = new Map();
  for (const c of Object.values(mc?.assign || {})) if (c) m.set(c, (m.get(c) || 0) + 1);
  return m;
}
// names: the codes to delete; logged: the codes the log itself holds (their colour / role / order entry stays, they are still there afterwards).
// -> { mc, intervals, codes }: the new value (overrides to these codes dropped, their code-list entries dropped unless logged, correlation ties to a dropped
// interval dropped), how many intervals went back, how many of the names had any
export function deleteCodes(mc, names, { logged = null } = {}) {
  const base = mc || EMPTY_MODELLING_CODES, gone = new Set(names || []), keep = logged || new Set();
  const assign = {}, dropped = new Set(), hit = new Set();
  for (const [k, c] of Object.entries(base.assign || {})) { if (gone.has(c)) { dropped.add(k); hit.add(c); } else assign[k] = c; }
  const codes = (base.codes || []).filter((c) => !gone.has(c.name) || keep.has(c.name));
  const ties = (base.ties || []).filter((t) => !dropped.has(t.a) && !dropped.has(t.b));
  return { mc: { ...base, assign, codes, ties }, intervals: dropped.size, codes: hit.size };
}

// TASKS.csv #4026 (Matt, 2026-11-22: 'sure') — 'Leave out of the model' per code, a logged code too (the log is never changed): the entry of the code list says
// `leftOut: true`, saved with the modelling codes (an Undo field). Everything is in by default. A left-out code is read by the modelling tools as if its intervals
// were not logged (a gap: no unit below it gets a top there); the logs, legend and data table keep every interval.
export const leftOutNames = (mc) => new Set((mc?.codes || []).filter((c) => c.leftOut).map((c) => c.name));

// the code list with `leftOut` set (on) or cleared (off) for these codes; an entry that held nothing else is removed again, so a code only ever left out and put back
// does not become a 'modelling code' of its own
export function setLeftOut(mc, names, on) {
  const base = mc || EMPTY_MODELLING_CODES, list = [...(base.codes || [])];
  for (const name of names || []) {
    const at = list.findIndex((c) => c.name === name);
    if (on) { if (at < 0) list.push({ name, leftOut: true }); else list[at] = { ...list[at], leftOut: true }; }
    else if (at >= 0) { const { leftOut, ...rest } = list[at]; if (Object.keys(rest).length > 1) list[at] = rest; else list.splice(at, 1); }
  }
  return { ...base, codes: list };
}

// the rows the modelling tools read: those whose code (override, group or logged value) is not left out; the same array when nothing is left out
export function withoutLeftOut(rows, mc, groupOf) {
  const out = leftOutNames(mc);
  if (!out.size || !rows?.length) return rows;
  const codeOf = codeResolver(mc, groupOf);
  return rows.filter((r) => !out.has(codeOf(r)));
}
// the layers with the Lithology rows as the modelling tools read them; the same object when nothing is left out
export function leftOutLayers(layers, mc, groupOf) {
  if (!layers?.litho) return layers;
  const litho = withoutLeftOut(layers.litho, mc, groupOf);
  return litho === layers.litho ? layers : { ...layers, litho };
}
// the left-out codes that are in these rows, in order (what a picker says it left out)
export function leftOutIn(rows, mc, groupOf) {
  const out = leftOutNames(mc);
  if (!out.size) return [];
  const codeOf = codeResolver(mc, groupOf), seen = new Set();
  for (const r of rows || []) { const c = codeOf(r); if (out.has(c)) seen.add(c); }
  return [...seen].sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
}
// is this unit (a raw code or a group's name) left out
export const isLeftOutUnit = (mc, groupOf, name) => { const out = leftOutNames(mc); return out.has(name) || (!!groupOf && out.has(groupOf(name))); };
