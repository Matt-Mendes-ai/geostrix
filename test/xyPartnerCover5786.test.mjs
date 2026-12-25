// TASKS.csv #5786 — the scatter's starting pair: an element measured in a few of the samples does not win over one measured in all of them.
import test from "node:test";
import assert from "node:assert/strict";
import { bestPartner } from "../src/lib/preferredElement.js";

// Zn in 200 samples; Pb follows it loosely in all, Cd exactly in the first `cd`
const rows = (cd) => Array.from({ length: 200 }, (_, i) => ({ values: { Zn: 10 ** (1 + (i % 40) / 10), Pb: 10 ** (1 + (i % 40) / 10 + ((i * 7) % 11) / 10), ...(i < cd ? { Cd: 10 ** ((i % 40) / 10) } : {}) } }));

test("#5786 the closest follower is taken only when it is in at least half as many of the lead's samples as the best covered element", () => {
  assert.equal(bestPartner(rows(40), "Zn", ["Pb", "Cd"]), "Pb");
  assert.equal(bestPartner(rows(99), "Zn", ["Cd", "Pb"]), "Pb");
  assert.equal(bestPartner(rows(100), "Zn", ["Pb", "Cd"]), "Cd");
});

test("#5786 with nothing better covered, the sparse one is still taken", () => {
  assert.equal(bestPartner(rows(40), "Zn", ["Cd"]), "Cd");
});
