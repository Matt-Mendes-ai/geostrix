// The magnetic / gravity pane's Forward model tab, over the real store with a stand-in engine. TASKS.csv #5913: ticking the planned station grid left Grid for Body.
import test from "node:test";
import assert from "node:assert/strict";
import { wait, until } from "./helpers/twoTabStore.mjs";
import { pane, words } from "./helpers/inversionPane.mjs";

const squares = (p) => p.v.root.findAll((n) => n.type === "button" && n.props["data-square"] && ["Grid", "Body", "Geology", "Contacts"].includes(words(n)));
const lit = (p) => squares(p).filter((n) => n.props["aria-pressed"]).map(words);
const tick = (p) => p.v.root.findAll((n) => n.type === "input" && n.props.type === "checkbox").find((n) => /planned station grid/.test(words(n.parent)));
const box = (p, label) => p.v.root.findAll((n) => n.props?.label === label && n.props.onChange && "value" in n.props)[0].props;

test("#5913 with no survey, ticking the planned grid and typing its extent stays on Grid", async () => {
  const p = await pane();
  p.v.s.setLayers((l) => ({ ...l, geophys_pts: [] })); await wait();
  await until(() => squares(p).length === 4, "the forward models");
  assert.deepEqual(lit(p), ["Grid"]);
  tick(p).props.onChange({ target: { checked: true } }); await wait();
  assert.equal(tick(p).props.checked, true);
  assert.deepEqual(lit(p), ["Grid"], "ticked, with nothing to lay it out from yet");
  for (const [label, v] of [["E from", 500000], ["E to", 500800], ["N from", 6200000], ["N to", 6200400]]) { box(p, label).onChange(v); await wait(); assert.deepEqual(lit(p), ["Grid"], label); }
  assert.match(words(p.v.root), /\d+ stations on \d+ line/);
  squares(p).find((n) => words(n) === "Body").props.onClick(); await wait();
  assert.deepEqual(lit(p), ["Body"], "Body when it is pressed");
});
