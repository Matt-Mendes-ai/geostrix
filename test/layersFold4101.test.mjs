// TASKS.csv #4101 (side 3's audit: the 3D View Layers sidebar was 201 words / 160 controls / 3.1 screens on wa_uranium) put the hole labels, the collar size, the
// drawing style and the assay element picker in one fold, "More display options". Since #5945 each is in the card of what it draws: the Collars row's and the Assays
// row's. Folded, not hidden: pinned here are what each card holds, what stays in view, that the elements are open while none is chosen, and that open / closed is
// remembered per computer under the same key, never in the project.
import { viewerWithSidebar } from "./helpers/viewerSource.mjs"; // TASKS.csv #5349
import { test } from "node:test";
import assert from "node:assert/strict";

const viewer = viewerWithSidebar();
const row = (id) => { const a = viewer.indexOf(`<ListRow id="${id}"`); assert.ok(a > 0 && viewer.split(`<ListRow id="${id}"`).length === 2, `one ${id} row`); const b = viewer.indexOf(">\n", viewer.indexOf("eye={{", a)); return { head: viewer.slice(a, b), card: viewer.slice(b, viewer.indexOf("</ListRow>", a)) }; };

test("the Collars card: hole labels, the collar size and the drawing style; the Assays card: the element picker", () => {
  const c = row("collars"), a = row("assays");
  for (const needle of ['aria-label={tr("Hole labels")}', "setHoleLabelMode(e.target.value)", "<CollarSizeControl", "<LightDrawingControl"]) assert.ok(c.card.includes(needle), needle);
  assert.ok(c.head.includes("collarsOff: !f.collarsOff"), "the Collars switch is the row's eye");
  for (const needle of ['placeholder={tr("Filter elements")}', "toggleAssayElement(e.symbol)", "setAssayStyleModalSymbol(e.symbol)", "<AssayBarsToggle", "setAssayDisplayElements([])", 'tr("Clear")']) assert.ok(a.card.includes(needle), needle);
});

test("in view with the cards closed: the assays' eye and count, and which elements are on", () => {
  const a = row("assays").head;
  for (const needle of ['tr("Hide all assay elements")', "fmtNum(assays.length)", "sub={shownText}"]) assert.ok(a.includes(needle), needle);
  assert.match(viewer, /const shownText = assayDisplayElements\.length === 0 \? tr\("No elements selected"\)[^\n]*assayDisplayElements\.slice\(0, 6\)\.join\(", "\)/);
});

test("the elements are open while none is chosen; the user's own choice is saved per computer, not in the project", () => {
  assert.match(viewer, /useState\(\(\) => rememberedMoreDisplay\(\) \?\? assayDisplayElements\.length === 0\)/);
  assert.match(viewer, /MORE_DISPLAY_KEY = "geostrix\.viewer\.moreDisplayOpen"/);
  assert.match(viewer, /const flipAssays = [^\n]*localStorage\.setItem\(MORE_DISPLAY_KEY, assayOpen \? "0" : "1"\)/);
});
