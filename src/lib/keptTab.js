// TASKS.csv #5769 — a change of language re-mounts <App> (main.jsx) while the store above it stays: the open tab is kept here, and a request
// the store still holds from before is not taken for a new one.
import { useState, useEffect, useRef } from "react";

let kept = "viewer";

export function useKeptTab() {
  const [tab, setTab] = useState(kept);
  useEffect(() => { kept = tab; }, [tab]);
  return [tab, setTab];
}

// run() each time seq changes from what it was at mount
export function useOnNewRequest(seq, run) {
  const done = useRef(seq);
  useEffect(() => {
    if (seq === done.current) return;
    done.current = seq;
    run();
  }, [seq]);
}
