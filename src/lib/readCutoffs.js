// "50, 55; 60" -> [50, 55, 60]; anything that is not a number is dropped
// TASKS.csv #4186 — a comma is also the decimal mark of a pt / es / fr keyboard ('0,5' was two cut-offs, 0 and 5). The list is separated by ';', by spaces and by a comma
// followed by a space ('320, 480, 680', the box's own placeholder); a token that is two numbers with ONE comma between digits is a decimal ('0,5', '500,5'); a token with two
// or more commas ('320,480,680') is a list; a token that mixes the marks ('1.234,5', '1,234.5') is not guessed at: it is returned in `rejected`, for the box to say so.
// -> { values: [number], rejected: [text] }
export function readCutoffs(text) {
  const values = [], rejected = [];
  const plain = (t) => /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i.test(t);
  for (const raw of String(text || "").split(/[\s;]+/)) {
    const t = raw.replace(/^,+|,+$/g, "");
    if (t === "") continue;
    if (!t.includes(",")) { if (plain(t)) values.push(Number(t)); else rejected.push(t); continue; }
    const parts = t.split(",");
    if (parts.length === 2 && /^[+-]?\d+$/.test(parts[0]) && /^\d+$/.test(parts[1])) { values.push(Number(`${parts[0]}.${parts[1]}`)); continue; } // a decimal comma
    if (parts.length > 2 && parts.every(plain)) { for (const p of parts) values.push(Number(p)); continue; } // '320,480,680': a list typed without spaces
    rejected.push(t);
  }
  return { values: values.filter((v) => Number.isFinite(v)), rejected };
}
