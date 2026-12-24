// TASKS.csv #5486 — a task pane that runs something in a worker: its result, its run and its message belong to the project they were made
// for. ViewerModule keys such a pane by its project, so another project tab gets a pane of its own; a run goes on meanwhile and writes under
// its own project, and only closing the pane (in that project) stops it.
import { useEffect, useState } from "react";
import { keptIn, scopeOf, setKept, useKeptResult } from "./keptState.js";

// -> [kept, put, get]: kept is this project's { job, ... }; put(patch) writes under this project, also after the pane has gone; get() reads
// what is there now (a run's end must not read what it started with)
export function useProjectRun(store, name) {
  const [token] = useState(() => store.getProjectToken());
  const scope = scopeOf(token);
  useKeptResult(scope, name); // hears every write
  const get = () => keptIn(scope).get(name) || {};
  const put = (patch) => setKept(scope, name, { ...get(), ...patch });
  useEffect(() => () => {
    if (!store.isSameProject(token)) return; // another project took its place: the run goes on
    const job = get().job;
    if (job) { put({ job: null }); job.cancel(); }
  }, []);
  return [get(), put, get];
}
