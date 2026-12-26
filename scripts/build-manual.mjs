// TASKS.csv #4321 — build the user manual from the app's Help (src/help): static pages under website/help (English) and website/<lang>/help (es, pt-br, fr, ar),
// help.css, the sitemap's help entries and, with --pdf --out, the PDF (printed by Electron).
//   node scripts/build-manual.mjs            write the pages
//   node scripts/build-manual.mjs            write the pages (Node only, a second: this is all a Help edit needs; test/manual4321.test.mjs fails until you run it)
//   node scripts/build-manual.mjs --check    list what is stale and exit 1 (the test does this in the test run)
//   node scripts/build-manual.mjs --pdf --out <file.pdf> [--part guide|reference]   also print the PDF to <file.pdf> (needs Electron; about a minute). The PDF is NOT committed: it is
//     built and uploaded as a release asset (GeoStrix-User-Manual.pdf) at each release, and the website links https://github.com/Matt-Mendes-ai/geostrix/releases/latest/download/GeoStrix-User-Manual.pdf
// The pages are GENERATED: edit src/help, scripts/manual or the site's contact pages (the header and footer come from them), then run this.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { makeZip } from "./manual/zip.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(import.meta.url);
const lf = (s) => s.replace(/\r\n/g, "\n");
export const read = (rel) => lf(fs.readFileSync(path.join(ROOT, rel), "utf8"));

// bundle scripts/manual/site.jsx (JSX, CSS as text, JSON) to a temporary CommonJS file and load it
export async function loadSite() {
  const esbuild = require("esbuild");
  const out = path.join(os.tmpdir(), `geostrix-manual-${process.pid}-${Date.now()}.cjs`);
  await esbuild.build({
    entryPoints: [path.join(ROOT, "scripts/manual/site.jsx")], bundle: true, platform: "node", format: "cjs", outfile: out, logLevel: "error",
    loader: { ".js": "jsx", ".css": "text", ".txt": "text", ".json": "json" }, define: { "import.meta.env": "{}" }, absWorkingDir: ROOT,
  });
  try { return require(out); } finally { fs.rmSync(out, { force: true }); } // read whole by now; a timer never ran when the process ended first (#5840)
}

// the PDF: the book printed by Electron twice (the second time with each chapter's page number in the contents, read from the first PDF's bookmarks)
async function bookPages(pdfPath, chapters) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(fs.readFileSync(pdfPath)), useSystemFonts: true, verbosity: 0 }).promise;
  const pg = {}, outline = (await doc.getOutline()) || [];
  // Chromium writes a heading's text twice into its bookmark and, when the heading wraps, glues the lines together: so a bookmark belongs to the chapter whose first 24 letters it starts with
  const key = (t) => t.replace(/\s+/g, "").slice(0, 24);
  // the longest matching title wins, so "Section window" is not taken for "Section" (TASKS.csv #4428: the contents now list every tool)
  const walk = async (items) => { for (const it of items) { const c = chapters.filter((x) => key(it.title).startsWith(key(x.title)) && !(x.id in pg)).sort((a, b) => key(b.title).length - key(a.title).length)[0]; if (c && Array.isArray(it.dest)) pg[c.id] = (await doc.getPageIndex(it.dest[0])) + 1; if (it.items?.length) await walk(it.items); } };
  await walk(outline);
  return { pg, pages: doc.numPages };
}
export async function buildPdf(outFile, kind = "all") {
  const { site } = await buildFiles(); // sets up the styles; the book is built after the pages
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "geostrix-book-"));
  const book = site.buildBook({ kind, version: JSON.parse(read("package.json")).version, assets: { help: pathToFileURL(path.join(ROOT, "website/help")).href, site: pathToFileURL(path.join(ROOT, "website")).href } });
  const env = { ...process.env }; delete env.ELECTRON_RUN_AS_NODE; // set by some hosts: Electron would then run as plain Node
  const print = (pg, name) => {
    const html = path.join(dir, `${name}.html`), pdf = path.join(dir, `${name}.pdf`);
    fs.writeFileSync(html, book.html(pg));
    const r = spawnSync(require("electron"), [path.join(ROOT, "scripts/manual/pdf-main.cjs"), html, pdf], { stdio: "inherit", env: { ...env, GEOSTRIX_BOOK_PROFILE: path.join(dir, `profile-${name}`) } });
    if (r.status !== 0 || !fs.existsSync(pdf)) throw new Error("Electron could not print the manual");
    return pdf;
  };
  const first = await bookPages(print(null, "pass1"), book.chapters);
  const missing = book.chapters.filter((c) => !(c.id in first.pg));
  if (missing.length) throw new Error(`no bookmark for: ${missing.map((c) => c.title).join(", ")}`);
  const pdf = print(first.pg, "pass2"), second = await bookPages(pdf, book.chapters);
  if (JSON.stringify(second.pg) !== JSON.stringify(first.pg)) throw new Error("the page numbers moved when the contents were filled in");
  fs.mkdirSync(path.dirname(path.resolve(outFile)), { recursive: true });
  fs.copyFileSync(pdf, path.resolve(outFile));
  fs.rmSync(dir, { recursive: true, force: true });
  return { pages: second.pages, bytes: fs.statSync(path.resolve(outFile)).size };
}

// TASKS.csv #4329 — the tutorials' practice files: the five made-up CSVs of sample_data, as one ZIP on the site (they live in the installed app's hidden resources folder)
export const PRACTICE_ZIP = "website/help/files/geostrix-practice-files.zip";
export const PRACTICE_FILES = ["collars.csv", "survey.csv", "litho.csv", "alt.csv", "assay_wide.csv"];
export const practiceZip = () => makeZip(PRACTICE_FILES.map((name) => ({ name, data: Buffer.from(read(`sample_data/${name}`)) }))); // line ends as LF, so the ZIP is the same on every checkout

const MARK = ["  <!-- help:begin (generated by scripts/build-manual.mjs) -->", "  <!-- help:end -->"];
function sitemap(site, files) {
  const urls = Object.keys(files).filter((f) => f.endsWith(".html")).map((f) => f.replace(/^website/, ""));
  const block = [MARK[0], ...urls.map((u) => `  <url><loc>https://geostrix.com${u}</loc></url>`), MARK[1]].join("\n");
  const cur = read("website/sitemap.xml");
  const a = cur.indexOf(MARK[0]), b = cur.indexOf(MARK[1]);
  if (a >= 0 && b > a) return cur.slice(0, a) + block + cur.slice(b + MARK[1].length); // replace the old block between the markers
  return cur.replace("</urlset>", `${block}
</urlset>`);
}

// every generated text file: { "website/help/index.html": "...", ... }
export async function buildFiles() {
  const site = await loadSite();
  const files = site.buildSite(read);
  files["website/sitemap.xml"] = sitemap(site, files);
  return { files, site };
}

// a page the manual no longer makes (a tool hidden or renamed) must not stay on the site: the generated files under website/**/help/ that this run did not make
export function orphans(files) {
  const out = [], walk = (dir) => {
    for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
      const rel = `${dir}/${e.name}`;
      if (e.isDirectory()) { if (e.name !== "img" && e.name !== "files") walk(rel); } else if (/\.(html|json|js|css)$/.test(e.name) && !(rel in files)) out.push(rel);
    }
  };
  for (const d of ["website/help", ...["es", "pt-br", "fr", "ar"].map((l) => `website/${l}/help`)]) if (fs.existsSync(path.join(ROOT, d))) walk(d);
  return out;
}

export async function stale() {
  const { files } = await buildFiles();
  const bad = [];
  for (const [rel, text] of Object.entries(files)) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p) || lf(fs.readFileSync(p, "utf8")) !== text) bad.push(rel);
  }
  const zp = path.join(ROOT, PRACTICE_ZIP);
  if (!fs.existsSync(zp) || !fs.readFileSync(zp).equals(practiceZip())) bad.push(PRACTICE_ZIP);
  bad.push(...orphans(files).map((f) => `${f} (no longer made)`));
  return bad;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const args = process.argv.slice(2);
  if (args.includes("--check")) {
    const bad = await stale();
    if (bad.length) { console.error(`stale: ${bad.length} file(s), e.g. ${bad.slice(0, 5).join(", ")}\nrun: node scripts/build-manual.mjs`); process.exit(1); }
    console.log("the manual pages are up to date");
  } else {
    const { files } = await buildFiles();
    let n = 0;
    for (const [rel, text] of Object.entries(files)) {
      const p = path.join(ROOT, rel);
      fs.mkdirSync(path.dirname(p), { recursive: true });
      if (!fs.existsSync(p) || lf(fs.readFileSync(p, "utf8")) !== text) { fs.writeFileSync(p, text); n++; }
    }
    for (const f of orphans(files)) { fs.rmSync(path.join(ROOT, f)); n++; }
    const zp = path.join(ROOT, PRACTICE_ZIP), zip = practiceZip();
    if (!fs.existsSync(zp) || !fs.readFileSync(zp).equals(zip)) { fs.mkdirSync(path.dirname(zp), { recursive: true }); fs.writeFileSync(zp, zip); n++; }
    console.log(`manual: ${Object.keys(files).length + 1} files, ${n} written`);
    if (args.includes("--pdf")) {
      const out = args[args.indexOf("--out") + 1];
      if (!out || out.startsWith("--")) { console.error("usage: node scripts/build-manual.mjs --pdf --out <file.pdf>"); process.exit(2); }
      const part = args.includes("--part") ? args[args.indexOf("--part") + 1] : "all"; // TASKS.csv #4428: guide | reference | all
      if (!["all", "guide", "reference"].includes(part)) { console.error("--part is guide, reference or all"); process.exit(2); }
      const r = await buildPdf(out, part); console.log(`pdf: ${r.pages} pages, ${(r.bytes / 1e6).toFixed(2)} MB, ${path.resolve(out)}`);
    }
  }
}
