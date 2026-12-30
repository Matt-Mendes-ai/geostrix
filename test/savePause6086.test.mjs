// TASKS.csv #6086 — a save pauses about 800 times on 222,000 wide assays, each pause a setTimeout(0): Chromium holds a repeated one back 4 ms and
// a minimized window's by a second, so one corrected grade took 5 s to save (Codex's performance review of v0.2.49). Every pause of the save is now
// the message pause (compactTable.js nextTask, #5438). Paused as often as before, and the same text.
import test from "node:test";
import assert from "node:assert/strict";
import { projectPartsSliced, projectParts, joinParts, emptyFields, fieldsFromPayload, expandPayloadSliced, payloadFromFields } from "../src/lib/projectFields.js";
import "../src/lib/rowTableBuild.js";

const EL = ["Au", "Ag", "As", "Ba", "Bi", "Ca", "Cd", "Co", "Cu", "Fe", "Mo", "Ni", "Pb", "S", "Sb", "Te", "W", "Zn", "Mn", "K"];
const wide = (n, elements = EL) => Array.from({ length: n }, (_, i) => ({ hole_id: `H${(i / 40) | 0}`, from: i % 40, to: (i % 40) + 1, sample_id: `S${i}`, values: Object.fromEntries(elements.map((e, k) => [e, ((i * 7 + k * 13) % 1000) / 100])), source: "assay" }));
const odd = (n) => wide(n, ["Au", "Cu"]).map((r, i) => ({ ...r, values: i % 5 === 0 ? {} : i % 7 === 0 ? { Au: null, Cu: "<0.01" } : { Au: i % 11 ? 1e-7 * i : NaN, "Zn, %": i % 3 ? undefined : -0 }, qualifiers: i % 9 === 0 ? { Au: "<" } : undefined, note: i % 13 === 0 ? 'a "quoted", name\n\u2028 µ 🪨' : undefined, "": i % 2 ? true : undefined }));
const EMPTY = emptyFields(); // one: each new page has an id of its own
const project = (assays, more = {}) => { const base = structuredClone(EMPTY); return { ...base, project: { ...base.project, name: "made up" }, assays, ...more }; };

// what a save does with the two ways to wait: counts both while f runs
async function watched(f) {
  const timer = globalThis.setTimeout, Channel = globalThis.MessageChannel, seen = { timers: 0, messages: 0 };
  globalThis.setTimeout = (g, ms, ...a) => { if (!ms) seen.timers++; return timer(g, ms, ...a); };
  globalThis.MessageChannel = class extends Channel { constructor() { super(); seen.messages++; } };
  try { seen.out = await f(); } finally { globalThis.setTimeout = timer; globalThis.MessageChannel = Channel; }
  return seen;
}

test("no pause of a save is a timer, and it still pauses as often", async () => {
  const mk = () => project(wide(40000), { surfaceSamples: wide(4000), layers: { ...emptyFields().layers, litho: wide(20000).map(({ values: _v, ...r }) => ({ ...r, value: "BIF" })) }, customLayers: [{ id: "g", name: "gamma", rows: wide(6000) }] });
  let asked = 0;
  await projectPartsSliced(mk(), {}, async () => { asked++; });
  const seen = await watched(() => projectPartsSliced(mk()));
  assert.equal(seen.timers, 0, `${seen.timers} timer pauses`);
  assert.ok(asked > 100, `${asked} pauses`);
  assert.equal(seen.messages, asked, "each pause once");
});

test("other work gets its turn during a save", async () => {
  let turns = 0, on = true;
  const beat = () => { if (!on) return; turns++; setImmediate(beat); };
  setImmediate(beat);
  await projectPartsSliced(project(wide(40000)));
  on = false;
  assert.ok(turns > 20, `${turns} turns`);
});

for (const [name, mk] of [
  ["wide", () => project(wide(12000))], ["narrow", () => project(wide(12000, ["Au"]))], ["odd values and names", () => project(odd(9000))],
  ["below the table size", () => project(wide(1999))], ["just at it", () => project(wide(2000))], ["empty", () => project([])], ["rows that are not objects", () => project([...wide(2500), null, "x"])],
]) test(`the same text as the save in one go, and it opens again: ${name}`, async () => {
  const text = joinParts(await projectPartsSliced(mk(), { savedBy: { app: "t", layers: [] } }));
  assert.equal(text, joinParts(projectParts(mk(), { savedBy: { app: "t", layers: [] } })));
  assert.equal(text, JSON.stringify({ ...payloadFromFields(mk()), savedBy: { app: "t", layers: [] } }));
  if (name.startsWith("rows")) return; // an array no import makes: its text only
  const back = fieldsFromPayload(await expandPayloadSliced(JSON.parse(text)));
  assert.equal(joinParts(projectParts(back, { savedBy: { app: "t", layers: [] } })), text, "opened and saved again");
});

test("an edit made while a save runs is not in that save, and is in the next", async () => {
  const live = project(wide(20000)), running = projectPartsSliced(live);
  const edited = { ...live, assays: live.assays.slice() };
  edited.assays[5] = { ...edited.assays[5], values: { ...edited.assays[5].values, Au: 123.456 } };
  const [first, second] = await Promise.all([running, projectPartsSliced(edited)]); // two saves under way at once
  const au = async (parts) => (fieldsFromPayload(await expandPayloadSliced(JSON.parse(joinParts(parts))))).assays[5].values.Au;
  assert.equal(await au(first), live.assays[5].values.Au);
  assert.equal(await au(second), 123.456);
});
