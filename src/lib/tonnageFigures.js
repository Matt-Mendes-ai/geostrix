// TASKS.csv #3284 / #5387 — Grade-tonnage's tonnes, metal and grades: three significant figures in the cell (a conceptual figure), the figure
// itself in the tooltip. Small values keep their figures: toLocaleString's three decimals showed 0.000123 as 0.
import { fmtNum } from "./i18n.js";

export const threeFigures = (v) => (v == null || !Number.isFinite(v) ? "—" : fmtNum(Number(v.toPrecision(3)), { maximumSignificantDigits: 3 }));
export const exactFigure = (v) => (v == null || !Number.isFinite(v) ? "—" : fmtNum(v, Math.abs(v) >= 100 ? { maximumFractionDigits: 1 } : { maximumSignificantDigits: 6 }));
