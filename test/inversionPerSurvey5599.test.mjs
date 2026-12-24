// TASKS.csv #5599 — magnetic / gravity inversion: the floor and the core cell typed for one survey stayed when another was chosen: 1.7 nT became 1.7 mGal,
// more than the whole gravity anomaly, and the run gave an almost empty model. Kept per survey and method now; gravity has a suggested floor; a floor that
// covers the anomaly is refused. Made-up surveys; the real pane over the real store, the engine a stand-in.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, started } from "./helpers/inversionPane.mjs";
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
  p.all(p.body("data")).filter((e) => e.type === "input" && e.props.name === "inv-z")[1].props.onChange(); await wait(); // z is the ground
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
