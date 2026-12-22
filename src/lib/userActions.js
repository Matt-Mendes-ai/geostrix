// TASKS.csv #5351 — counts what the person does (click, key, file drop), so the messages one action raises can be told from a later action's.
// Listens before React's own handlers (capture), so a click is counted before the messages it raises.
let count = 0;
const bump = () => { count++; };
export function watchUserActions(target) {
  for (const type of ["click", "keydown", "drop"]) target.addEventListener(type, bump, true);
}
export const userActions = () => count;
if (typeof window !== "undefined") watchUserActions(window);
