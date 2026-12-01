// TASKS.csv #3588 (6) (Fireweed rehearsal, Macpass) — which north a survey's azimuths were measured from was said once, in the import notice; a reopened
// project showed it nowhere and did not keep it. The import now records it on the project (project.azimuthNorth[target] = { ref, date }; saved with
// the project file as part of `project`, like dataCredit: old files simply have no such key), and the Survey row's tooltip reads it back.
import { t as tr } from "./i18n.js";

// TASKS.csv #4299 (Kendal review) — the collar table's azimuth heading and footnote from what the import recorded (the collars' own record, else the survey's): 'Azimuth (grid)'
// is true when a north was recorded (the import converts to grid), with a line for a true or magnetic north; with none recorded the heading does not claim a grid
// -> { grid: a north was recorded (the heading may say grid), note: the footnote line or '' }
export function collarAzimuthLabels(azimuthNorth) {
  const k = azimuthNorth?.collars?.ref ? "collars" : "survey", a = azimuthNorth?.[k];
  if (!a?.ref) return { grid: false, note: tr("North not recorded: read as grid.") };
  return { grid: true, note: a.ref === "grid" ? "" : azimuthNorthText({ azimuthNorth }, k).trim() };
}

export function azimuthNorthText(project, target = "survey") {
  const a = project?.azimuthNorth?.[target];
  if (!a?.ref) return "";
  if (a.ref === "magnetic") return " " + tr("Azimuths were read from magnetic north ({date}) and converted to grid north.", { date: a.date || "?" });
  if (a.ref === "true") return " " + tr("Azimuths were read from true north and converted to grid north.");
  return " " + tr("Azimuths were read as grid north (no conversion).");
}
