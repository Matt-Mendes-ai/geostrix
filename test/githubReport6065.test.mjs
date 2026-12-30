// TASKS.csv #6065 (Matt's yes, 2026-12-29) — "Or report it on GitHub (public)" with a long text: 1,500 English characters made a link of 2,258, past the 2,081 Windows opens. As for the emails (#6062): what
// does not fit is copied whole first, then the page opens and asks for it. The page is public: what is copied is what the link held (the text, what was being done, the version), nothing else.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { readFileSync } from "node:fs";
import { githubIssue, MAIL_LINK } from "../src/lib/reportLinks.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const { default: ReportProblemModal } = await loadWindow("ReportProblemModal.jsx");
test.afterEach(closeWindows);
const PAGE = "https://github.com/Matt-Mendes-ai/geostrix/issues/new", words = (s, n) => s.repeat(Math.ceil(n / s.length)).slice(0, n).trim(), ENGLISH = "Two collars close together are hard to tell apart. ", ARABIC = "ثقب الحفر لا يظهر في المقطع. ";
const before = (what, steps, version) => `${PAGE}?title=${encodeURIComponent(what.trim().slice(0, 80))}&body=${encodeURIComponent(`${what.trim()}\n\n**What I was doing**\n${steps.trim()}\n\nGeoStrix ${version}`)}`; // the link of v0.2.50
const held = (url) => { const u = new URL(url); return { title: u.searchParams.get("title"), body: u.searchParams.get("body") }; };

test("a short text: the link of before, letter for letter", () => {
  for (const [what, steps] of [["It froze", "Ran a shell"], [" It froze ", ""], ["ثقب الحفر", "1. فتح"], ["a".repeat(80), "x"]]) assert.deepEqual(githubIssue({ what, steps, version: "0.2.50", paste: "PASTE" }).url, before(what, steps, "0.2.50"));
});

test("the link holds the whole text or asks for it, and opens; a title that is cut says so and the text stays whole", () => {
  for (const paste of ["Paste your message here.", ...["es", "pt", "fr", "ar"].map((l) => JSON.parse(readFileSync(new URL(`../src/locales/${l}.json`, import.meta.url), "utf8"))["Paste your message here."])]) for (const s of [ENGLISH, ARABIC, "é", "\n.", "⛏️", "🪨"]) {
    let most = 0;
    for (let n = 1; n < 2400; n += 7) {
      const what = words(s, n - (s === "🪨" ? n % 2 : 0)) || "x", steps = n % 2 ? "" : "Ran a shell", m = githubIssue({ what, steps, version: "0.2.50", paste }), all = `${what}\n\n**What I was doing**\n${steps}\n\nGeoStrix 0.2.50`, { title, body } = held(m.url);
      assert.ok(m.url.length <= MAIL_LINK, `${s} ${n}: ${m.url.length}`); assert.equal(m.text, all); assert.equal(body, m.long ? paste : all); if (!m.long) most = n;
      const letters = [...what]; assert.equal(title, letters.length > 80 ? `${letters.slice(0, 80).join("")}…` : what);
    }
    assert.ok(most > 60, `${s}: ${most} fit`);
  }
  const fits = (s, n) => !githubIssue({ what: words(s, n), version: "0.2.50", paste: "PASTE" }).long; assert.ok(fits(ENGLISH, 1100)); assert.ok(!fits(ENGLISH, 1500)); assert.ok(!fits(ARABIC, 400), "the encoded link is measured");
});

// ---- the window
const SAID = /Too long for a link: your message is copied\. Paste it where asked\./, NAME = "Or report it on GitHub (public)";
const open = async (props = {}) => {
  const log = []; Object.assign(globalThis, { __mails: [], __reports: [], __copies: [], __copyFails: false, __mailFails: false, __geostrixErrors: [{ at: "1", kind: "error", message: "SECRET C:/Users/me/holes.csv" }], open: (url, where) => { log.push({ url, where, copied: globalThis.__copies.length }); return null; } });
  const w = await openWindow(React.createElement(ReportProblemModal, { screenshot: null, onClose: () => {}, ...props }), { getProjectPayload: () => ({}), project: { name: "Secret project" } }), box = (i) => w.host((n) => n.type === "textarea")[i], link = () => w.one("a", NAME);
  const press = async (handler, e = {}) => { let stopped = false; await w.act(() => link().props[handler]?.({ button: 0, preventDefault() { stopped = true; }, stopPropagation() {}, ...e })); await w.act(() => {}); return stopped; };
  return Object.assign(w, { log, box, link, press, write: (i, value) => w.act(() => box(i).props.onChange({ target: { value } })), next: () => w.click("Next: contents") });
};
test.after(() => { delete globalThis.open; delete globalThis.__geostrixErrors; });

test("a short report: the link itself, nothing copied, nothing said", async () => {
  const w = await open(); await w.write(0, "It froze"); await w.write(1, "Ran a shell"); await w.next(); assert.equal(w.link().props.href, before("It froze", "Ran a shell", "9.9.9")); assert.equal(w.link().props.target, "_blank");
  assert.equal(await w.press("onClick"), false, "the browser follows it"); assert.equal(await w.press("onAuxClick", { button: 1 }), false); assert.deepEqual([w.log, globalThis.__copies], [[], []]); assert.doesNotMatch(w.text(), SAID);
});

test("a long report: copied whole first, then the page opens with its title and asks for it, and the window says so", async () => {
  for (const [s, handler, e] of [[ENGLISH, "onClick", {}], [ARABIC, "onClick", {}], [ENGLISH, "onAuxClick", { button: 1 }]]) {
    const w = await open(), what = words(s, 1000), steps = words(s, 900); await w.write(0, what); await w.write(1, steps); await w.next(); assert.doesNotMatch(w.text(), SAID); assert.equal(await w.press(handler, e), true, "not followed before the text is copied");
    assert.deepEqual(globalThis.__copies, [`${what}\n\n**What I was doing**\n${steps}\n\nGeoStrix 9.9.9`]); assert.equal(w.log.length, 1); assert.equal(w.log[0].copied, 1); assert.equal(w.log[0].where, "_blank"); assert.ok(w.log[0].url.startsWith(`${PAGE}?title=`));
    assert.deepEqual(held(w.log[0].url), { title: `${what.slice(0, 80)}…`, body: "Paste your message here." }); assert.match(w.text(), SAID); assert.deepEqual([globalThis.__mails, globalThis.__reports], [[], []], "no email, no .zip");
    await w.click("Back"); await w.write(0, `${what} More`); await w.next(); assert.doesNotMatch(w.text(), SAID, "the text has changed: what was copied is not it"); closeWindows();
  }
});

test("a right click on a long report's link does nothing of its own", async () => {
  const w = await open(); await w.write(0, words(ENGLISH, 3000)); await w.next(); assert.equal(await w.press("onAuxClick", { button: 2 }), false); assert.deepEqual([w.log, globalThis.__copies], [[], []]);
});

test("if it cannot be copied no page opens: the reason is shown and the text stays; the next try works", async () => {
  const w = await open(), what = words(ENGLISH, 3000); await w.write(0, what); await w.next(); globalThis.__copyFails = true; assert.equal(await w.press("onClick"), true); assert.deepEqual(w.log, []); assert.match(w.text(), /clipboard is locked/); assert.doesNotMatch(w.text(), SAID);
  globalThis.__copyFails = false; await w.press("onClick"); assert.equal(w.log.length, 1); assert.doesNotMatch(w.text(), /clipboard is locked/); await w.click("Back"); assert.equal(w.box(0).props.value, what);
});

test("the page is public: nothing of the computer, the project or the .zip goes there", async () => {
  const w = await open({ crashed: true }); await w.write(0, words(ENGLISH, 2500)); await w.next(); await w.press("onClick"); const gone = globalThis.__copies.join() + w.log.map((l) => decodeURIComponent(l.url)).join(); assert.doesNotMatch(gone, /SECRET|holes\.csv|Secret project|\.zip|attach|Downloads|Windows|Node/i);
});

test("an emoji where the title is cut does not break the window", async () => {
  const w = await open(), what = `${"a".repeat(79)}🪨 fell`; await w.write(0, what); await w.next(); assert.deepEqual(held(w.link().props.href), { title: `${"a".repeat(79)}🪨…`, body: `${what}\n\n**What I was doing**\n\n\nGeoStrix 9.9.9` });
  await w.click("Back"); await w.write(0, "half \ud83e of one"); await w.next(); assert.equal(held(w.link().props.href).title, "half \ufffd of one", "nor half an emoji pasted from a broken file");
});
