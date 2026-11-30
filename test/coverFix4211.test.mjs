// TASKS.csv #4211 (Kendal review) — the guided Cover and weathering card named the cover ('starts 100 % of the holes: the top of the drilled column'), then refused
// under 'Your data cannot support this yet' until the code was marked overburden in Modelling codes, a pane the Basic ribbon does not show. The card now offers
// 'Read {code} as the cover and build' (the role set in Modelling codes, one Undo, then the build), under 'One setting first'; Intrusions and bodies likewise.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { COVER, BODIES } from "../src/modules/viewer/guided/guidedTools.js";
import { guidedCtx } from "../src/modules/viewer/guided/guidedRun.js";
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

const rows = ["DH-23-001", "DH-23-002", "DH-23-003"].flatMap((h) => [{ hole_id: h, from: 0, to: 12, value: "UNS" }, { hole_id: h, from: 12, to: 200, value: "ROCK" }, { hole_id: h, from: 50, to: 55, value: "DYK" }]);

test("#4211 the Cover card offers to read the code as the cover when it is not yet; not once it is", () => {
  const ctx = guidedCtx({ layers: { litho: rows } }, () => []);
  assert.match(COVER.check(ctx, "UNS"), /^Mark UNS as overburden/);
  assert.deepEqual(COVER.fix(ctx, "UNS"), { role: "overburden", label: "Read UNS as the cover and build" });
  const set = guidedCtx({ layers: { litho: rows }, modellingCodes: { codes: [{ name: "UNS", role: "overburden" }] } }, () => []);
  assert.equal(COVER.check(set, "UNS"), null);
  assert.equal(COVER.fix(set, "UNS"), null);
  assert.equal(COVER.fix(ctx, ""), null);
});

test("#4211 Intrusions and bodies offers the intrusion role, but not for a cover rock (that advice stays)", () => {
  const ctx = guidedCtx({ layers: { litho: rows } }, () => []);
  assert.deepEqual(BODIES.fix(ctx, "DYK"), null, "a dyke's name gives it its role already");
  assert.deepEqual(BODIES.fix(ctx, "ROCK"), { role: "intrusion", label: "Read ROCK as an intrusion and build" });
  assert.equal(BODIES.fix(ctx, "UNS"), null);
});

test("#4211 the card sets the role in Modelling codes (undoable), builds once it has arrived, and says 'One setting first'", () => {
  const t = read("../src/modules/viewer/guided/GuidedTool.jsx");
  assert.ok(t.includes('if (why) { setOut({ verdict: [why], fix: tool.fix?.(ctx, value) || null }); setPhase("cannot"); return; }'));
  assert.ok(t.includes("setCodes?.((p) => { const base = p || { codes: [], assign: {}, ties: [] }, list = [...(base.codes || [])], i = list.findIndex((c) => c.name === value); if (i < 0) list.push({ name: value, role: f.role }); else list[i] = { ...list[i], role: f.role }; return { ...base, codes: list }; });"));
  assert.ok(t.includes("useEffect(() => { if (refix && !tool.check(ctx, value)) { setRefix(false); build(); } }, [refix, ctx]);"));
  assert.ok(t.includes('out.fix ? tr("One setting first")'));
  assert.ok(t.includes("setCodes={store.setModellingCodes} /* #4211 */"));
  assert.match(read("../src/lib/projectFields.js"), /\{ key: "modellingCodes", track: "undo"/, "one Undo takes the role back");
});
