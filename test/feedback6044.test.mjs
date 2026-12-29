// TASKS.csv #6044 (Matt, 2026-12-29: "I'd build A and C") — Feedback in the menu bar right after Help, and Problem / Idea / Comment in the window that Help > Report a Problem… opens. A problem is
// reported as before (a .zip to attach); an idea or a comment is one box and an email. GeoStrix sends nothing itself.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { readFileSync } from "node:fs";
import { feedbackEmail, MAIL_LINK } from "../src/lib/problemReport.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const { default: ReportProblemModal } = await loadWindow("ReportProblemModal.jsx");
test.afterEach(closeWindows);

// ---- the menu bar: electron/main.js's own buildMenu, on stand-ins
const main = read("electron/main.js"), words = main.slice(main.indexOf("const MENU_TR = {"), main.indexOf("// TASKS.csv #3900 — the View menu's Text size")), menuSource = /\nfunction buildMenu\(\) \{\n[\s\S]*?\n\}\n/.exec(main)[0];
function menuBar(language, platform = "win32") {
  const sent = []; let bar = null;
  const env = { process: { platform }, readPrefs: () => ({ language }), Menu: { buildFromTemplate: (t) => (bar = t), setApplicationMenu() {} }, mainWindow: { webContents: { send: (...a) => sent.push(a) } } };
  const any = new Proxy(function () {}, { get: (_t, k) => (k === Symbol.iterator ? function* () {} : k === Symbol.toPrimitive ? () => "" : any), apply: () => any });
  new Function("env", `with (env) { ${words}\n${menuSource}\nbuildMenu(); }`)(new Proxy(env, { has: (_t, k) => typeof k === "string" && !["L", "MENU_TR", "menuLang", "MANUAL_DIRS", "buildMenu", "env", "Object", "Math", "String", "Array"].includes(k), get: (t, k) => (k in t ? t[k] : k === Symbol.unscopables ? undefined : any) }));
  return { bar, sent };
}

test("Feedback stands right after Help in the menu bar, in five languages, and one click opens the window", () => {
  for (const [lang, name] of [["en", "Feedback"], ["es", "Comentarios"], ["pt", "Feedback"], ["fr", "Commentaires"], ["ar", "ملاحظات"]]) {
    const { bar, sent } = menuBar(lang), last = bar.at(-1);
    assert.equal(last.label, name); assert.ok(bar.at(-2).submenu.some((x) => x.accelerator === "F1"), "Help is just before it");
    assert.equal(last.submenu, undefined, "no list drops down"); last.click(); assert.deepEqual(sent, [["menu", "report-problem"]]);
    const inHelp = bar.at(-2).submenu.filter((x) => x.label && /Report a Problem|Informar de un problema|Relatar um problema|Signaler un problème|الإبلاغ عن مشكلة/.test(x.label)); assert.equal(inHelp.length, 1, "Report a Problem… stays in Help");
    inHelp[0].click(); assert.deepEqual(sent[1], sent[0], "and opens the same window");
  }
});

test("a Mac menu bar holds only lists: Feedback has one entry there", () => {
  const { bar, sent } = menuBar("en", "darwin"), last = bar.at(-1);
  assert.equal(last.label, "Feedback"); assert.equal(last.click, undefined); assert.equal(last.submenu.length, 1); last.submenu[0].click(); assert.deepEqual(sent, [["menu", "report-problem"]]);
});

test("Feedback clicked while the window is open leaves what it holds", () => {
  assert.match(read("src/App.jsx"), /setReportProblem\(\(open\) => open \|\| \{ screenshot, crashed \}\)/);
});

// ---- the email
const link = (m) => `mailto:support@geostrix.com?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body)}`;
test("an idea or a comment: the text itself, GeoStrix's version in the subject, nothing about the computer", () => {
  assert.deepEqual(feedbackEmail({ kind: "idea", text: "  Snap to the collar\nplease  ", version: "0.2.45" }), { subject: "GeoStrix 0.2.45 — idea", body: "Snap to the collar\nplease", long: false });
  assert.equal(feedbackEmail({ kind: "comment", text: "Merci", version: "0.2.45" }).subject, "GeoStrix 0.2.45 — comment");
});

test("a text the email link cannot hold is never cut: the email asks for it to be pasted", () => {
  assert.ok(MAIL_LINK < 2081, "what Windows opens");
  for (const letter of ["a", "é", "ث", "\n", "⛏️"]) {
    let last = 0;
    for (let n = 1; n < 2600; n++) {
      const text = `x${letter.repeat(n)}x`, m = feedbackEmail({ kind: "idea", text, version: "0.2.45", paste: "PASTE" });
      assert.ok(link(m).length <= MAIL_LINK && m.body.length <= 1800 /* electron/main.js cuts there */, `${letter} × ${n}: ${link(m).length}`);
      assert.equal(m.body, m.long ? "PASTE" : text); if (!m.long) last = n;
    }
    assert.ok(last > 90, `${letter}: ${last} fit`);
  }
});

// ---- the window
const open = async (props = {}) => { globalThis.__mails = []; globalThis.__reports = []; globalThis.__copies = []; globalThis.__copyFails = false; let closed = 0; const w = await openWindow(React.createElement(ReportProblemModal, { screenshot: null, onClose: () => { closed++; }, ...props }), { getProjectPayload: () => ({}), project: {} });
  return Object.assign(w, { closed: () => closed, box: () => w.host((n) => n.type === "textarea"), pick: (name) => w.act(() => w.one("input", name).props.onChange({ target: { checked: true } })), write: (i, value) => w.act(() => w.host((n) => n.type === "textarea")[i].props.onChange({ target: { value } })), chosen: () => w.host((n) => n.type === "input" && n.props.type === "radio" && n.props.checked).map((n) => n.props.value), can: (name) => !w.one("button", name).props.disabled }); };

test("Problem is chosen first and is the report of before: two boxes, the contents, the .zip, the email", async () => {
  const w = await open(); assert.deepEqual(w.chosen(), ["problem"]); assert.equal(w.box().length, 2); assert.equal(w.can("Next: contents"), false);
  assert.match(w.text(), /It goes into a \.zip you attach to an email\. Nothing is sent without you\./);
  await w.write(0, "It froze"); await w.write(1, "Ran a shell"); await w.click("Next: contents"); await w.click("Create report & open email"); await w.act(() => {});
  assert.equal(globalThis.__reports.length, 1); assert.match(globalThis.__reports[0].name, /^GeoStrix-report-.*\.zip$/);
  const [subject, body] = globalThis.__mails[0]; assert.equal(subject, "GeoStrix 9.9.9 — problem report"); assert.match(body, /^It froze\n\nWhat I was doing:\nRan a shell\n\n---\nPlease attach GeoStrix-report-/);
  assert.match(w.text(), /Saved GeoStrix-report-.* in your Downloads folder\. Your email app should have opened a message to support@geostrix\.com\./); assert.match(w.text(), /Attach the file to that email before you send it/);
});

test("after a crash it opens on Problem with the crash said, and the sentence GeoStrix wrote is not the start of an idea", async () => {
  const w = await open({ crashed: true }); assert.deepEqual(w.chosen(), ["problem"]); assert.equal(w.box()[0].props.value, "GeoStrix closed unexpectedly."); assert.equal(w.can("Next: contents"), true);
  await w.pick("Idea"); assert.equal(w.box()[0].props.value, ""); assert.equal(w.can("Open email"), false);
  await w.pick("Problem"); assert.equal(w.box()[0].props.value, "GeoStrix closed unexpectedly.");
});

test("an idea: one box, then the email; no .zip, no contents to choose", async () => {
  const w = await open(); await w.pick("Idea"); assert.equal(w.box().length, 1); assert.match(w.text(), /What would help you\?/); assert.match(w.text(), /It opens in your email\. Nothing is sent without you\./);
  await w.click("Help"); assert.equal(w.host((n) => n.props.role === "note").length, 1); assert.doesNotMatch(w.text(), /\.zip|Contents|Downloads/, "nor in its Help card"); assert.equal(w.can("Open email"), false);
  await w.write(0, "Snap to the collar"); await w.click("Open email"); await w.act(() => {});
  assert.deepEqual(globalThis.__mails, [["GeoStrix 9.9.9 — idea", "Snap to the collar"]]); assert.equal(globalThis.__reports.length, 0); assert.equal(globalThis.__copies.length, 0);
  assert.match(w.text(), /should have opened a message to support@geostrix\.com/); assert.match(w.text(), /No email app\? Write to support@geostrix\.com from your webmail\./); assert.doesNotMatch(w.text(), /[Aa]ttach|copied/);
  await w.click("Copy"); assert.deepEqual(globalThis.__copies, ["Snap to the collar"]); assert.ok(w.one("button", "Copied")); await w.click("Open the email again"); assert.equal(globalThis.__mails.length, 2); await w.click("Done"); assert.equal(w.closed(), 1);
});

test("going between the three loses nothing typed", async () => {
  const w = await open(); await w.write(0, "What I wrote"); await w.write(1, "1. Opened it");
  for (const k of ["Idea", "Comment", "Problem", "Comment", "Problem"]) { await w.pick(k); assert.deepEqual(w.chosen(), [k.toLowerCase()]); assert.equal(w.box()[0].props.value, "What I wrote"); }
  assert.equal(w.box()[1].props.value, "1. Opened it"); await w.pick("Comment"); await w.click("Open email"); await w.act(() => {}); assert.deepEqual(globalThis.__mails[0], ["GeoStrix 9.9.9 — comment", "What I wrote"]);
  await w.click("Back"); assert.equal(w.box()[0].props.value, "What I wrote", "still there after the email opened");
});

test("a very long comment is copied whole, and the window says so", async () => {
  const w = await open(), long = "ثقب الحفر ".repeat(400).trim(); await w.pick("Comment"); await w.write(0, long); await w.click("Open email"); await w.act(() => {});
  assert.deepEqual(globalThis.__copies, [long]); assert.equal(globalThis.__mails[0][1], "Paste your message here."); assert.match(w.text(), /Too long for an email link\. It was copied: paste it into the email\./);
});

test("if it cannot be copied no email opens: the text stays in its box and the reason is shown", async () => {
  const w = await open(), long = "a".repeat(5000); globalThis.__copyFails = true; await w.pick("Comment"); await w.write(0, long); await w.click("Open email"); await w.act(() => {});
  assert.equal(globalThis.__mails.length, 0); assert.equal(w.box()[0].props.value, long); assert.match(w.text(), /clipboard is locked/);
});
