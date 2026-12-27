import { createContext } from "react";
// TASKS.csv #5779 — true around a panel whose settings are kept as they are until one is typed or chosen: there a number box that is only entered and left (or Enter in it), or
// the chosen button pressed again, writes nothing. A box shows a rounded number, so writing it back moved the element. Elsewhere a box writes what it shows, as before.
export const Untouched = createContext(false);
