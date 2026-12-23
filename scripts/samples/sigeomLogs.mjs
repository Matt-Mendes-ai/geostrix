// The logs in SIGEOM's "Forage diamant" file: up to ten units a hole, PROFn the BOTTOM of unit n and LITHn its codes. A unit can name
// several rocks ("V1B,[PP],QZ-V2J"): the first code is the main one, and the whole text is kept beside it.
// (an entry that begins with a word, "Zone" or "Sulfures", names no code)
export const mainCode = (text) => { const c = String(text ?? "").trim().match(/^[A-Za-z0-9]*/)[0]; return /[a-z]{2}/.test(c) ? "" : c; };

// one record of the file -> { rows: [{ from, to, code, text }], left: units left out because their depth does not go below the one above }
export function logIntervals(record) {
  const rows = [];
  let top = 0, left = 0;
  for (let i = 1; i <= 10; i++) {
    const to = Number(String(record[`PROF${i}`] ?? "").trim() || NaN), text = String(record[`LITH${i}`] ?? "").trim();
    if (!(to > top)) { if (text) left++; continue; }
    if (text) rows.push({ from: top, to, code: mainCode(text), text });
    top = to; // a depth with no code is unlogged ground: the next unit starts under it
  }
  return { rows, left };
}
