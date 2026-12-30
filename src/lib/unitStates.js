// TASKS.csv #6105 — what a solved model says about one place, and when two models differ there. One rule, for the Deciding hole and for Compare. Pure.
//
//   null     nothing: outside the model's box, or a cell cut at the ground (code 0)
//   a name   the unit there
//   REST     inside the model, in a cell whose label is null: none of the model's own units. In a stack that is the ground above the topmost modelled contact ("above X"),
//            in a base-of-overburden run the ground under the base ("below X"): known not to be X, never a name nobody gave.
//
// Two models differ where both say something and both cannot be true:
//   name / name    another name
//   name / REST    the name is one of the units of the model that says REST: that model puts it elsewhere. A name it does not have is no contradiction ("above X" may well be Cover)
//   REST / REST    never: "above X" and "above Y" can be the same rock
export const REST = "";

// a block's labels with the upper unit's name in its place, where the run knew it (the youngest unit of a stack has no top of its own, so its cells have no label; #5524)
export const namedUnits = (block) => (block?.upper && block.units?.length && block.units[0] == null ? [block.upper, ...block.units.slice(1)] : block?.units || []);
export const ownUnits = (block) => new Set(namedUnits(block).filter((u) => u != null && u !== REST));

// a, b: null, a name or REST; ownA, ownB: ownUnits of each model
export function unitsDiffer(a, b, ownA, ownB) {
  if (a == null || b == null) return false;
  if (a === REST) return b !== REST && ownA.has(b);
  if (b === REST) return ownB.has(a);
  return a !== b;
}

// a cell's code (0: nothing; k: units[k - 1]) -> null, a name or REST
export const stateOf = (units, code) => (code > 0 ? units?.[code - 1] ?? REST : null);

// Where a model's REST is: { side: "above" | "below" | null, of: its first unit }, or null when every cell has a name or nothing. block: unitBlockOf's. `mark`: what the run said
// ("above", "below", "either"; stored since #6105). Without it, an older model: read from its cells. Unnamed ground only over the units is above them, only under them below; with
// both (a fold laid over, contacts of both kinds) no side is said.
export function restOf({ units, codes, dims: [nx, ny, nz] }, mark = null) {
  const of = units.find((u) => u != null && u !== REST), bare = units.map((u) => u == null || u === REST);
  if (of == null || !bare.some(Boolean)) return null;
  if (mark) return { side: mark === "above" || mark === "below" ? mark : null, of };
  let over = false, under = false;
  for (let c = 0; c < nx * ny && !(over && under); c++) {
    let named = false, seen = false; // up the column: a named cell so far, an unnamed one so far
    for (let k = c * nz; k < (c + 1) * nz; k++) {
      if (!(codes[k] > 0)) continue;
      if (bare[codes[k] - 1]) { seen = true; if (named) over = true; } else { named = true; if (seen) under = true; }
    }
  }
  return { side: over && !under ? "above" : under && !over ? "below" : null, of };
}
