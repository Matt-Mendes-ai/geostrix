// TASKS.csv #5344 (Matt, 2026-12-22) — the P10 - P90 range of a geoML grade run. The add-on up to 0.1.8 made it with the grade, without the variance geoML's inducing
// points leave out, and it was far too narrow (it held the true grade of a block about half of the time, not 80 %). It is now a second prediction of the same
// trained model with that variance (add-on 0.1.9, feature "grade_range"), asked for by a tick, and what it makes carries RANGE_METHOD in its params. Pure.
import { isGeomlSpread } from "./blockModelExport.js";

export const RANGE_METHOD = "full variance";
// a spread model or a P10 / P90 shell from before: its card says so. The mean shell and the grade are right as they are
const isRangeShell = (s) => /^P[19]0 of /.test(String(s?.params?.shellOf || "")) && /geoML/.test(String(s?.params?.tool || ""));
// TASKS.csv #5346 (Matt, 2026-12-23) — "trainedRangeM" was the longest axis of geoML's transform, not the range the model uses: that is the axes times a factor the
// model learns per axis, sent as in_use from the next add-on on. What is stored now: the range in use when the add-on sends it, and the distance from a sample
// the blocks were kept within, which is what the old figure does. report: the job's "range"; within: that distance.
export const rangeParams = (report, within) => ({ startingRangeM: report?.start ?? within, rangeInUseM: report?.in_use?.length === 3 ? `${report.in_use.map((v) => Math.round(v)).join(" / ")} (longest / middle / shortest axis)` : null, blocksWithinM: within });
export const isNarrowRange = (m) => m?.params?.rangeMethod !== RANGE_METHOD && (isGeomlSpread(m) || isRangeShell(m));
