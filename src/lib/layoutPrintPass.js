// TASKS.csv #2303 (Matt's option (b), 2026-11-09) — the viewports are captured at 200 dpi for the page (a shorter stall) and rendered again at
// 300 dpi for an export: one batch item per viewport of the pages printed, each with what its capture was made from (its theme, or for a
// theme-less capture the view it was captured with; true scale or not, its scale, the frame size it was captured at and its centre).
// -> [{ pageId, elementId, themeId, viewState, trueScale, fixedScale, elementW, elementH, centreWorld, dpi: 300, printPass: true }]
import { metresPerPagePx } from "./layoutGeometry.js";
export const PRINT_DPI = 300, PAGE_DPI = 200;
export function printPassItems(pages) {
  const items = [];
  for (const pg of pages || []) for (const el of pg.elements || []) {
    if (el?.type !== "viewport" || !el.src) continue;
    const trueScale = !!el.trueScale, scale = el.capturedFixedScale > 0 ? el.capturedFixedScale : el.fixedScale > 0 ? el.fixedScale : null;
    const tw = el.targetWorld && Number.isFinite(el.targetWorld.x) && Number.isFinite(el.targetWorld.y) ? { x: el.targetWorld.x, y: el.targetWorld.y } : null;
    // TASKS.csv #3965 — without a fixed scale, at the metres per page px the page shows (a frame captured again after a resize framed more ground than its camera does)
    const mPerPx = trueScale && scale ? null : metresPerPagePx(el);
    items.push({ pageId: pg.id, elementId: el.id, themeId: el.themeId || null, viewState: el.themeId ? null : el.viewState || null, trueScale, fixedScale: trueScale ? scale : null, ...(mPerPx ? { mPerPx } : {}), elementW: el.capW > 0 ? el.capW : el.w, elementH: el.capH > 0 ? el.capH : el.h, centreWorld: trueScale ? tw : null, dpi: PRINT_DPI, printPass: true });
  }
  return items;
}
// TASKS.csv #4769 — the pages an export prints: a PNG the open page only, a PDF all of them. Chosen once, for every check before the
// export and for the print pass, so a PNG is not held up by another page's legend.
export const exportPageSet = (pages, activeId, kind) => (kind === "png" ? (pages || []).filter((pg) => pg.id === activeId) : pages);
// the pages as the print root draws them: each viewport with its print-pass image when it has one
export const pagesWithPrintSrcs = (pages, printSrcs) => (printSrcs && Object.keys(printSrcs).length ? (pages || []).map((pg) => ({ ...pg, elements: (pg.elements || []).map((el) => (el.type === "viewport" && printSrcs[el.id] ? { ...el, src: printSrcs[el.id] } : el)) })) : pages);

// TASKS.csv #4766 — the print sheets' pictures, decoded before anything is made of them. One that fails is tried again, a viewport's 300 dpi
// image giving way to its page image; what still fails is returned once per element, for the export to name (it used to be passed over and
// the file reported as done). pages: the pages printed, in the sheets' order, each element with its own src. -> { missing: [{ page, el }], fromPage }
export async function decodePrintImages(root, pages) {
  const decodes = (img) => img.decode().then(() => true, () => false);
  const missing = new Map(), fromPage = new Set();
  const sheets = [...(root?.querySelectorAll(".ge-print-page") || [])];
  const read = await Promise.all(sheets.flatMap((sheet, i) => [...sheet.querySelectorAll("img")].map(async (img) => {
    if (await decodes(img)) return null;
    const page = pages[i], id = img.closest("[data-el-id]")?.getAttribute("data-el-id"), el = page?.elements?.find((e) => e.id === id);
    const src = img.getAttribute("src"), own = el?.type === "viewport" ? el.src : null;
    if (own || src) img.src = own || src; // setting it again loads it again
    return { key: `${page?.id}|${id}`, page, el, ok: await decodes(img), swapped: !!own && own !== src };
  })));
  for (const r of read) if (r && !r.ok) missing.set(r.key, { page: r.page, el: r.el }); else if (r?.swapped) fromPage.add(r.key);
  return { missing: [...missing.values()], fromPage: fromPage.size };
}
