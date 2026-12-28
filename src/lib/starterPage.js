// TASKS.csv #5934 — is this Layout page the app's own first page, untouched? A sheet made while it is open takes its place, so a PDF does not begin with an
// empty page (one Undo brings it back). "Page 1" is the name the app gives it (projectFields.js, store deleteLayoutPage); a page added with + is Page 2 or
// later, and is the user's. Anything else about it that is not exactly the starter's (its paper too), or that cannot be told, keeps the page.
// credit: the credit line printed now (a long one moves the scale bar and the credit up, layoutCredits.js refitStarter).
import { DEFAULT_LAYOUT_ELEMENTS } from "./projectFields.js";
import { DEFAULT_PAGE_FORMAT, pageFormatOf } from "./pageFormats.js";
import { starterLayout } from "./layoutCredits.js";

const same = (a, b) => Object.keys({ ...a, ...b }).every((k) => a?.[k] === b[k] || (typeof b[k] === "number" && Math.abs(a?.[k] - b[k]) <= 1 && "xyw".includes(k)));

export function untouchedStarter(page, credit = "") {
  if (!page || page.name !== "Page 1" || page.sheet || page.batch || page.elements?.length !== DEFAULT_LAYOUT_ELEMENTS.length) return false;
  const f = pageFormatOf(page);
  if (f.size !== DEFAULT_PAGE_FORMAT.size || f.orientation !== DEFAULT_PAGE_FORMAT.orientation) return false;
  return [{}, starterLayout(f, credit)].some((at) => DEFAULT_LAYOUT_ELEMENTS.every((el, i) => same(page.elements[i], { ...el, ...at[el.id] })));
}
