// TASKS.csv #6006 (Matt, 2026-12-28: "Do both / … builds the choice as drawn") — where a listed place's depth comes from. The elevation was the first card's that had one, whatever the others said: the
// same two sections and grades in another order planned the hole at RL 1 m or RL 107 m, and with fuzzy OR it could come from the one card that did not favour the place at all. Now every card is
// read on its own; only a card that backs the place (membership 0.5 or more) offers its depth; where the depths offered are further apart than the limit, the person chooses one before planning.
import { membership } from "./fuzzyMembership.js";
import { targetElevation } from "./evidenceSources.js";
import { arrMin, arrMax } from "./arrayStats.js";
import { localDate } from "./localDate.js";

export const BACKS = 0.5;
export const DEPTH_APART_M = 25; // the plan size of a grade sample (GRADE_BIN_M), or the tallest block among the depths offered when that is more
const MAX_KEPT = 50; // choices kept in the project: places of older scores go first

// a card by its source and settings, never by its place in the list
export const cardId = (l) => [l.key, l.field, l.value, l.hpick, l.lowest ? "low" : "", l.zMin, l.zMax].map((v) => v ?? "").join("|");
const lowGood = (c) => (c.shape === "decreasing") !== (c.low > c.high); // ends typed the other way round reverse the ramp
// the highest block of a column when low is good, or the lowest when high is good, is the column's least favourable block: the card backs the place but gives no depth (Main's answer, 2026-12-28)
const worstBlock = (c) => (c.shape === "increasing" || c.shape === "decreasing") && (c.col.how === "max" ? lowGood(c) : c.col.how === "min" && !lowGood(c));
const cellAt = (g, p) => { const i = Math.round((p.x - g.x0) / g.dx), j = Math.round((g.yTop - p.y) / g.dy); return i >= 0 && j >= 0 && i < g.nx && j < g.ny ? j * g.nx + i : -1; };

// what one card says of one place. -> { id, m, value, backs, why ("" | "none" | "high" | "low": why it does not back it), at: targetElevation's answer | null, weak, block }
function readCard(card, cell, k, grid, level) {
  const value = k < 0 ? NaN : card.values[k], m = membership([value], card)[0], backs = m >= BACKS - 1e-6;
  const out = { id: card.id, m, value, backs, why: backs ? "" : !Number.isFinite(m) ? "none" : lowGood(card) ? "low" : "high", at: null, weak: false, block: 0 };
  if (!backs) return out;
  const at = card.pts ? targetElevation(cell, [card], grid, level) : card.col && !worstBlock(card) ? targetElevation(cell, [], grid, level, undefined, [card.col]) : null;
  if (!at || at.from === "level") return out; // the Level is not a card's reading
  const same = at.same && at.same.hi - at.same.lo > DEPTH_APART_M; // one of several equal values, far apart (#6010)
  return { ...out, at, weak: !!same, block: at.from === "column" ? at.block || 0 : 0 };
}
const favoured = (a, b) => (Math.abs(b.m - a.m) > 1e-6 ? b.m - a.m : 0) || b.at.z - a.at.z || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0); // never the order of the cards

// cards: [{ id, values, shape, low, high, log, floor, pts, reach | col }]; choices: [{ x, y, card, z }]
// -> { state: "agree" | "ask" | "chosen" | "level" | "none", z (null for ask and none), by: the card that gives it, lo, hi, limit, backs, cards: the ones with a depth (most favoured first), then the rest }
export function placeDepth(cell, cards, grid, level = null, choices = []) {
  const k = cellAt(grid, cell), read = cards.map((c) => readCard(c, cell, k, grid, level));
  const offers = read.filter((r) => r.at).sort(favoured), firm = offers.filter((r) => !r.weak), rest = read.filter((r) => !r.at);
  const out = { state: "none", z: null, by: null, lo: null, hi: null, backs: read.filter((r) => r.backs).length, cards: [...offers, ...rest], order: read, limit: arrMax([DEPTH_APART_M, ...firm.map((r) => r.block)]) };
  if (!offers.length) { const mid = targetElevation(cell, [], grid, level); return mid ? { ...out, state: "level", z: mid.z } : out; }
  const zs = firm.map((r) => r.at.z); out.lo = arrMin(zs); out.hi = arrMax(zs);
  const kept = choicesAt(choices, cell, grid), by = offers.find((r) => kept.some((c) => r.id === c.card && Math.abs(r.at.z - c.z) <= out.limit));
  if (by) return { ...out, state: "chosen", z: by.at.z, by };
  if (firm.length > 1 && out.hi - out.lo > out.limit) return { ...out, state: "ask" };
  const best = firm[0] || offers[0];
  return { ...out, state: "agree", z: best.at.z, by: best };
}

const same = (c, cell, grid) => Math.abs(c.x - cell.x) < grid.dx / 2 && Math.abs(c.y - cell.y) < grid.dy / 2;
// after a move or with a larger cell two choices can share a cell (#6035): of two cards, neither is the choice for it
const choicesAt = (choices, cell, grid) => { const at = (choices || []).filter((c) => same(c, cell, grid)); return at.some((c) => c.card !== at[0].card) ? [] : at; };
// the choices with this card taken at these places (each: { x, y, z: the card's depth there })
export function chooseDepth(choices, places, card, grid) {
  const r = (v) => Math.round(v * 100) / 100, k = grid.dx < 1 ? 1e7 : 100, at = (v) => Math.round(v * k) / k; // a cell in degrees: 0.01 is a kilometre
  return [...(choices || []).filter((c) => !places.some((p) => same(c, p, grid))), ...places.map((q) => ({ x: at(q.x), y: at(q.y), card, z: r(q.z) }))].slice(-MAX_KEPT);
}
export const savedChoices = (list) => (Array.isArray(list) ? list.filter((c) => c && [c.x, c.y, c.z].every(Number.isFinite) && typeof c.card === "string").slice(-MAX_KEPT) : []);
// #6001 — what the planned hole keeps of the place it was aimed at (lib/targetOrigin.js). from: the evidence that gave the elevation ({ modelId, name, element, unit, modelDate }) | null: a depth to be
// typed has none, and the Level's middle has only its name
// #6079 — tied: the other places of the list with the same score ([]: none); scoredShare: the part of the area that has a score; drilledM: the distance from holes it stops at, when the evidence is drilling's
export const originOf = (from, { number, count, score, backs, of, tied, scoredShare, drilledM }) => ({ kind: "overlay", ...Object.fromEntries(Object.entries(from || {}).filter(([, v]) => v != null && v !== "")), number, count, date: localDate(), score: Number(score.toPrecision(4)), backed: `${backs} of ${of}`, ...(tied ? { tied } : {}), ...(scoredShare != null ? { scoredShare } : {}), ...(drilledM != null ? { drilledM } : {}) });
