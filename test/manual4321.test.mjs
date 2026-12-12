// TASKS.csv #4321 — the user manual (website/help/ in five languages and a PDF) is generated from the in-app Help (src/help/content.js) by
// scripts/build-manual.mjs. A Help edit that is not followed by `node scripts/build-manual.mjs` fails here, so the manual and the Help never drift.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { stale, buildFiles, PRACTICE_ZIP, PRACTICE_FILES } from "../scripts/build-manual.mjs";
import { readZip } from "../scripts/manual/zip.mjs";
import { PAGES } from "../src/help/content.js";
import { AREA_SHOTS } from "../scripts/manual/areaShots.js";
import { TUTORIALS } from "../scripts/manual/tutorials.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/\r\n/g, "\n");
const DIRS = { en: "website/", es: "website/es/", pt: "website/pt-br/", fr: "website/fr/", ar: "website/ar/" };

test("#4321 the generated pages equal what is on disk (run: node scripts/build-manual.mjs)", async () => {
  const bad = await stale();
  assert.deepEqual(bad, [], `stale generated files: ${bad.slice(0, 5).join(", ")} — run: node scripts/build-manual.mjs --pdf`);
});

test("#4321 every Help page is in every language's manual, each with its area page; Arabic is right to left", async () => {
  const { files, site } = await buildFiles();
  for (const [code, dir] of Object.entries(DIRS)) {
    assert.ok(files[`${dir}help/index.html`], `${code} index`);
    assert.ok(files[`${dir}help/${site.TERMS_FILE}`], `${code} terms page`);
    const all = Object.entries(files).filter(([f]) => f.startsWith(`${dir}help/`) && f.endsWith(".html")).map(([, t]) => t).join("\n");
    for (const p of PAGES.filter((x) => !site.WEB_HIDDEN.has(x.id))) assert.ok(all.includes(`id="${p.id}"`), `${code}: page ${p.id} is missing`);
    assert.match(files[`${dir}help/index.html`], code === "ar" ? /<html lang="ar" dir="rtl">/ : new RegExp(`<html lang="${code === "pt" ? "pt-BR" : code}"`), `${code} html tag`);
    for (const t of TUTORIALS) assert.ok(files[`${dir}help/tutorial-${t.id}.html`], `${code}: tutorial ${t.id}`);
  }
});

test("#4321 the pages are CSP-clean: no inline style, no inline script, no inline handler (#4326: only /help/help.js, from the site itself)", async () => {
  const { files } = await buildFiles();
  for (const [rel, text] of Object.entries(files)) {
    if (!rel.includes("/help/") || !rel.endsWith(".html")) continue;
    assert.ok(!/\sstyle=/.test(text), `${rel} has an inline style`);
    for (const m of text.matchAll(/<script[^>]*>/gi)) assert.equal(m[0], '<script src="/help/help.js" defer>', `${rel} has a script other than /help/help.js`);
    assert.ok(!/<script[^>]*>\s*\S/i.test(text.replace(/<script src="\/help\/help\.js" defer><\/script>/g, "")), `${rel} has an inline script`);
    assert.ok(!/\son[a-z]+=/i.test(text), `${rel} has an inline handler`);
  }
});

test("#4321 links inside the manual resolve (pages, anchors and screenshots)", async () => {
  const { files } = await buildFiles();
  const anchors = (text) => new Set([...text.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  for (const [rel, text] of Object.entries(files)) {
    if (!rel.includes("/help/") || !rel.endsWith(".html")) continue;
    for (const m of text.matchAll(/(?:href|src)="([^"]+)"/g)) {
      const u = m[1];
      if (/^(https?:|mailto:|#)/.test(u)) { if (u === "#main") assert.ok(anchors(text).has("main"), `${rel} #main`); continue; }
      const [p, hash] = u.split("#");
      const target = p.endsWith("/") ? `website${p}index.html` : `website${p}`;
      if (p.startsWith("/help/img/")) { assert.ok(fs.existsSync(path.join(ROOT, target)), `${rel}: ${u} does not exist`); continue; }
      if (/\.(png|ico|webp|css|pdf|svg|zip)$/.test(p)) { assert.ok(fs.existsSync(path.join(ROOT, target)), `${rel}: ${u} does not exist`); continue; }
      const t = files[target] ?? (fs.existsSync(path.join(ROOT, target)) ? read(target) : null);
      assert.ok(t != null, `${rel}: ${u} points at a page that is not there`);
      if (hash) assert.ok(anchors(t).has(hash), `${rel}: ${u} points at a missing anchor`);
    }
  }
});

test("#4321 tutorials: every screenshot exists, is a small WebP, and no restricted BC sample is used", () => {
  assert.equal(TUTORIALS.length, 13);
  const ids = new Set(PAGES.map((p) => p.id));
  for (const t of TUTORIALS) {
    assert.ok(t.title && t.lead && t.sample && t.done && t.steps.length >= 5, `${t.id} is complete`);
    for (const r of t.related) assert.ok(ids.has(r), `${t.id}: related page ${r} is not a Help page`);
    for (const s of t.steps) {
      assert.ok(s.text && !/\s$/.test(s.text), `${t.id}: a step has no text`);
      if (!s.shot) continue;
      assert.ok(s.alt, `${t.id}: ${s.shot} has no alt text`);
      const f = path.join(ROOT, "website/help/img", s.shot);
      assert.ok(fs.existsSync(f), `${t.id}: ${s.shot} is missing`);
      assert.ok(s.shot.endsWith(".webp") && fs.readFileSync(f).subarray(8, 12).toString() === "WEBP", `${s.shot} is not WebP`);
      assert.ok(fs.statSync(f).size < 100_000, `${s.shot} is ${fs.statSync(f).size} bytes: keep screenshots under 100 kB`);
    }
    const text = JSON.stringify(t);
    assert.ok(!/harry|silvertip|perk.?rocky|woodjam/i.test(text), `${t.id} names a BC sample that GeoStrix may not ship (TASKS.csv #3100)`);
    if (/Macpass/.test(text)) assert.ok(t.credit && /Macpass/i.test(t.credit), `${t.id} uses Macpass without its credit line`);
    if (/WA /.test(text)) assert.ok(/Creative Commons Attribution 4\.0/.test(t.credit || "") && /does not endorse/.test(t.credit), `${t.id} uses a WA sample without its licence and non-endorsement line`);
  }
  // the pictures: the tutorials' (img/<name>.webp) and the pages' own (`shot`, img/<area>/<name>.webp, src/help/content.js)
  const walk = (d, rel = "") => fs.readdirSync(path.join(d, rel), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d, `${rel}${e.name}/`) : [`${rel}${e.name}`]));
  const imgs = walk(path.join(ROOT, "website/help/img"));
  // a tutorial's `get` picture may be its own (Tutorial 1's, #4422)
  const used = new Set([...TUTORIALS.flatMap((t) => [t.get?.shot, ...t.steps.map((s) => s.shot)]), ...PAGES.flatMap((p) => [].concat(p.shot || []).map((x) => x.src)), ...Object.values(AREA_SHOTS).map((x) => x.src)].filter(Boolean)); // an area's own shot too (#4406)
  assert.deepEqual(imgs.filter((f) => !used.has(f)), [], "an image no tutorial uses is shipped on the website");
  assert.ok(imgs.reduce((n, f) => n + fs.statSync(path.join(ROOT, "website/help/img", f)).size, 0) < 1_500_000, "the screenshots together are over 1.5 MB");
});

test("#4321 every manual string has an es, pt, fr and ar translation", async () => {
  const { site } = await buildFiles();
  assert.deepEqual(site.missingTranslations(), [], "add these to scripts/manual/locales/*.json (English text is the key)");
});

test("#4321 the find-it links: start-screen card, Help menu, website nav and download sections", () => {
  const link = read("src/components/ManualLink.jsx"), main = read("electron/main.js");
  const dirs = (s) => JSON.stringify([...s.matchAll(/(\w+): "([^"]*\/)"/g)].map((m) => [m[1], m[2]]));
  const a = link.match(/MANUAL_DIRS = (\{[^}]*\})/)[1], b = main.match(/const MANUAL_DIRS = (\{[^}]*\})/)[1];
  assert.equal(dirs(a), dirs(b), "src/components/ManualLink.jsx and electron/main.js disagree about the manual folders");
  assert.match(read("src/modules/ViewerModule.jsx"), /<ManualLink \/>/);
  assert.match(main, /L\("User manual \(online\)"\)/);
  for (const dir of Object.values(DIRS)) {
    for (const f of ["index.html", "contact.html", "privacy.html"]) {
      const t = read(`${dir}${f}`);
      assert.match(t, /href="\/(?:[a-z-]+\/)?help\/"/, `${dir}${f} has no Manual link in the nav`);
    }
    for (const f of ["GeoStrix-Getting-Started.pdf", "GeoStrix-Reference.pdf", "GeoStrix-User-Manual.pdf"]) {
      assert.ok(read(`${dir}index.html`).includes(`https://github.com/Matt-Mendes-ai/geostrix/releases/latest/download/${f}`), `${dir}index.html does not link ${f}`);
      assert.ok(read(`${dir}help/index.html`).includes(`https://github.com/Matt-Mendes-ai/geostrix/releases/latest/download/${f}`), `${dir}help/index.html does not link ${f}`);
    }
    for (const page of [`${dir}index.html`, `${dir}help/index.html`]) {
      const links = [...read(page).matchAll(/href="([^"]*\.pdf)"/g)].map((m) => m[1]);
      assert.ok(links.every((u) => /^https:\/\/github\.com\/Matt-Mendes-ai\/geostrix\/releases\/latest\/download\/GeoStrix-(Getting-Started|Reference|User-Manual)\.pdf$/.test(u)), `${page} links a PDF that is not a release asset`);
    }
  }
  const map = read("website/sitemap.xml");
  assert.ok(map.includes("https://geostrix.com/help/") && map.includes("https://geostrix.com/ar/help/tutorial-plan-a-hole.html"));
});

test("#4321 the manual is not in the app bundle (the app stays small)", () => {
  assert.ok(!fs.readFileSync(path.join(ROOT, "package.json"), "utf8").includes("website/help"), "package.json mentions website/help");
  const files = JSON.parse(read("package.json")).build?.files || [];
  assert.ok(!files.some((f) => /website|scripts\/manual/.test(String(f)) && !String(f).startsWith("!")), "electron-builder packs the website or the generator");
});

test("#4321 a Help page's `shot` (website and PDF only): the file exists, is a cropped small WebP, has an alt the manual translates, and the app does not carry it", async () => {
  const { site, files } = await buildFiles();
  for (const p of PAGES) for (const x of [].concat(p.shot || [])) {
    assert.ok(x.src && /^[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(x.src), `${p.id}: shot.src must be <area>/<name>.webp under website/help/img/`);
    assert.ok(x.alt && x.alt.length > 15, `${p.id}: ${x.src} has no alt text`);
    const f = path.join(ROOT, "website/help/img", x.src);
    assert.ok(fs.existsSync(f), `${p.id}: ${x.src} is missing`);
    assert.equal(fs.readFileSync(f).subarray(8, 12).toString(), "WEBP", `${x.src} is not WebP`);
    assert.ok(fs.statSync(f).size < 100_000, `${x.src}: keep screenshots under 100 kB`);
    assert.ok(files[`website/help/${site.slugOf(p.area)}/${p.id}.html`].includes(`src="/help/img/${x.src}"`), `${p.id}: ${x.src} is not on its page`);
  }
  // an area's own shot (scripts/manual/areaShots.js, #4406): the same rules, and it is on the area page
  for (const [area, x] of Object.entries(AREA_SHOTS)) {
    assert.ok(PAGES.some((p) => p.area === area), `${area}: not an area`);
    assert.ok(x.src && /^[a-z0-9-]+\/[a-z0-9-]+\.webp$/.test(x.src) && x.alt && x.alt.length > 15, `${area}: the area shot needs a src <area>/<name>.webp and an alt`);
    const f = path.join(ROOT, "website/help/img", x.src);
    assert.ok(fs.existsSync(f) && fs.readFileSync(f).subarray(8, 12).toString() === "WEBP" && fs.statSync(f).size < 100_000, `${x.src}: missing, not WebP or over 100 kB`);
    assert.ok(files[`website/help/${site.slugOf(area)}.html`].includes(`src="/help/img/${x.src}"`), `${area}: ${x.src} is not on its area page`);
  }
  assert.deepEqual(site.missingTranslations(), [], "a shot's alt needs es, pt, fr and ar text in scripts/manual/locales");
  assert.ok(!/shot/.test(read("src/help/CardPage.jsx")), "the in-app Help must ignore `shot`");
});

test("#4329 Tutorial 2's practice files: one ZIP of the five made-up CSVs, the same as sample_data, linked from step 1", async () => {
  const zip = readZip(fs.readFileSync(path.join(ROOT, PRACTICE_ZIP)));
  assert.deepEqual(zip.map((f) => f.name).sort(), [...PRACTICE_FILES].sort());
  for (const f of zip) assert.equal(f.data.toString("utf8"), read(`sample_data/${f.name}`), `${f.name} differs from sample_data`);
  assert.ok(fs.statSync(path.join(ROOT, PRACTICE_ZIP)).size < 200_000, "the practice files ZIP is over 200 kB");
  const { files } = await buildFiles();
  for (const dir of Object.values(DIRS)) assert.ok(files[`${dir}help/tutorial-import-your-files.html`].includes('href="/help/files/geostrix-practice-files.zip"'), `${dir}: tutorial 2 does not link the practice files`);
});
