// TASKS.csv #5217 B4b — the 3D View's error messages: what happened and to what, a step that works, the program's own words behind More.
import { describeError } from "./describeError.js";
import { surveyKey } from "./geophysSurveys.js";
import { t as tr } from "./i18n.js";

const once = (list) => [...new Set(list)];
const named = (errors) => once(errors.map((e) => e.id || "—")).slice(0, 3).join(" · ");
const told = (errors) => ({ message: errors.map((e) => `${e.id || "—"}: ${e.message}`).join("\n") });
const surveys = (rows) => once(rows.map(surveyKey)).slice(0, 3).join(" · ");

export const assayMarkersFailed = (errors) => describeError({ what: tr("{errors} hole(s) failed to draw assay markers: {v}", { errors: once(errors.map((e) => e.id)).length, v: named(errors) }),
  next: tr("Check the file and try again."), details: told(errors) });
export const surfaceSamplesFailed = (errors) => describeError({ what: tr("{errors} surface sample(s) failed to render: {v}", { errors: errors.length, v: named(errors) }),
  next: tr("Check the file and try again."), details: told(errors) });
export const surveyPointsNotLoaded = (rows, err) => describeError({ what: tr("The survey points could not be drawn: {v}", { v: surveys(rows) }),
  next: tr("Restart GeoStrix."), details: { message: String(err?.message || err) } });
export const surveyPointsNotDrawn = (rows, err) => describeError({ what: tr("{errors} geophysics point(s) failed to render: {v}", { errors: rows.length, v: surveys(rows) }),
  next: tr("Check the file and try again."), details: { message: String(err?.message || err) } });
export const renameRefused = (bad, hole, next) => describeError({ what: tr(bad === "exists" ? "Can't rename {hole}: a hole called {next} already exists." : "Can't rename {hole}: the new id is empty.", { hole, next }),
  next: tr("Try another id.") });
