// TASKS.csv #5962 — why the action did not start, right over its button: at the foot of a long panel a message over the cards is out of sight. One line per reason; a reason with a
// place to answer it is a button that leads there (lead). The first one is led to at once, so the keyboard stands in the first missing box. An answered line stays, ticked, until the
// action is pressed again: gone at once, it took the button from under a click made straight from the last box.
import React, { useEffect, useRef, useState } from "react";

// reasons: [{ text, to? }], as they are now; at: a new value each time the action was pressed in vain
export default function StoppedWhy({ reasons, at, lead }) {
  const box = useRef(null), [said, setSaid] = useState({ at, lines: reasons });
  if (said.at !== at) setSaid({ at, lines: reasons });
  useEffect(() => {
    (box.current?.closest?.("[data-step-pane]")?.querySelector(".cp-go") || box.current)?.scrollIntoView?.({ block: "nearest" }); // the button stays in view under the list
    const first = reasons.find((r) => r.to);
    if (first) lead(first.to);
  }, [at]); // once per press, not as the list is answered
  const same = (r) => (x) => x.text === r.text, lines = [...said.lines, ...reasons.filter((r) => !said.lines.some(same(r)))];
  return (
    <div ref={box} role="alert" className="tl-caution cp-stop" data-stopped="">
      {lines.map((r) => { const done = !reasons.some(same(r));
        return r.to ? <button key={r.text} type="button" data-btn-own="" data-done={done || undefined} className="sp-link" onClick={() => lead(r.to)}>{r.text}</button> : <div key={r.text} data-done={done || undefined}>{r.text}</div>; })}
    </div>
  );
}

// the box that answers a reason: the n-th one inside [data-need] under root (or its button, when it holds no box), focused and brought into view with as little scrolling as it takes
export function focusNeed(root, { need, n = 0 }) {
  const part = root?.querySelector?.(`[data-need="${need}"]`), el = part?.querySelectorAll("input:not([type=file]), select")[n] || part?.querySelector("button");
  if (!el) return;
  el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: "nearest" });
}
