// TASKS.csv #4167 — the Linux beta link on the website: the same small block in all five pages, hidden until website/download.js finds BOTH the .deb and the AppImage on the
// latest release, the Windows-only sentences widened, and the download count including the Linux files.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const read = (f) => fs.readFileSync(new URL(`../website/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const PAGES = ["index.html", "es/index.html", "pt-br/index.html", "fr/index.html", "ar/index.html"];
const RELEASES = "https://github.com/Matt-Mendes-ai/geostrix/releases/latest";

test("every page has the Linux block, hidden by default, with the fallback links, the command and one line each", () => {
  for (const p of PAGES) {
    const h = read(p);
    // two: the Download section's block and (Matt, 2026-11-30) one line under the hero's Download button, both hidden until download.js shows them
    assert.equal((h.match(/data-linux hidden/g) || []).length, 2, `${p}: two blocks, hidden until download.js shows them`);
    assert.match(h, /<div class="dl-note hero-linux" data-linux hidden>Linux \((beta|bêta|تجريبي)\) ?: <a data-linux-deb [^>]*>[^<]*(<bdi dir="ltr">\.deb<\/bdi>|\.deb)<\/a> · <a data-linux-appimage /, `${p}: the hero's one-line Linux link`);
    assert.match(h, new RegExp(`<a data-linux-deb href="${RELEASES}">`), `${p}: the .deb link falls back to the latest release page`);
    assert.match(h, new RegExp(`<a data-linux-appimage href="${RELEASES}">`));
    assert.match(h, /<code data-linux-cmd>sudo apt install \.\/GeoStrix-…-linux-beta\.deb<\/code>/, `${p}: the install command`);
    const block = h.slice(h.indexOf('<div class="linux-dl"'), h.indexOf("</div>", h.indexOf('<div class="linux-dl"')));
    assert.equal((block.match(/<p /g) || []).length, 2, `${p}: one line of links and one muted line (the less-text rule)`);
    assert.match(block, /Linux \((beta|bêta|تجريبي)\)/);
  }
  const ar = read("ar/index.html");
  assert.match(ar, /<bdi dir="ltr"><code data-linux-cmd>/, "the command keeps its left-to-right order inside Arabic text");
  assert.match(read("style.css"), /\.linux-dl code \{[^}]*direction: ltr[^}]*overflow-wrap: anywhere/, "the command wraps on a phone and reads left to right");
  assert.doesNotMatch(read("style.css").match(/\.linux-dl[^\n]*\n/g).join(""), /\b(left|right|margin-left|margin-right|padding-left|padding-right)\b/, "logical properties only: Arabic mirrors");
});

test("the Windows-only sentences now say Linux too: the phone line and the requirements line", () => {
  for (const p of PAGES) {
    const h = read(p);
    assert.doesNotMatch(h, /GeoStrix is a Windows desktop app|es una aplicación de escritorio para Windows: abre|aplicativo para desktop Windows: abra|application de bureau pour Windows : ouvrez|تطبيق مكتبي لنظام Windows: افتح/, `${p}: the phone line is not Windows-only any more`);
    assert.match(h, /glibc/, `${p}: the requirements line names the Linux floor`);
    assert.match(h, /22\.04/, `${p}: with Ubuntu 22.04 as the example`);
    assert.match(h, /class="muted small phone-only">[^<]*Linux/, `${p}: the phone line mentions Linux`);
  }
});

// download.js run against a tiny fake page and a fake GitHub API
async function runDownloadJs({ lang = "en", assets }) {
  const els = { "[data-linux]": [{ hidden: true }], "[data-linux-deb]": [{ href: "fallback" }], "[data-linux-appimage]": [{ href: "fallback" }], "[data-linux-cmd]": [{ textContent: "placeholder" }], "[data-download]": [{ href: "fallback" }], "[data-version]": [{ textContent: "" }], "[data-downloads]": [{ textContent: "", hidden: true }], "[data-downloads-badge]": [] };
  const document = { documentElement: { lang }, querySelectorAll: (s) => els[s] || [], querySelector: (s) => (els[s] || [])[0] || null };
  const rel = { tag_name: "v1.2.3", assets };
  const fetch = async (url) => ({ ok: true, json: async () => (String(url).includes("/releases/latest") ? rel : [rel]) });
  vm.runInNewContext(read("download.js"), { document, fetch, console, Math, Number, String, Array });
  await new Promise((r) => setTimeout(r, 50));
  return els;
}
const A = (name, n = 0, size = 1e6) => ({ name, size, download_count: n, browser_download_url: `https://dl.test/${name}` });
const EXE = A("GeoStrix-Setup-1.2.3.exe", 100, 240e6), DEB = A("GeoStrix-1.2.3-linux-beta.deb", 20), APP = A("GeoStrix-1.2.3-linux-beta.AppImage", 5);

test("download.js: the Linux block shows, with the real links and file name, only when BOTH Linux files are on the latest release", async () => {
  const both = await runDownloadJs({ assets: [EXE, A("latest.yml"), DEB, APP] });
  assert.equal(both["[data-linux]"][0].hidden, false);
  assert.equal(both["[data-linux-deb]"][0].href, "https://dl.test/GeoStrix-1.2.3-linux-beta.deb"); assert.equal(both["[data-linux-appimage]"][0].href, "https://dl.test/GeoStrix-1.2.3-linux-beta.AppImage");
  assert.equal(both["[data-linux-cmd]"][0].textContent, "sudo apt install ./GeoStrix-1.2.3-linux-beta.deb");
  assert.equal(both["[data-download]"][0].href, "https://dl.test/GeoStrix-Setup-1.2.3.exe", "the Windows button is unchanged");
  for (const assets of [[EXE], [EXE, DEB], [EXE, APP], [EXE, A("GeoStrix-1.2.3-linux.deb"), A("GeoStrix-1.2.3-linux.AppImage")]]) {
    const r = await runDownloadJs({ assets });
    assert.equal(r["[data-linux]"][0].hidden, true, `hidden for ${assets.map((a) => a.name).join(", ")}`);
    assert.equal(r["[data-linux-deb]"][0].href, "fallback", "no dead link written either");
    assert.equal(r["[data-download]"][0].href, "https://dl.test/GeoStrix-Setup-1.2.3.exe");
  }
});

test("download.js: the download count includes the Linux files and nothing else new", async () => {
  const r = await runDownloadJs({ assets: [EXE, A("latest.yml", 7), A("SHA256SUMS.txt", 9), DEB, APP, A("GeoStrix-1.2.3-linux-beta.deb.blockmap", 4)] });
  assert.match(r["[data-downloads]"][0].textContent, /Downloaded 125 times/, "100 + 20 + 5, not latest.yml / checksums / anything else");
  const win = await runDownloadJs({ assets: [EXE] });
  assert.match(win["[data-downloads]"][0].textContent, /Downloaded 100 times/);
});
