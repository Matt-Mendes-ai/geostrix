// TASKS.csv #5944 — when an unmounted tree is really gone. React cleans up its effects in a later task than the removal, all in one go, and a panel hears its events until then:
// 20 ms were too few on GitHub's Windows runner. Life goes into the tree beside the rest; gone() waits until its effects, and so all the others, are cleaned up.
import React from "react";

export function effectsLife() {
  let up = false; // from the commit that puts the tree there; a tree that never got there has nothing to wait for
  const Life = () => { React.useLayoutEffect(() => { up = true; }, []); React.useEffect(() => () => { up = false; }, []); return null; };
  const gone = async () => { for (const end = Date.now() + 15000; up; await new Promise((r) => setTimeout(r, 10))) if (Date.now() > end) throw new Error("waited too long for the effects' clean-up"); };
  return { Life, gone };
}
