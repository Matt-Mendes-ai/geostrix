// TASKS.csv #5599 — magnetic / gravity inversion: the floor and the core cell typed for one survey stayed when another was chosen: 1.7 nT became 1.7 mGal,
// more than the whole gravity anomaly, and the run gave an almost empty model. Kept per survey and method now; gravity has a suggested floor; a floor that
// covers the anomaly is refused. Made-up surveys; the real pane over the real store, the engine a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started, words } from "./helpers/inversionPane.mjs";
import { afterBaseLevel, emptyModelFit } from "../src/lib/inversion.js";

const near = (a, b, e = 1e-9) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);
test("the base level is taken off as the engine does it, and an empty model's misfit is measured on what is left", () => {
  const xy = Array.from({ length: 25 }, (_, i) => [500000 + (i % 5) * 50, 6200000 + Math.floor(i / 5) * 50]);
  const tilted = xy.map(([x, y]) => 7 + 0.01 * (x - 500000) - 0.02 * (y - 6200000));
  for (const d of afterBaseLevel(tilted, xy, "plane")) near(d, 0, 1e-6);
  near(afterBaseLevel([1, 2, 6], xy, "mean").reduce((a, b) => a + b, 0), 0);
  assert.deepEqual(afterBaseLevel([1, 2, 6], xy, "none"), [1, 2, 6]);
  assert.deepEqual(afterBaseLevel([1, 3], xy, "plane"), [-1, 1]); // too few points for a plane: the mean
  near(emptyModelFit([3, -4], { floor: 1, percent: 0 }), 12.5);
  near(emptyModelFit([3, -4], { floor: 1, percent: 100 }), (9 / 16 + 16 / 25) / 2); // floor + percent of the value, as the engine
});

test("each survey keeps its own floor and core cell, and gravity gets a suggestion in its own size", async () => {
  const p = await pane();
  await p.choose("mag.csv");
  p.field("Uncertainty floor").onChange(1.7); await wait(); p.field("Core cell").onChange(25); await wait();
  assert.deepEqual([p.field("Uncertainty floor").value, p.field("Core cell").value], ["1.7", "25"]);
  await p.choose("grav.csv");
  assert.deepEqual([p.field("Uncertainty floor").value, p.field("Core cell").value], ["", ""], "nothing of the magnetic survey's");
  const use = p.button("fit", /^Use it$/);
  assert.ok(use, "a suggestion for gravity"); use.props.onClick(); await wait();
  const f = Number(p.field("Uncertainty floor").value);
  assert.ok(f > 0.01 && f < 0.02, `2 % of the largest anomaly, not 0.0: ${f}`);
  await p.choose("mag.csv");
  assert.deepEqual([p.field("Uncertainty floor").value, p.field("Core cell").value], ["1.7", "25"]);
});

test("a floor that covers the whole anomaly is refused, with both numbers", async () => {
  const p = await pane();
  p.v.s.addTerrain({ name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] });
  await p.choose("grav.csv");
  p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } });
  p.field("Station heights", "data").onChange("ground"); await wait(); // z is the ground
  p.field("Height above ground", "data").onChange(0.5); p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait();
  p.field("Uncertainty floor").onChange(1.7); await wait();
  p.step().action.onClick(); await until(() => /Uncertainty 1\.7 mGal, readings vary by 0\.\d+ mGal/.test(p.said()), "the refusal");
  assert.equal(started.length, 0);
  p.field("Uncertainty floor").onChange(0.02); await wait();
  p.step().action.onClick(); await until(() => started.length === 1, "the run");
  assert.equal(started[0].uncertainty.floor, 0.02);
});

test("#5624: bounds typed for one survey and method do not limit another", async () => {
  const p = await pane(), bound = (l) => p.all(p.step().fineTune).find((e) => e.props["aria-label"] === l)?.props;
  await p.choose("mag.csv");
  if (!bound("Lower bound")) { p.all(p.step().fineTune).find((e) => e.props["aria-expanded"] === false).props.onClick(); await wait(); }
  bound("Lower bound").onChange(0); await wait(); bound("Upper bound").onChange(0.05); await wait(); // SI
  await p.choose("grav.csv");
  assert.deepEqual([bound("Lower bound").value, bound("Upper bound").value], ["", ""], "0.05 SI is no limit in g/cm3");
  await p.choose("mag.csv");
  assert.deepEqual([bound("Lower bound").value, bound("Upper bound").value], ["0", "0.05"]);
});

// #6039 (Matt's yes, 2026-12-29): two Fine-tune boxes kept the other method's: 0.05 g/cc of allowed departure became 0.05 SI, and "Subtract the IGRF field" stayed chosen under gravity
const tuned = (p, l) => p.v.root.findAll((n) => n.props?.["aria-label"] === l && n.props.onChange && "value" in n.props)[0]?.props;
const DEPARTURE = "Allowed departure from the logs", BASE = "Base level removed before inverting";
async function gravityReady(p) { // everything a gravity inversion asks for
  p.v.s.addTerrain({ name: "flat", bbox: [499000, 6199000, 501500, 6201500], gridW: 2, gridH: 2, elevations: [800, 800, 800, 800] }); await wait();
  p.field("Station heights", "data").onChange("ground"); await wait(); p.field("Height above ground", "data").onChange(0.5);
  p.field("Core cell").onChange(25); await wait(); p.field("Model depth").onChange(400); await wait(); p.field("Uncertainty floor").onChange(0.02); await wait();
}
const run = async (p) => { const n = started.length; p.all(p.body("data")).find((e) => e.type === "input" && e.props.type === "checkbox").props.onChange({ target: { checked: true } }); await wait(); // what the values are is said again for each survey
  p.step().action.onClick(); await until(() => started.length > n || /[a-z]/.test(p.said()), "the run"); assert.equal(started.length, n + 1, p.said()); return started.at(-1); };

test("#6039 the base level removed is each method's own choice; gravity never holds the IGRF one, and is sent what its box says", async () => {
  const p = await pane(); await p.choose("mag.csv");
  tuned(p, BASE).onChange({ target: { value: "igrf" } }); await wait(); assert.equal(tuned(p, BASE).value, "igrf");
  await p.choose("grav.csv"); const seen = tuned(p, BASE).value;
  await gravityReady(p); const first = await run(p);
  assert.deepEqual({ box: seen, sent: first.baseLevel }, { box: "mean", sent: "mean" });
  tuned(p, BASE).onChange({ target: { value: "none" } }); await wait(); assert.equal((await run(p)).baseLevel, "none");
  await p.choose("mag.csv"); assert.equal(tuned(p, BASE).value, "igrf", "magnetics keeps its own");
  await p.choose("grav.csv"); assert.equal(tuned(p, BASE).value, "none");
});

test("#6039 the allowed departure from the logs is each method's own, and is what the engine gets", async () => {
  const p = await pane(); await p.choose("grav.csv");
  p.v.s.setCollars([{ id: "D1", x: 500200, y: 6200200, z: 800, depth: 200, azimuth: 0, dip: -90 }]);
  p.v.s.setLayers((l) => ({ ...l, sg: Array.from({ length: 10 }, (_, i) => ({ holeId: "D1", from: i * 20, to: i * 20 + 20, value: 2.9 })) })); await wait();
  p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox" && /Constrain with/.test(words(n.parent)))[0].props.onChange({ target: { checked: true } }); await wait();
  tuned(p, DEPARTURE).onChange(0.05); await wait(); tuned(p, "Background density").onChange(2.67); await wait();
  await gravityReady(p); const r = await run(p); assert.equal(r.constraints.tolerance, 0.05); assert.ok(r.constraints.points.length > 0);
  await p.choose("mag.csv"); assert.equal(tuned(p, DEPARTURE).value, "", "0.05 g/cc is not 0.05 SI");
  tuned(p, DEPARTURE).onChange(0.001); await wait(); await p.choose("grav.csv"); assert.equal(tuned(p, DEPARTURE).value, "0.05");
  assert.equal((await run(p)).constraints.tolerance, 0.05); await p.choose("mag.csv"); assert.equal(tuned(p, DEPARTURE).value, "0.001");
});
