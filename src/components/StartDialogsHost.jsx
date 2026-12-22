// TASKS.csv #5213 / #5214 — one lazy door for the two entry points beside the ribbon's mode switch (the Tasks list and Find a tool): App.jsx loads this the first
// time either is asked for, and this loads only the one asked for (each counts its asks in tasks / find).
import { retryLazy } from "../lib/lazyRetry.js";
import React, { Suspense } from "react";
const Tasks = retryLazy(() => import("./StartDialogsTasks.jsx"));
const Find = retryLazy(() => import("./StartDialogsFind.jsx"));
export default function StartDialogsHost({ tasks, find, tab }) {
  return <Suspense fallback={null}>{tasks > 0 && <Tasks seq={tasks} />}{find > 0 && <Find seq={find} tab={tab} />}</Suspense>;
}
