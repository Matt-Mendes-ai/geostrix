// TASKS.csv #5720 — a block estimate or a grade-tonnage table inside a solid whose own volume is withheld may count its blocks (the user asked for
// them), but says in one line that the solid has no volume of its own, and why. The file's line is withoutFigures.js withheldSolid (English).
import { t as tr } from "./i18n.js";
import { withheldWhy, wallShareOf } from "./paneSteps.js";

// how much of a shell is closed at the search radius (said by ShellNotLimiting.jsx too)
export const wallText = (share) => tr("{p}% of it lies on its search or reach limit, not on a grade boundary.", { p: Math.round(100 * share) });

// TASKS.csv #5721 — the reach limit cut away part of a halo or closed body between holes that all hit it (lib/cutBetweenHoles.js, from 5 %): one
// sentence, for the run's messages, the body's card, the Alteration pane's result and the guided card. It says to compare, not that the body will
// be whole: on wide lines the search is too short as well.
export const limitCutText = (params) => (params?.reachCutBetween > 0
  ? tr("Limit reach cut away {p}% between holes that all hit the body: switch it off and compare.", { p: Math.round(100 * params.reachCutBetween) }) : null);

// surface: { name, closure, params } -> the line | null (its volume is not withheld)
export function withheldText(surface) {
  const why = withheldWhy(surface), p = surface?.params || {};
  if (!why) return null;
  const reason = why === "far" ? tr("Over {d} m from logs", { d: Math.round(p.farFromLogs?.beyondM ?? p.volumeWithheldBeyondM ?? 50) })
    : why === "one" ? tr("One hole gives no spacing: no reach limit, no volume.")
    : why === "wall" ? (wallShareOf(surface) > 0 ? wallText(wallShareOf(surface)) : "")
    : tr("Misses its samples");
  return `${tr("{name}: no volume.", { name: surface.name })} ${reason}`.trim().replace(/([^.؟。])$/, "$1.");
}
