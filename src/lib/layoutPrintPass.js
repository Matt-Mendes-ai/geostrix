// TASKS.csv #2303 (Matt's option (b), 2026-11-09) — the viewports are captured at 200 dpi for the page (a shorter stall) and rendered again at
// 300 dpi for an export: one batch item per viewport of the pages printed, each with what its capture was made from (its theme, or for a
// theme-less capture the view it was captured with; true scale or not, its scale, the frame size it was captured at and its centre).
// -> [{ pageId, elementId, themeId, viewState, trueScale, fixedScale, elementW, elementH, centreWorld, dpi: 300, printPass: true }]
import { metresPerPagePx, frameResized, coverScale } from "./layoutGeometry.js";
import { printKey } from "./captureScale.js";
export const PRINT_DPI = 300, PAGE_DPI = 200;
// TASKS.csv #4762 — a frame enlarged and not captured again draws its picture scaled up to cover it (#3965): that factor, 1 otherwise
const enlargedBy = (el) => (frameResized(el) ? coverScale(el.w, el.h, el.capW, el.capH) : 1);
// TASKS.csv #4761 — the projection of the picture the frame shows: el.trueScale may carry a choice still waiting on its capture
const capturedProjection = (el) => !!(el.capturedTrueScale ?? el.trueScale);
export function printPassItems(pages) {
  const items = [];
  for (const pg of pages || []) for (const el of pg.elements || []) {
    if (el?.type !== "viewport" || !el.src) continue;
    // TASKS.csv #4761 — the last capture's scale (a fixed 1 : N, else its metres per page px), never one asked for and not captured;
    // el.fixedScale only for an old capture that recorded no extent
    const trueScale = capturedProjection(el), measured = metresPerPagePx(el);
    const scale = el.capturedFixedScale > 0 ? el.capturedFixedScale : !measured && el.fixedScale > 0 ? el.fixedScale : null;
    const tw = el.targetWorld && Number.isFinite(el.targetWorld.x) && Number.isFinite(el.targetWorld.y) ? { x: el.targetWorld.x, y: el.targetWorld.y } : null;
    // TASKS.csv #3965 — without a fixed scale, at the metres per page px the page shows (a frame captured again after a resize framed more ground than its camera does)
    const mPerPx = trueScale && scale ? null : measured;
    items.push({ pageId: pg.id, elementId: el.id, themeId: el.themeId || null, viewState: el.themeId ? null : el.viewState || null, trueScale, fixedScale: trueScale ? scale : null, ...(mPerPx ? { mPerPx } : {}), elementW: el.capW > 0 ? el.capW : el.w, elementH: el.capH > 0 ? el.capH : el.h, centreWorld: trueScale ? tw : null, dpi: Math.round(PRINT_DPI * enlargedBy(el)) /* #4762 — 300 dpi at the size it prints */, printPass: true });
  }
  return items;
}
// TASKS.csv #4769 — the pages an export prints: a PNG the open page only, a PDF all of them. Chosen once, for every check before the
// export and for the print pass, so a PNG is not held up by another page's legend.
export const exportPageSet = (pages, activeId, kind) => (kind === "png" ? (pages || []).filter((pg) => pg.id === activeId) : pages);
// the pages as the print root draws them: each viewport with its print-pass image when it has one, described by its capture
function asPrinted(el, src) {
  if (el.type !== "viewport") return el;
  const trueScale = capturedProjection(el), patch = {};
  if (src) patch.src = src;
  if (trueScale !== !!el.trueScale) patch.trueScale = trueScale; // #4761
  const k = enlargedBy(el);
  if (k > 1 && el.src) {
    // TASKS.csv #4762 — the enlarged picture as a capture of the size it prints at, so its caption, bar and grid read the scale on the sheet
    patch.capW = el.capW * k; patch.capH = el.capH * k;
    if (el.capturedFixedScale > 0) patch.fixedScale = patch.capturedFixedScale = Math.round(el.capturedFixedScale / k);
  }
  return Object.keys(patch).length ? { ...el, ...patch } : el;
}
export function pagesWithPrintSrcs(pages, printSrcs) {
  let changed = false;
  const out = (pages || []).map((pg) => {
    const elements = (pg.elements || []).map((el) => asPrinted(el, printSrcs?.[printKey(pg.id, el.id)]));
    if (elements.every((el, i) => el === pg.elements[i])) return pg;
    changed = true;
    return { ...pg, elements };
  });
  return changed ? out : pages;
}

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
