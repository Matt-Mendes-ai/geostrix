// TASKS.csv #5962 — why the action did not start, right over its button: at the foot of a long panel a message over the cards is out of sight. One line per reason; a reason with a
// place to answer it is a button that leads there (lead). The first one is led to at once, so the keyboard stands in the first missing box. An answered line stays, ticked, until the
// action is pressed again: gone at once, it took the button from under a click made straight from the last box.
import React, { useEffect, useRef, useState } from "react";
import { requestStep } from "../lib/stepRequest.js";
import NoticeLine from "../modules/viewer/NoticeLine.jsx";

// reasons: [{ text, to?, level?, more? }], as they are now (level: a described failure, its raw words behind More); at: a new value each time the action was pressed in vain
export default function StoppedWhy({ reasons, at, lead }) {
  const box = useRef(null), [said, setSaid] = useState({ at, lines: reasons });
  if (said.at !== at) setSaid({ at, lines: reasons });
  useEffect(() => {
    (box.current?.closest?.("[data-step-pane]")?.querySelector(".cp-go") || box.current)?.scrollIntoView?.({ block: "nearest" }); // the button stays in view under the list
    const first = reasons.find((r) => r.to);
    if (first) lead(first.to, box.current);
  }, [at]); // once per press, not as the list is answered
  const same = (r) => (x) => x.text === r.text, lines = [...said.lines, ...reasons.filter((r) => !said.lines.some(same(r)))];
  return (
    <div ref={box} role="alert" className="tl-caution cp-stop" data-stopped="">
      {lines.map((r) => { const done = !reasons.some(same(r));
        return r.to ? <button key={r.text} type="button" data-btn-own="" data-done={done || undefined} className="sp-link" onClick={() => lead(r.to, box.current)}>{r.text}</button> : <div key={r.text} data-done={done || undefined}>{r.level ? <NoticeLine text={r.text} error more={r.more} /> : r.text}</div>; })}
    </div>
  );
}

// TASKS.csv #5973 — what a pane keeps of it (id: its CardPane's). reasons(): what is missing now, asked again as the boxes are filled; to: { card (opened), pane (another pane's id),
// need, n }. failed: { at, text, … }, a run that ended in an error after it had started. quiet: nothing is said (it runs). of: what the reasons are about (a file): another one takes them away.
//   stop(): pressed in vain; stop(reason): the program's own refusal; clear(): it starts; shown: the list, for right over the button
export function useStopped(id, { reasons, failed = null, quiet = false, of, before }) {
  const [now, setNow] = useState({}); // { at, own }; seen: the failure that the last press took away
  const press = (next) => setNow({ ...next, of, seen: failed?.at });
  const lead = (to, from) => { before?.(to); if (to.card) requestStep(to.pane || id, to.card); setTimeout(() => focusNeed(from?.closest?.(`[data-step-pane="${to.pane || id}"]`), to)); };
  const told = now.at && now.of === of ? { at: now.at, list: () => (now.own ? [now.own] : reasons()) } : failed && failed.at !== now.seen ? { at: failed.at, list: () => [failed] } : null;
  return { failed: !!told, clear: () => press({}), stop: (own) => press({ at: Date.now(), own: typeof own === "string" ? { text: own } : own }),
    shown: told && !quiet ? <StoppedWhy reasons={told.list()} at={told.at} lead={lead} /> : null };
}

// the box that answers a reason: the n-th one inside [data-need] under root (or its button, when it holds no box), focused and brought into view with as little scrolling as it
// takes; a fold it lies in is opened by its own line
export function focusNeed(root, { need, n = 0 }) {
  const part = root?.querySelector?.(`[data-need="${need}"]`), el = part?.querySelectorAll("input:not([type=file]), select, textarea")[n] || part?.querySelector("button");
  if (!el) return;
  for (let d = el.closest("details:not([open])"); d; d = d.parentElement.closest("details:not([open])")) { d.querySelector("summary").click(); d.open = true; } // open now: a fold whose owner keeps its state opens a moment later
  el.focus({ preventScroll: true }); el.scrollIntoView?.({ block: "nearest" });
}
