// TASKS.csv #5389 — the one strict reader of a number written as text: a sign, decimals, an exponent. Number() also reads '0x10' as 16, '0b11' as
// 3 and '' as 0. A number passes as it is; anything else not so written is NaN.
export const decimal = (v) => (typeof v === "number" ? v : /^\s*[+-]?(\d+(\.\d*)?|\.\d+)(e[+-]?\d+)?\s*$/i.test(v ?? "") ? Number(v) : NaN);
