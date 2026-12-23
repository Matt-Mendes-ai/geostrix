// TASKS.csv #802 — "Solid blocks from surfaces": pick which generated / imported surfaces are unit tops and which are
// closed solids, a cell size and a base, and build a block of units (lib/surfaceSolids.js). The result becomes the
// 3D Modelling pane's "last model", so its existing actions apply unchanged: closed unit volumes (#517), a block model
// (#356), the modelled-unit layer on the holes and the section backdrop (#759).
import React, { useMemo, useState } from "react";
import { Box, X as XIcon } from "./icons.js";
import { t as tr } from "../lib/i18n.js";
import { surfacesToBlock, suggestCellSize, solidThickness, cellAcross, blockSettingsPending, runBoxFloor, surfaceStart, unitThickness, suggestCellHeight, LIGHT_BLOCKS } from "../lib/surfaceSolids.js"; // solidThickness, cellAcross: #2762; blockSettingsPending: #5231
import { isMeshClosed } from "../lib/meshQuery.js";
import { validateSolidCached } from "../lib/meshValidate.js"; // TASKS.csv #860; cached: #3791
import { SOLID_SURFACE_TYPES } from "../lib/viewer/modelHelpers.js"; // TASKS.csv #804
import { stackOrder } from "../lib/stackOrder.js"; // TASKS.csv #873
import { blockSourceKey } from "../lib/explicitLog.js"; // TASKS.csv #878
import { surfaceOptionLabels } from "../lib/viewer/surfaceLabels.js"; // TASKS.csv #1550
import NumberInput from "./NumberInput.jsx"; // TASKS.csv #3926
import { collarGround } from "../lib/collarGround.js"; // TASKS.csv #4123
import { metresBlock } from "../lib/metresBlock.js"; // TASKS.csv #5340
import { MetresNote } from "./MetresOnly.jsx";

const zStats = (pos) => {
  const zs = [];
  for (let i = 2; i < pos.length; i += 3) zs.push(pos[i]);
  zs.sort((a, b) => a - b);
  return { min: zs[0], max: zs[zs.length - 1], median: zs[zs.length >> 1] };
};

// surfaces: the Generated surfaces list; worldMesh(id) -> { positions (E, N, Z), indices, color } | null;
// origin: the scene origin (the block is built in that offset frame, as GemPy's is); onBuilt(lastModel, summary)
export default function SurfaceSolidsPanel({ surfaces, explicitDefs = [], worldMesh, origin, terrain, sampleGround, collars = null, survey = null /* #4123 */, onBuilt, onError, onClose, pBtn, smallSel, numInput, inline = false }) {
  const runLabels = useMemo(() => surfaceOptionLabels(surfaces), [surfaces]); // #1550 — repeated runs carry their time, as in every dropdown
  // geometry and a default role for each surface, once per panel opening
  const items = useMemo(() => (surfaces || []).map((s) => {
    const m = worldMesh(s.id);
    if (!m || m.indices.length < 3) return null;
    let closed = s.type === "unit_volume" || s.closure === "closed" || isMeshClosed(m.positions, m.indices).closed;
    // TASKS.csv #860 — closed is not enough: inside a self-intersection the parity test that codes a solid is wrong
    const v = closed && s.type !== "unit_volume" ? validateSolidCached(m.positions, m.indices) : null;
    const broken = v && (v.selfIntersectingPairs > 0 || v.nonManifoldEdges > 0 || v.windingConflicts > 0) ? v : null;
    // TASKS.csv #2633 — the defects the edge counts cannot see, said beside the solid (not blocking: see meshValidate.js)
    const defects = v && !broken ? [v.nonManifoldVertices && tr(v.nonManifoldVertices === 1 ? "{n} vertex where two parts touch at a point (a bow-tie)" : "{n} vertices where two parts touch at a point (bow-ties)", { n: v.nonManifoldVertices }), v.degenerateTriangles && tr("{n} triangle(s) with no area", { n: v.degenerateTriangles }), v.isolatedVertices && tr("{n} vertex(es) no triangle uses", { n: v.isolatedVertices }), v.coincidentVertices && tr("{n} vertex(es) repeated at the same place (weld them in the program that made the file)", { n: v.coincidentVertices }) /* weld: #2801 */].filter(Boolean) : [];
    if (broken) closed = false;
    let xmin = Infinity, xmax = -Infinity, ymin = Infinity, ymax = -Infinity;
    for (let i = 0; i < m.positions.length; i += 3) { const x = m.positions[i], y = m.positions[i + 1]; if (x < xmin) xmin = x; if (x > xmax) xmax = x; if (y < ymin) ymin = y; if (y > ymax) ymax = y; }
    // TASKS.csv #859 — a steep surface is a wall, not a top: vertical rays meet it over a sliver of the box and the rules
    // fill the rest (+186 % at 45°, +238 % at 70°, nothing at 90° in the #855 review). Area-weighted dip of its faces.
    let ax = 0, ay = 0, az = 0;
    for (let t = 0; t < m.indices.length; t += 3) {
      const P = m.positions, a = m.indices[t] * 3, b = m.indices[t + 1] * 3, c = m.indices[t + 2] * 3;
      const e1 = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]], e2 = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
      const nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0], s = nz < 0 ? -1 : 1;
      ax += s * nx; ay += s * ny; az += s * nz;
    }
    const dip = (Math.atan2(Math.hypot(ax, ay), Math.abs(az)) * 180) / Math.PI;
    const steep = !closed && Math.round(dip) >= 70, leaning = !closed && Math.round(dip) > 45 && !steep; // refuse from 70° (the review: +238 % at 70°), warn above 45°
    // TASKS.csv #5498 — the role it starts with and the unit it bounds: surfaceSolids.js surfaceStart
    const start = surfaceStart(s, { surfaces, defs: explicitDefs, closed, solidTypes: SOLID_SURFACE_TYPES });
    return { unitAbove: s.params?.unitAbove || null /* #4123 */, broken, defects, dip, steep, leaning, id: s.id, name: s.name, unit: start.unit, baseUnit: start.baseUnit, below: start.cover && !start.def ? s.name : null, cover: start.cover, mesh: m, closed, xy: [xmin, xmax, ymin, ymax], z: zStats(m.positions), defaultRole: start.role };
  }).filter(Boolean).map((it, k, all) => { // #1544 — an earlier run of a surface that was modelled again is not used by default
    const key = it.name.trim().toLowerCase(), older = all.slice(k + 1).some((o) => o.name.trim().toLowerCase() === key);
    return older ? { ...it, older, defaultRole: "none" } : it;
  }), [surfaces, worldMesh, explicitDefs]);
  const [roles, setRoles] = useState({});
  const [result, setResult] = useState(null); // TASKS.csv #3151 — the last build's result lines
  const roleOf = (it) => roles[it.id] ?? (it.steep ? "none" : it.defaultRole);
  const { used, tops, solids } = useMemo(() => {
    const role = (it) => roles[it.id] ?? (it.steep ? "none" : it.defaultRole);
    const u = items.filter((it) => role(it) !== "none");
    // contacts (#830: upper and lower) in stack order, top first. TASKS.csv #873 — by comparing each pair where both
    // exist, not by median elevation: a dipping top and base picked over different areas had the base's median higher
    const c = u.filter((it) => role(it) === "top" || role(it) === "base");
    const { rank } = stackOrder(c.map((it) => ({ id: it.id, positions: it.mesh.positions, indices: it.mesh.indices })));
    // below: #5498 — a cover's base set as a TOP by hand bounds the rock under it, which is not the cover: it keeps the surface's name
    return { used: u, tops: c.sort((a, b) => (b.cover && role(b) === "base") - (a.cover && role(a) === "base") /* #5498: the cover is the youngest */ || rank[a.id] - rank[b.id]).map((it) => (it.below && role(it) === "top" ? { ...it, unit: it.below, baseUnit: it.below } : it)), solids: u.filter((it) => role(it) === "solid") };
  }, [items, roles]);
  const auto = useMemo(() => {
    if (!used.length) return null;
    const xmin = Math.min(...used.map((it) => it.xy[0])), xmax = Math.max(...used.map((it) => it.xy[1]));
    const ymin = Math.min(...used.map((it) => it.xy[2])), ymax = Math.max(...used.map((it) => it.xy[3]));
    const zlo = Math.min(...used.map((it) => it.z.min)), zhi = Math.max(...used.map((it) => it.z.max));
    const span = Math.max(1, zhi - zlo);
    // the lowest top's unit has no surface below it: by default it goes down a quarter of the stack's height, or (#5242) to the floor of
    // the model box its stack run solved in
    const rf = runBoxFloor(tops.map((it) => (surfaces || []).find((s) => s.id === it.id)));
    const base = rf != null && rf < zlo ? rf : tops.length ? Math.min(zlo, ...tops.map((it) => it.z.min)) - 0.25 * span : zlo;
    const extent = [xmin, xmax, ymin, ymax, base, zhi];
    return { extent, cell: suggestCellSize(extent) };
  }, [used, tops, surfaces]);
  const [cellIn, setCellIn] = useState("");
  const [cellZIn, setCellZIn] = useState(""); // TASKS.csv #2922 (Matt's decision, (b)) — an optional block height, as Undrilled zones (#2966)
  const [baseIn, setBaseIn] = useState("");
  const [cutGround, setCutGround] = useState(!!terrain);
  const [extend, setExtend] = useState(true); // TASKS.csv #1138 — continue each contact to the box, so units end where contacts meet
  // TASKS.csv #4123 (#4107 sweep) — a stack's youngest unit has no top of its own, so it got no blocks and no volume (2 units in, 1 out). When the
  // highest top in use came from such a stack, that unit fills up to the ground: the terrain, or with none loaded the ground through the
  // collars, as Grade estimation uses (said in the result)
  const topUnit = tops.length && roleOf(tops[0]) === "top" && tops[0].unitAbove && !tops.some((t) => t.unit === tops[0].unitAbove) ? tops[0].unitAbove : null;
  // TASKS.csv #5498 — ground cover is known by its base alone: it fills up to the same ground
  const coverUnit = tops.find((t) => t.cover && roleOf(t) === "base" && !tops.some((o) => roleOf(o) === "top" && o.unit === t.unit))?.unit ?? null, upUnit = topUnit || coverUnit;
  const collarG = useMemo(() => (upUnit && !terrain && collars?.length ? collarGround(collars, survey) : null), [upUnit, terrain, collars, survey]);
  const worldGround = cutGround && terrain ? sampleGround : !terrain && upUnit && collarG ? collarG : null;
  const groundTop = useMemo(() => { // the box reaches the highest ground over it, so the unit is not cut at the highest contact
    if (!upUnit || !worldGround || !auto) return null;
    const [x0, x1, y0, y1] = auto.extent; let hi = -Infinity;
    for (let a = 0; a <= 20; a++) for (let c = 0; c <= 20; c++) { const g = worldGround(x0 + ((x1 - x0) * a) / 20, y0 + ((y1 - y0) * c) / 20); if (Number.isFinite(g) && g > hi) hi = g; }
    return Number.isFinite(hi) ? hi : null;
  }, [upUnit, worldGround, auto]);
  const cell = Number(cellIn) > 0 ? Number(cellIn) : auto?.cell;
  const base = baseIn !== "" && Number.isFinite(Number(baseIn)) ? Number(baseIn) : auto?.extent[4];
  const zTop = Math.max(auto?.extent[5] ?? -Infinity, groundTop ?? -Infinity); // #4123
  // TASKS.csv #5527 — the height the blocks start with: thin enough for the thinnest unit between the contacts, as far as a light model goes; cubes elsewhere
  const thick = useMemo(() => (auto && tops.length ? unitThickness({ tops: tops.map((it) => ({ ...it.mesh, unit: it.unit, name: it.name, role: roleOf(it) === "base" ? "base" : "top" })), extent: auto.extent, ground: worldGround, coverUnit }) : []), [auto, tops, worldGround, coverUnit]);
  const autoZ = auto && cell ? suggestCellHeight([...auto.extent.slice(0, 4), Math.min(base, zTop), zTop], cell, thick) : null;
  const cellZ = Number(cellZIn) > 0 ? Number(cellZIn) : autoZ, cz = cellZ || cell;
  const thinner = cz ? thick.filter((u) => u.m < cz).map((u) => u.unit) : [];
  const box = auto && [auto.extent[0], auto.extent[1], auto.extent[2], auto.extent[3], Math.min(base, zTop - (cz || 1)), zTop + (cz || 0)];
  const nCells = box && cell ? Math.round((box[1] - box[0]) / cell) * Math.round((box[3] - box[2]) / cell) * Math.round((box[5] - box[4]) / cz) : 0;
  // TASKS.csv #2762 — the thinnest closed solid in use, and the block size that puts three blocks across it (offered, not imposed: the box can be large)
  const thinnest = useMemo(() => { let best = null; for (const it of solids) { const t = solidThickness(it.mesh.positions, it.mesh.indices); if (t > 0 && (!best || t < best.t)) best = { name: it.name, t }; } return best; }, [solids]);
  const thinCell = thinnest && cell && cell > thinnest.t / 3 ? cellAcross(thinnest.t) : null;
  const thinCells = thinCell && box ? Math.round((box[1] - box[0]) / thinCell) * Math.round((box[3] - box[2]) / thinCell) * Math.round((box[5] - box[4]) / thinCell) : 0;

  const settingsNow = { cell, cellZ, base, extend, cutGround: !!(cutGround && terrain) };
  const [builtWith, setBuiltWith] = useState(null); // #5231 — the settings of this panel's last build
  const pending = blockSettingsPending(settingsNow, builtWith, cellIn !== "" || cellZIn !== "" || baseIn !== "");
  const build = () => {
    if (metresBlock()) return; // TASKS.csv #5340: one cell size across and up
    try {
      const o = origin;
      const toApi = (it) => { const p = it.mesh.positions, q = new Float64Array(p.length); for (let i = 0; i < p.length; i += 3) { q[i] = p[i] - o.x; q[i + 1] = p[i + 1] - o.y; q[i + 2] = p[i + 2] - o.z; } return { name: it.name, unit: it.unit, role: roleOf(it) === "base" ? "base" : "top", positions: q, indices: it.mesh.indices }; };
      const extent = [box[0] - o.x, box[1] - o.x, box[2] - o.y, box[3] - o.y, box[4] - o.z, box[5] - o.z];
      const ground = worldGround ? (x, y) => { const g = worldGround(x + o.x, y + o.y); return Number.isFinite(g) ? g - o.z : NaN; } : null; // #4123: or the collars' ground
      const r = surfacesToBlock({ tops: tops.map(toApi), solids: solids.map(toApi), extent, cell, cellZ, ground, extend, topUnit, coverUnit }); // cellZ: #2922
      setBuiltWith(settingsNow); // #5231
      // a surface's own colour, unless an earlier unit already has it (imported solids all share one default): then
      // null, and the pane colours the unit by its name like a logged code. #830 / #832: one entry per unit (several
      // contacts can bound one), and the layers of one unit (Basalt A, Basalt B) may share a colour
      const seen = new Map(), done = new Set(), units = r.block.labels[0] ? [{ name: r.block.labels[0], label: r.block.labels[0], color: null }] : []; // #4123: the unit above the tops
      for (const it of [...tops.map((t) => ({ ...t, label: t.unit })), ...solids.map((t) => ({ ...t, label: t.name, baseUnit: t.name }))]) {
        if (done.has(it.label)) continue;
        done.add(it.label);
        const c = it.mesh.color && (!seen.has(it.mesh.color) || seen.get(it.mesh.color) === it.baseUnit) ? it.mesh.color : null;
        if (c) seen.set(c, it.baseUnit);
        units.push({ name: it.label, label: it.label, color: c });
      }
      const title = tr("solids from {n} surface(s)", { n: tops.length + solids.length });
      // TASKS.csv #878 — an ISO time for the record, and what it was built from (to flag its volumes when a source changes)
      const recipe = { roles: Object.fromEntries(used.map((it) => [it.id, roleOf(it)])), cell, ...(cellZ ? { cellZ } : {}) /* #2922: absent, the key as before */, base, cutGround: !!(cutGround && terrain), extend };
      const sourceIds = used.map((it) => it.id);
      // TASKS.csv #3151 (#2928 (4)) — the panel stays open with the result in it (volumes, crossing columns): it closed, and the result was only
      // in the message list
      setResult(onBuilt({ block: r.block, units, origin: { ...o }, when: new Date().toLocaleTimeString(), builtAtIso: new Date().toISOString(), title, matchedPct: null, fromSurfaces: true,
        ...(coverUnit ? { belowBase: coverUnit } : tops.some((t) => roleOf(t) === "base") ? { someBases: true } : {}) /* #5498 — what the cells in no unit are (aboveTops.js) */,
        source: { recipe, ids: sourceIds, key: blockSourceKey(recipe, sourceIds, surfaces) } },
        { ...(r.block.labels[0] || (coverUnit && worldGround) ? { topUnit: { unit: r.block.labels[0] || coverUnit, ground: terrain ? "terrain" : "collars" } } : {}) /* #4123, #5498 */, counts: r.counts, notExtended: r.notExtended, coverage: r.coverage, cellVolume: r.cellVolume, resolution: r.block.resolution, inverted: r.inverted, extended: extend, thinner /* #5527 */ }) || null); // inverted: #860; extended: #1138
    } catch (e) { onError(e); }
  };

  const row = { display: "flex", alignItems: "center", gap: 6, marginBottom: 5, fontSize: "var(--font-size-sm)" };
  // TASKS.csv #3988 — the block count and its note: one line beside the Build button when the panel sits in the Result block
  const countText = nCells > 2_000_000 ? tr("{n} blocks: over the 2,000,000 limit — use a larger block size.", { n: nCells.toLocaleString() }) : nCells > LIGHT_BLOCKS ? tr("{n} blocks: slow and memory-hungry to add as a block model or unit volumes. A larger block size keeps it light.", { n: nCells.toLocaleString() }) /* #891 */ : tr("{n} blocks in the box.", { n: nCells.toLocaleString() });
  // #5231 — typed settings the last model was not built with: said in the count line until Build runs
  const lineText = pending ? tr("Not applied yet: press Build.") : countText;
  const countLine = <div role={pending ? "status" : undefined} title={inline ? lineText : undefined} style={{ fontSize: "var(--font-size-xs)", color: nCells > 300_000 || pending ? "var(--color-warn-text)" : "var(--color-text-muted)", marginBottom: inline ? 0 : 6, ...(inline ? { flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" } : null) }}>{lineText}</div>;
  const buildBtn = <button onClick={build} disabled={!used.length || !cell || nCells > 2_000_000 || !!metresBlock()} className={pending ? "gs-btn gs-btn--block gs-btn--primary" : "gs-btn gs-btn--block"} style={{ marginBottom: 0, width: inline ? "auto" : undefined, opacity: used.length && nCells <= 2_000_000 ? 1 : 0.5 }}><Box size={14} />{" "}{tr("Build the blocks")}</button>;
  return (
    <div style={inline ? null : { margin: "4px 0 10px", padding: "8px 10px", border: "1px solid var(--color-border)", borderRadius: 6, background: "var(--color-bg-subtle)" }}>
      {inline && <div style={{ display: "flex", alignItems: "center", gap: 8 }}>{buildBtn}{auto && countLine}</div>}
      {!inline && (<>
      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, color: "var(--color-text)", fontSize: "var(--font-size-sm)", fontWeight: 600 }}>
        <Box size={14} aria-hidden="true" /><span style={{ flex: 1 }}>{tr("Solid blocks from surfaces")}</span>
        <XIcon size={14} role="button" tabIndex={0} aria-label={tr("Close")} style={{ cursor: "pointer", color: "var(--color-text-secondary)" }} onClick={onClose} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") onClose(); }} />
      </div>
      <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", lineHeight: 1.45, marginBottom: 8 }}>{tr("Fills a block grid with units. An open surface is a unit's TOP, running down to the next top below; a closed surface's inside is its own unit, over the stack.")}{" "}{tr("A surface set as a unit's base has the unit above it, up to its top; below a base, the next unit starts at its own top.")}</div>
      </>)}
      {(() => { const mid = (<>
      {!items.length && <div style={{ fontSize: "var(--font-size-sm)", color: "var(--color-text-muted)" }}>{tr("No surfaces with geometry yet: model or import one first.")}</div>}
      {items.map((it) => (
        <div key={it.id} style={row}>
          <select value={roleOf(it)} onChange={(e) => setRoles((p) => ({ ...p, [it.id]: e.target.value }))} style={{ ...smallSel, width: 112, flexShrink: 0 }} aria-label={tr("Role of \"{name}\"", { name: it.name })}>
            <option value="top" disabled={it.steep}>{tr("Top of a unit")}</option>
            <option value="base" disabled={it.closed || it.steep}>{tr("Base of a unit")}</option>
            <option value="solid" disabled={!it.closed}>{tr("Solid (inside)")}</option>
            <option value="none">{tr("Not used")}</option>
          </select>
          <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={it.unit !== it.name ? tr("{name} — a contact of {unit}", { name: it.name, unit: it.unit }) : it.name}>{runLabels.get(it.id) ?? it.name}{it.older ? tr(" (an older run)") : ""}{it.unit !== it.name && <span style={{ color: "var(--color-text-muted)" }}> · {it.unit}</span>}</span>
          <span style={{ color: "var(--color-text-faint)", fontSize: "var(--font-size-xs)", flexShrink: 0 }}>{it.steep || it.leaning ? <span title={it.steep ? tr("A wall, not a top (dips {d}°): vertical columns barely cross it, so it cannot bound units. For a vein or dyke use Vein solid from two surfaces.", { d: it.dip.toFixed(0) }) : tr("Dips {d}°: blocks coded from a top this steep are approximate near its edges. For a vein or dyke use Vein solid from two surfaces.", { d: it.dip.toFixed(0) })}>{tr("dips {d}°", { d: it.dip.toFixed(0) })}</span> : it.broken ? <span title={tr("Closed, but it crosses itself ({n} triangle pairs) or its faces point both ways: no clear inside. Fix or rebuild it before using it as a solid.", { n: it.broken.selfIntersectingPairs })}>{tr("crosses itself")}</span> : it.closed ? tr("closed") : tr("open")}</span>
        </div>
      ))}
      {solids.filter((it) => it.defects?.length).map((it) => <div key={`df_${it.id}`} role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.4 }}>{tr("{name}: {list}. Its volume and the inside test can be off there.", { name: it.name, list: it.defects.join("; ") })}</div>)}{/* #2633 */}
      {tops.length > 1 && <div style={{ fontSize: "var(--font-size-xs)", color: "var(--color-text-muted)", marginBottom: 6 }}>{tr("Stack, top to bottom: {list}", { list: tops.map((t) => (roleOf(t) === "base" ? tr("base of {unit}", { unit: t.unit }) : t.unit === t.name ? t.name : tr("top of {unit}", { unit: t.unit }))).join(" › ") })}</div>}
      {auto && (<>
        <div style={row}>
          <span style={{ width: 90, flexShrink: 0, color: "var(--color-text-secondary)" }}>{tr("Block size (m)")}</span>
          <NumberInput min="0" allowEmpty value={cellIn === "" || cellIn == null ? null : cellIn} placeholder={String(auto.cell)} onChange={(n) => setCellIn(n == null ? "" : String(n))} style={{ ...numInput, width: 80, flex: "none" }} wrapStyle={{ flex: "none" }} aria-label={tr("Block size (m)")} />
        </div>
        <div style={row} title={tr("Blank: flat enough for the thinnest unit, else cubes.")}>{/* #2922 */}
          <span style={{ width: 90, flexShrink: 0, color: "var(--color-text-secondary)" }}>{tr("Block height (m)")}</span>
          <NumberInput min="0" allowEmpty value={cellZIn === "" || cellZIn == null ? null : cellZIn} placeholder={autoZ ? String(autoZ) : tr("= block size")} onChange={(n) => setCellZIn(n == null ? "" : String(n))} style={{ ...numInput, width: 80, flex: "none" }} wrapStyle={{ flex: "none" }} aria-label={tr("Block height (m)")} />
        </div>
        {thinCell && <div role="note" style={{ fontSize: "var(--font-size-xs)", color: "var(--color-warn-text)", marginBottom: 6, lineHeight: 1.4 }}>{thinnest.t < cell ? tr("The thinnest closed solid, \"{name}\", is about {t} m thick, thinner than one {c} m block.", { name: thinnest.name, t: +thinnest.t.toPrecision(2), c: cell }) : tr("The thinnest closed solid, \"{name}\", is about {t} m thick: at {c} m blocks it is {k} block(s) across.", { name: thinnest.name, t: +thinnest.t.toPrecision(2), c: cell, k: Math.floor(thinnest.t / cell) })}{" "}{thinCells <= 2_000_000 ? <>{tr("{c2} m gives three across it (about {n} blocks).", { c2: thinCell, n: thinCells.toLocaleString() })}{" "}<button type="button" onClick={() => setCellIn(String(thinCell))} className="gs-btn gs-btn--block" style={{ width: "auto", marginBottom: 0, padding: "2px 7px" }}>{tr("Use {v} m", { v: thinCell })}</button></> : tr("{c2} m would give three across it, but this box would then hold about {n} blocks, over the 2,000,000 limit.", { c2: thinCell, n: thinCells.toLocaleString() })}</div>}{/* #2762 — offered only within the 2,000,000-block limit */}
        <div style={row} title={tr("Where the lowest unit stops: it has no surface below it.")}>
          <span style={{ width: 90, flexShrink: 0, color: "var(--color-text-secondary)" }}>{tr("Base (m)")}</span>
          <NumberInput allowEmpty value={baseIn === "" || baseIn == null ? null : baseIn} placeholder={String(Math.round(auto.extent[4]))} onChange={(n) => setBaseIn(n == null ? "" : String(n))} style={{ ...numInput, width: 80, flex: "none" }} wrapStyle={{ flex: "none" }} aria-label={tr("Base elevation (m)")} />
        </div>
        <label style={{ ...row, cursor: "pointer", color: "var(--color-text-secondary)" }} title={tr("Carries each contact along its dip to the box edge, so units end where contacts meet. Untick to stop each at its own edge, in a vertical wall.")}><input type="checkbox" checked={extend} onChange={(e) => setExtend(e.target.checked)} />{tr("Extend contacts until they meet")}</label>
        {terrain && <label style={{ ...row, cursor: "pointer", color: "var(--color-text-secondary)" }}><input type="checkbox" checked={cutGround} onChange={(e) => setCutGround(e.target.checked)} />{tr("Cut at the terrain (nothing above the ground)")}</label>}
      </>)}
      </>); return inline
        ? <details style={{ marginTop: 6 }}>{/* #3988 */}<summary style={{ cursor: "pointer", fontSize: "var(--font-size-sm)", color: "var(--color-text-secondary)" }}>{tr("Surfaces and block settings")}</summary><div style={{ marginTop: 6 }}>{mid}</div></details>
        : mid; })()}
      {!inline && <>{auto && countLine}{buildBtn}</>}
      {metresBlock() && <MetresNote />}
      {result?.length > 0 && <div role="status" style={{ marginTop: 8, padding: "6px 8px", border: "1px solid var(--color-border)", borderRadius: 6, fontSize: "var(--font-size-xs)", lineHeight: 1.45, color: "var(--color-text)" }}>{result.map((t, i) => <div key={i} style={{ marginTop: i ? 4 : 0 }}>{t}</div>)}</div>}{/* #3151 */}
    </div>
  );
}
