// TASKS.csv #3754 (7) / #5152 (audit 40, GS-489) — the elements a metal equivalent is made of. A smelter penalizes As, Sb, Bi and Hg: nobody is paid for them, so the price form has no row for one, and
// the equivalent must not ask for (or silently use) a price and recovery of one either: the form's rows, the readiness check and the calculation all read this ONE list. A penalty element stays
// available as a report column ('Also show'). The primary element is always in the list (an equivalent of As itself is the user's call). LOI is not a metal.
import { isLoiHeader } from "./geochem.js";

export const PENALTY_ELEMENTS = new Set(["As", "Sb", "Bi", "Hg"]);

// symbol: the primary; extras: the 'Also show' elements -> the payable symbols, the primary first
export const payableSymbols = (symbol, extras = []) => [symbol, ...extras].filter((s, i, a) => a.indexOf(s) === i && !isLoiHeader(s) && (s === symbol || !PENALTY_ELEMENTS.has(s)));
