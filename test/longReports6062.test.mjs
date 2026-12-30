// TASKS.csv #6062 (Matt's yes, 2026-12-29) — a long problem report: its email was cut at 1,800 characters without a word, "Please attach…" first, and in Arabic the link could pass the 2,081 characters
// Windows opens. As for an idea or a comment (#6044): a text that does not fit is copied whole, the email asks for it to be pasted and for the .zip, and the window says so.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { readFileSync } from "node:fs";
import { problemReportEmail, MAIL_LINK } from "../src/lib/problemReport.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { default: ReportProblemModal } = await loadWindow("ReportProblemModal.jsx");
test.afterEach(closeWindows);
const link = (m) => `mailto:support@geostrix.com?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
const words = (s, n) => s.repeat(Math.ceil(n / s.length)).slice(0, n).trim(), ENGLISH = "Two collars close together are hard to tell apart. ", ARABIC = "ثقب الحفر لا يظهر في المقطع. ";

test("the email holds the whole text or asks for it, always asks for the .zip, and its link opens", () => {
  for (const paste of ["Paste your message here.", ...["es", "pt", "fr", "ar"].map((l) => JSON.parse(read(`src/locales/${l}.json`))["Paste your message here."])]) for (const bytes of [1e6, 45e6]) for (const s of [ENGLISH, ARABIC, "é", "\n.", "⛏️"]) {
    let most = 0;
    for (let n = 1; n < 2600; n += 7) {
      const what = words(s, n) || "x", steps = n % 2 ? "" : "Ran a shell", m = problemReportEmail({ what, steps, version: "0.2.48", fileName: "GeoStrix-report-20261229-1708-12.zip", bytes, paste });
      const text = what + (steps ? `\n\nWhat I was doing:\n${steps}` : "");
      assert.ok(link(m).length <= MAIL_LINK, `${n}: ${link(m).length}`); assert.equal(m.text, text); assert.equal(m.body.split("\n\n---\n")[0], m.long ? paste : text);
      assert.match(m.body, /\n\n---\nPlease attach GeoStrix-report-20261229-1708-12\.zip \(in your Downloads folder\) to this email before sending\./); assert.equal(/cloud link/.test(m.body), bytes > 20e6); if (!m.long) most = n;
    }
    assert.ok(most > 80, `${s}: ${most} fit`);
  }
  const fits = (s, n) => !problemReportEmail({ what: words(s, n), version: "0.2.48", fileName: "GeoStrix-report-20261229-1708.zip", bytes: 1e6, paste: "PASTE" }).long;
  assert.ok(fits(ENGLISH, 1200)); assert.ok(!fits(ENGLISH, 1700)); assert.ok(fits(ARABIC, 250)); assert.ok(!fits(ARABIC, 400), "the encoded link is measured, not the characters");
});

// ---- electron/main.js's own handler, on stand-ins
test("main.js cuts nothing: it opens the whole email, or says that it does not", () => {
  const main = read("electron/main.js"), source = /ipcMain\.handle\("email-support", [\s\S]*?\n\}\);\n/.exec(main)[0], opened = []; let run;
  new Function("ipcMain", "shell", "SUPPORT_EMAIL", source)({ handle: (_n, f) => { run = f; } }, { openExternal: (u) => opened.push(u) }, "support@geostrix.com");
  const body = "a".repeat(1900); assert.equal(run(null, { subject: "S", body }).ok, true); assert.equal(opened[0], `mailto:support@geostrix.com?subject=S&body=${body}`);
  for (const long of ["a".repeat(2100), "ث".repeat(400)]) { const r = run(null, { subject: "S", body: long }); assert.equal(r.ok, false); assert.match(r.error, /too long/); } assert.equal(opened.length, 1);
  assert.doesNotMatch(source, /slice|substring/);
});

// ---- the window
const open = async (props = {}) => { Object.assign(globalThis, { __mails: [], __reports: [], __copies: [], __copyFails: false, __mailFails: false }); const w = await openWindow(React.createElement(ReportProblemModal, { screenshot: null, onClose: () => {}, ...props }), { getProjectPayload: () => ({}), project: {} });
  const box = (i) => w.host((n) => n.type === "textarea")[i]; return Object.assign(w, { box, write: (i, value) => w.act(() => box(i).props.onChange({ target: { value } })), make: async () => { await w.click("Next: contents"); await w.click("Create report & open email"); await w.act(() => {}); } }); };
const SAID = /Your message was too long for an email link\. It was copied: paste it into the email\./, ATTACH = /---\nPlease attach GeoStrix-report-[\d-]+\.zip \(in your Downloads folder\)/;

test("a long problem: copied whole with what was being done, the .zip made, the email asks for both, the window says so", async () => {
  for (const s of [ENGLISH, ARABIC]) {
    const w = await open(), what = words(s, 1000), steps = words(s, 900), all = `${what}\n\nWhat I was doing:\n${steps}`; await w.write(0, what); await w.write(1, steps); await w.make();
    assert.deepEqual(globalThis.__copies, [all]); assert.equal(globalThis.__reports.length, 1); assert.equal(globalThis.__mails.length, 1); const [, body] = globalThis.__mails[0]; assert.match(body, /^Paste your message here\.\n\n---\n/); assert.match(body, ATTACH);
    assert.match(w.text(), SAID); assert.match(w.text(), /Attach the file to that email before you send it/);
    globalThis.__copies = []; await w.click("Open the email again"); assert.deepEqual(globalThis.__copies, [all], "copied again: something else may have been since"); assert.deepEqual(globalThis.__mails[1], globalThis.__mails[0]); closeWindows();
  }
});

test("a short problem: nothing is copied, and the email opened again is the same one, what was being done included", async () => {
  const w = await open(); await w.write(0, "It froze"); await w.write(1, "Ran a shell"); await w.make(); assert.match(globalThis.__mails[0][1], /^It froze\n\nWhat I was doing:\nRan a shell\n\n---\n/); assert.doesNotMatch(w.text(), SAID);
  await w.click("Open the email again"); assert.deepEqual(globalThis.__mails[1], globalThis.__mails[0]); assert.deepEqual(globalThis.__copies, []);
});

test("after a crash the same", async () => {
  const w = await open({ crashed: true }), what = `GeoStrix closed unexpectedly. ${words(ENGLISH, 2500)}`; await w.write(0, what); await w.make(); assert.deepEqual(globalThis.__copies, [what]); assert.match(globalThis.__mails[0][1], ATTACH); assert.match(w.text(), SAID);
});

test("if it cannot be copied no email opens and no .zip is left behind: the text stays and the reason is shown; the next try works", async () => {
  const w = await open(), what = words(ENGLISH, 3000); await w.write(0, what); globalThis.__copyFails = true; await w.make();
  assert.equal(globalThis.__mails.length, 0); assert.equal(globalThis.__reports.length, 0); assert.match(w.text(), /clipboard is locked/); globalThis.__copyFails = false; await w.click("Create report & open email"); await w.act(() => {});
  assert.equal(globalThis.__reports.length, 1); assert.deepEqual(globalThis.__copies, [what]); assert.doesNotMatch(w.text(), /clipboard is locked/);
  globalThis.__copyFails = true; await w.click("Open the email again"); assert.equal(globalThis.__mails.length, 1); assert.match(w.text(), /clipboard is locked/);
  await w.click("Back"); await w.click("Back"); assert.equal(w.box(0).props.value, what);
});

test("an email that main.js does not open is said, not passed over", async () => {
  const w = await open(); globalThis.__mailFails = true; await w.write(0, "It froze"); await w.make(); assert.match(w.text(), /The email is too long/);
});
