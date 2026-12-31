// TASKS.csv #1309 — conformable packages separated by unconformities. A stack was either one shared field (nothing can truncate) or
// one field per surface (nothing stays parallel). Real maps need both: on the #1306 benchmark, the worst miss on held-back contacts
// of a folded map with an unconformity was 330 m as a stack and 63 m in packages.
// GeoStrix surfaces are unit TOPS, youngest first, and a break means "an unconformity below this unit" (at index b, an index into
// the units youngest first). So the top of the next unit, b + 1, IS the unconformity: it belongs to the upper package, whose field
// it follows, and takes every contact that crosses the break, whichever older unit lies under it there. The next package starts
// with the top of unit b + 2. Pure: no three.js, no React.

// TASKS.csv #6109 — where each marked unconformity of a stack falls among the surfaces the run has. A mark is kept by the unit above it, and that unit may have no
// surface: overburden, the unit right under the cover, one left out. The unconformity is then the top of the first unit below it that has one (break -1: the first
// surface of all, a package of its own). It was dropped without a word when nothing above it had a surface, or when the unit was left out of the model.
// units: the stack's keys, youngest first; marks: the marked keys; of: key -> its spec; n: how many specs (in the stack's order)
// -> { at: Set of breaks for surfacePackages; under: units marked with no surface below them; same: [{ units, top }] marks that meet in one surface (top: its
//      index); bare: [[unit, k]] the units without a surface, each as the surface k it lies with: over a mark the last one above it (-1: none), else the next one
//      below. A contact under one of them that crosses a mark lies on the unconformity, as under any other unit }
export function placeBreaks({ units, marks, of, n }) {
  const at = new Set(), under = [], by = new Map(), bare = [];
  let k = -1, from = 0; // from: the first of bare since the last surface or mark
  for (const u of units) {
    if (of.has(u)) { k++; from = bare.length; } else bare.push([u, k + 1]);
    if (!marks?.includes(u)) continue;
    if (k >= n - 1) { if (n) under.push(u); continue; }
    for (; from < bare.length; from++) bare[from][1] = k;
    at.add(k); by.set(k, [...(by.get(k) || []), u]);
  }
  return { at, under, same: [...by].filter(([, us]) => us.length > 1).map(([b, us]) => ({ units: us, top: b + 1 })), bare };
}

// The package of each of n surfaces (tops), in order
export function surfacePackages(n, breaks) {
  const out = [];
  let pkg = 0; // a break at -1 (#6109): the first top is the unconformity, in a package of its own
  for (let i = 0; i < n; i++) {
    out.push(pkg);
    if (breaks.has(i - 1)) pkg++;
  }
  return out;
}

// TASKS.csv #4831 — a package is one solved group, which a fault offsets whole: "from this unit down" starts at a package's top only.
// -> { from: index of the first offset surface } or { blocked: the surface above, in the same package }
export function faultFromIndex(specs, fromSpec, relation) {
  const i = Math.max(0, specs.indexOf(fromSpec));
  if (!specs.some((s) => s.package != null)) return { from: relation === "erode" ? i : 0 }; // no packages: each its own group, or all one
  return i > 0 && specs[i].package === specs[i - 1].package ? { blocked: specs[i - 1].meshName } : { from: i };
}
// TASKS.csv #6106 — where a fault set to offset "from this unit down" starts when that unit has no surface in the run (no contacts, left out, its group deleted): the next OLDER unit of the
// stack that has one, never a younger. The start fell back to the first surface, and the fault offset the cover too. units: the stack's keys, youngest first; of: key -> its spec.
// -> { from, to: the unit it moved to } | { blocked, unit } (faultFromIndex) | { none: true }: nothing older has a surface | { missing: true }: not in the stack
export function faultStart({ units, of, specs, from, relation }) {
  if (!from || (relation !== "erode" && !specs.some((s) => s.package != null))) return { from: 0 }; // every unit; or one field, offset whole
  const own = of.get(from), at = units.indexOf(from);
  if (!own && at < 0) return { missing: true };
  const spec = own || units.slice(at + 1).map((u) => of.get(u)).find(Boolean);
  if (!spec) return { none: true };
  return { ...faultFromIndex(specs, spec, relation), unit: spec.meshName, ...(own ? {} : { to: spec.meshName }) };
}
// the units a fault's "from" can name, youngest first (breaks: the units with an unconformity marked under them). The top right under
// an unconformity still belongs to the package above it (surfacePackages)
export function packageStarts(units, breaks) {
  const at = new Set(units.flatMap((u, i) => (i < units.length - 2 && breaks.includes(u) ? [i] : []))); // #2381 — none under the last unit
  if (!at.size) return new Set(units);
  const pk = surfacePackages(units.length, at);
  return new Set(units.filter((u, i) => i === 0 || pk[i] !== pk[i - 1]));
}

// The package of the ROCK of unit i: its bedding belongs here, though its top may be the unconformity above
export function unitPackage(i, breaks) {
  let pkg = 0;
  for (const b of breaks) if (b < i) pkg++;
  return pkg;
}

const crossing = (ry, ro, breaks) => { for (let b = ry; b < ro; b++) if (breaks.has(b)) return b; return null; }; // the youngest one; it can be -1 (#6109)

// A contact between the younger unit ry and the older unit ro: the surface it belongs to. Across a break, the unconformity; inside a
// package, the older unit's top only (a conformable package is one field and cannot pinch a unit out).
export const contactSurface = (ry, ro, breaks) => { const b = crossing(ry, ro, breaks); return b !== null ? b + 1 : ro; };

// The package a dip fitted on that contact describes: the upper one across a break (it is the unconformity's own dip)
export const contactPackage = (ry, ro, breaks) => (crossing(ry, ro, breaks) !== null ? unitPackage(ry + 1, new Set([...breaks].filter((b) => b < ry))) : unitPackage(ro, breaks));

// Drillhole contacts: a point on the top of unit k with a younger stack unit directly above it across a break really lies on the
// unconformity, so it moves there. Needs the points' hole_id and contactMd (points without them stay). rows: litho { hole_id, to, value }.
// Mutates specs' points and returns how many moved, by surface index. bare (#6109): [[code, k]] of the units with no surface (placeBreaks)
export function movePointsToUnconformities(specs, rows, breaks, bare = []) {
  const kOf = new Map();
  specs.forEach((s, k) => (s.codes || [s.meshName]).forEach((c) => { if (!kOf.has(c)) kOf.set(c, k); }));
  bare.forEach(([c, k]) => { if (!kOf.has(c)) kOf.set(c, k); });
  const key = (h, d) => `${h}|${Math.round(Number(d) * 1000)}`;
  const endAt = new Map();
  for (const r of rows || []) if (Number.isFinite(Number(r.to))) endAt.set(key(r.hole_id, r.to), r);
  const moved = specs.map(() => 0), incoming = specs.map(() => []);
  specs.forEach((s, k) => {
    s.points = (s.points || []).filter((p) => {
      if (p.hole_id == null || !Number.isFinite(p.contactMd)) return true;
      const above = endAt.get(key(p.hole_id, p.contactMd));
      const kA = above ? kOf.get(above.value) : undefined;
      if (kA === undefined || kA >= k) return true;
      const target = contactSurface(kA, k, breaks);
      if (target === k) return true;
      incoming[target].push(p);
      moved[target]++;
      return false;
    });
  });
  incoming.forEach((pts, k) => { if (pts.length) specs[k].points.push(...pts); });
  return moved;
}
