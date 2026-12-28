// TASKS.csv #5958, #5977 — the match with the logs, both ways (modelCheck.js matchBothWays): a share of the metres logged as the units alone is 100 % for a model that
// calls everything that unit. Each line names its units, so it makes sense when copied. One source for the Result block and the guide's step 7, so the two always say the same.
// -> { lines: [{ text, share }], units: [text] }: share, the percentage on the line (null: not available); units, each unit's own two lines, when there are more
import { t as tr } from "./i18n.js";

const pct = (a, b) => (b > 0 ? Math.round((100 * a) / b) : null), sum = (list, k) => list.reduce((n, u) => n + u[k], 0), metres = (v) => Math.round(v).toLocaleString();
function unitLines(u) {
  const unit = u.unit, a = pct(u.matched, u.logged), b = pct(u.loggedAs, u.called);
  return [{ share: a, text: a != null ? tr("Logged as {unit}: {m} m, {pct}% modelled as {unit}", { unit, m: metres(u.logged), pct: a }) : tr("Logged as {unit}: no metres in the model, share not available", { unit }) },
    { share: b, text: b != null ? tr("Modelled as {unit}: {m} m, {pct}% logged as {unit}", { unit, m: metres(u.called), pct: b }) : tr("Modelled as {unit}: no logged metres, share not available", { unit }) }];
}
export function matchLines(last) {
  const list = last?.match || [];
  if (!list.length) return { units: [], lines: last?.matchedPct == null ? [] : [{ share: last.matchedPct, text: tr("{pct}% of the metres logged as the model's units are modelled as them. The other direction was not kept.", { pct: last.matchedPct }) }] }; // a result from before
  const checked = sum(list, "logged") > 0; // none: the logs do not name these units (a model from a map alone), so neither direction can be scored
  if (list.length === 1) return { units: [], lines: unitLines(list[0]).slice(0, checked ? 2 : 1) };
  const unit = list.length > 4 ? `${list.slice(0, 3).map((u) => u.unit).join(", ")} ${tr("and {n} more", { n: list.length - 3 })}` : list.map((u) => u.unit).join(", ");
  const all = { unit, logged: sum(list, "logged"), matched: sum(list, "matched"), called: sum(list, "called"), loggedAs: sum(list, "loggedAs") }, none = unitLines(all);
  if (!checked) return { units: [], lines: [none[0]] };
  const a = pct(all.matched, all.logged), b = pct(all.loggedAs, all.called);
  return { units: list.flatMap((u) => unitLines(u).map((l) => l.text)), lines: [{ share: a, text: tr("Logged as {units}: {m} m, {pct}% modelled as the same unit", { units: unit, m: metres(all.logged), pct: a }) },
    b != null ? { share: b, text: tr("Modelled as {units}: {m} m, {pct}% logged as the same unit", { units: unit, m: metres(all.called), pct: b }) } : none[1]] };
}
