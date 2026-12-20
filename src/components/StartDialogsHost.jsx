// TASKS.csv #5213 / #5214 — one lazy door for the two entry points beside the ribbon's mode switch (the Tasks list and Find a tool): App.jsx loads this the first
// time either is asked for, and this loads only the one asked for (each counts its asks in tasks / find).
import React, { Suspense } from "react";
const Tasks = React.lazy(() => import("./StartDialogsTasks.jsx"));
const Find = React.lazy(() => import("./StartDialogsFind.jsx"));
const Learn = React.lazy(() => import("./LearnHost.jsx")); // TASKS.csv #5215 — the guide bar of a learning path (Guide me)
export default function StartDialogsHost({ tasks, find, tab, learn }) {
  return <Suspense fallback={null}>{tasks > 0 && <Tasks seq={tasks} />}{find > 0 && <Find seq={find} tab={tab} />}{learn > 0 && <Learn seq={learn} />}</Suspense>;
}
