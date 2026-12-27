// TASKS.csv #5779 — what "Solid blocks from surfaces" says of a build, as figures (components/SurfaceSolidsPanel.jsx); the full text is ViewerModule's surfaceSolidsBuilt
import { blockUnitStats } from "./blockUnitStats.js";
import { extrapolatedInputs } from "./extrapolatedInputs.js";
import { fig } from "./metreUnits.js";
import { t as tr } from "./i18n.js";

// r: surfaceSolids.js surfacesToBlock's result; inputs: the surfaces it was built from; originZ: the block's own zero in the project's elevations
// -> { tiles: [[unit, "8.95 Mm³", "± 2.40"]], tip, cautions: [text], size: "5 × 5 × 5.3 m" }
// each unit's volume with the most a block count can be off by, and what weakens it, the worst first
export function solidFigures({ r, extended, originZ = 0, inputs = [], thinner = [] }) {
  const bs = blockUnitStats(r.block), z = Math.round(bs.baseZ + originZ), mm = (v) => fig((v / 1e6).toFixed(2)), inv = r.inverted || {};
  const tip = tr("± is the most a count of {b} m blocks can be off by (half a block at every contact)", { b: bs.blockM.map((v) => +v.toFixed(1)).join(" × ") });
  const tiles = Object.entries(r.counts).map(([u, n]) => [u, `${mm(n * r.cellVolume)} Mm³`, `± ${mm(bs.units[u]?.bandM3 || 0)}`]);
  const far = extrapolatedInputs(inputs), cut = Object.keys(r.counts).map((u) => [u, bs.units[u]?.box || []]).filter(([, b]) => b.includes("base") || b.includes("sides"));
  const cautions = [
    inv.baseAboveTop && tr(" In {n} of {m} columns a unit's base lies above its own top (negative thickness): the blocks there follow the rules but not the geology.", { n: inv.baseAboveTop, m: inv.columns }).trim(),
    inv.crossingTops && tr(" In {n} of {m} columns the tops cross (a lower unit's top above a higher one's): check the stack order and the surfaces there.", { n: inv.crossingTops, m: inv.columns }).trim(),
    far.length && tr("Mostly extrapolated: {list}.", { list: far.map((s) => tr("{p} % of {name}", { p: s.pct, name: s.name })).join(", ") }),
    thinner.length && tr("Thinner than one block: {list}. Lower Block height.", { list: thinner.join(", ") }),
    ...cut.map(([unit, b]) => (!b.includes("base") ? tr("{unit} is cut at the sides of the box.", { unit }) : b.includes("sides") ? tr("{unit} runs down to the box base at {z} m and is cut at its sides.", { unit, z }) : tr("{unit} runs down to the box base at {z} m.", { unit, z }))),
    ...(extended ? r.notExtended || [] : []).map((name) => tr("{name} stays as drawn: it covers {p} % of the box.", { name, p: Math.round(100 * (r.coverage[name] || 0)) })),
  ].filter(Boolean);
  return { tiles, tip, cautions, size: `${bs.blockM.map((v) => +v.toFixed(1)).join(" × ")} m` };
}
