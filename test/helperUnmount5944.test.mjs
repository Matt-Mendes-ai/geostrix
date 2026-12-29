// TASKS.csv #5944 — test/helpers/effectsLife.mjs, through twoTabStore.mjs: an unmount is over when the effects are cleaned up. It waited 20 ms, and on a slow machine (GitHub's Windows runner) the last
// test's panel still listened when the next test asked for something: it took the files dropped for the new panel.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildStore, mount, wait } from "./helpers/twoTabStore.mjs";

const B = await buildStore();

test("a panel's listener is gone when its unmount is over, however long the machine takes", async () => {
  const v = await mount(B), heard = new Set();
  const Panel = () => {
    React.useEffect(() => { heard.add("panel"); return () => heard.delete("panel"); }, []);
    React.useLayoutEffect(() => () => { for (const end = Date.now() + 80; Date.now() < end;); }, []); // the slow machine: the removal alone takes 80 ms
    return null;
  };
  v.put(() => React.createElement(Panel)); await wait();
  assert.deepEqual([...heard], ["panel"]);
  await v.unmount();
  assert.deepEqual([...heard], []);
});
