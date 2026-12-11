// TASKS.csv #4321 — Electron main process that prints the manual's book (an HTML file) to a PDF with Chromium's own print engine:
//   electron scripts/manual/pdf-main.cjs <book.html> <out.pdf>
// The page size, margins, running footer and page numbers come from the book's CSS (@page book, in help.css); the document outline gives the PDF's bookmarks.
const { app, BrowserWindow } = require("electron");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const [html, out] = process.argv.slice(process.argv.findIndex((a) => /pdf-main\.cjs$/.test(a)) + 1);
app.commandLine.appendSwitch("disable-gpu");
const profile = process.env.GEOSTRIX_BOOK_PROFILE || fs.mkdtempSync(path.join(os.tmpdir(), "geostrix-book-profile-")); // a throwaway profile: never the installed app's (build-manual.mjs passes one inside its own temporary folder and removes it after this process has exited)
app.setPath("userData", profile);
app.whenReady().then(async () => {
  try {
    const win = new BrowserWindow({ show: false, width: 1000, height: 1300, webPreferences: { sandbox: true, contextIsolation: true, javascript: true } });
    await win.loadFile(html);
    await win.webContents.executeJavaScript("document.fonts.ready.then(() => Promise.all([...document.images].map((i) => (i.complete ? 1 : new Promise((r) => { i.onload = i.onerror = r; })))))");
    // Chromium stores a WebP in the PDF as raw pixels (the book grew from 3.5 to 10 MB); a JPEG it stores as is. So the screenshots are re-encoded to JPEG first.
    await win.webContents.executeJavaScript(`Promise.all([...document.images].filter((i) => /\.webp$/.test(i.src)).map(async (i) => {
      const c = document.createElement("canvas"); c.width = i.naturalWidth; c.height = i.naturalHeight;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(i, 0, 0);
      await new Promise((r) => { i.onload = i.onerror = r; i.src = c.toDataURL("image/jpeg", 0.82); });
    }))`);
    const pdf = await win.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true, displayHeaderFooter: false, generateDocumentOutline: true, generateTaggedPDF: true });
    fs.writeFileSync(out, pdf);
    if (!process.env.GEOSTRIX_BOOK_PROFILE) try { fs.rmSync(profile, { recursive: true, force: true }); } catch { /* Electron may still hold a file: the system temp folder is cleaned anyway */ }
    app.exit(0);
  } catch (e) { console.error(e); app.exit(1); }
});
