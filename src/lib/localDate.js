// TASKS.csv #2310 / #2358 — today's date on the local calendar (yyyy-mm-dd), as {date} prints it. new Date().toISOString().slice(0, 10)
// is the UTC date: tomorrow from 16:00 in British Columbia, yesterday in the morning in Western Australia.
export function localDate(d = new Date()) {
  const p2 = (v) => String(v).padStart(2, "0");
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
}
// TASKS.csv #5871 — the same instant with this computer's clock first: "2026-12-26T17:06:00-07:00", for the header of a file a person opens. A stored
// UTC time ("2026-12-27T00:06:00.000Z") is turned into it too; any other text (a date alone, "") is given back as it is.
export function localStamp(v = new Date()) {
  const d = v instanceof Date ? v : /^\d{4}-\d\d-\d\dT\d\d:\d\d(:\d\d(\.\d+)?)?Z$/.test(v) ? new Date(v) : null;
  if (!d || Number.isNaN(d.getTime())) return v;
  const p2 = (n) => String(n).padStart(2, "0"), z = -d.getTimezoneOffset(), a = Math.abs(z);
  return `${localDate(d)}T${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}${z < 0 ? "-" : "+"}${p2(Math.floor(a / 60))}:${p2(a % 60)}`;
}
// a stored time as it is shown: its day, and its day and minute
export const shownDay = (v) => String(localStamp(v ?? "")).slice(0, 10);
export const shownMinute = (v) => { const s = localStamp(v); return s === v ? v : s.slice(0, 16).replace("T", " "); };
