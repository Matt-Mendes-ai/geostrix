// TASKS.csv #6076 (Matt's yes, 2026-12-30) — a screenshot pasted or dropped into the open report window was ignored without a word. It is listed now like one chosen with the button, on the first step too.
// Pasted text still goes to its text box. An idea or a comment carries no files: the window says to attach it to the email.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { readZipEntries } from "../src/lib/shapefile.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const heard = new Map(), old = [globalThis.addEventListener, globalThis.removeEventListener]; // the page's own listeners
globalThis.addEventListener = (type, f) => { if (!heard.has(type)) heard.set(type, new Set()); heard.get(type).add(f); }; globalThis.removeEventListener = (type, f) => heard.get(type)?.delete(f);
const { default: ReportProblemModal } = await loadWindow("ReportProblemModal.jsx");
test.afterEach(closeWindows); test.after(() => { [globalThis.addEventListener, globalThis.removeEventListener] = old; });
const ATTACH = /Attach the file to that email before you send it/, count = () => ["paste", "drop"].map((t) => heard.get(t)?.size || 0);
const file = (name, content = name) => new File([content], name, { type: /png$/.test(name) ? "image/png" : "" });
const open = async () => {
  Object.assign(globalThis, { __mails: [], __reports: [], __copies: [], __copyFails: false, __mailFails: false });
  const w = await openWindow(React.createElement(ReportProblemModal, { screenshot: null, onClose: () => {} }), { getProjectPayload: () => ({}), project: {} });
  const give = async (type, files, { text = "", on = "BODY" } = {}) => { let stopped = false; const data = { files, getData: (k) => (k === "text/plain" ? text : "") }; await w.act(() => { for (const f of [...(heard.get(type) || [])]) f({ type, target: { tagName: on }, clipboardData: type === "paste" ? data : undefined, dataTransfer: type === "drop" ? data : undefined, preventDefault() { stopped = true; } }); }); return stopped; };
  return Object.assign(w, { give, write: (value) => w.act(() => w.host((n) => n.type === "textarea")[0].props.onChange({ target: { value } })), kind: (k) => w.act(() => w.host((n) => n.type === "input" && n.props.value === k)[0].props.onChange()),
    listed: () => w.host((n) => n.type === "li").map(w.words).filter((x) => / MB\) remove$/.test(x)).map((x) => x.replace(/ \([\d.]+ MB\) remove$/, "")) });
};

test("pasted and dropped files are listed on the first step and on Contents, and are in the .zip whole", async () => {
  const w = await open(); assert.equal(await w.give("paste", [file("image.png", "one")], { on: "TEXTAREA" }), true); assert.deepEqual(w.listed(), ["screenshot.png"], "seen where it was pasted, with a name of its own");
  assert.equal(await w.give("drop", [file("a.mp4"), file("b.png")]), true); await w.write("It froze"); await w.click("Next: contents"); assert.deepEqual(w.listed(), ["screenshot.png", "a.mp4", "b.png"]);
  await w.give("paste", [file("image.png", "two")]); await w.give("drop", [file("c.png")]); await w.click("Remove b.png"); assert.deepEqual(w.listed(), ["screenshot.png", "a.mp4", "screenshot (2).png", "c.png"]); await w.click("Create report & open email");
  const z = await readZipEntries(globalThis.__reports[0].bytes, /attachments/), got = Object.fromEntries(Object.entries(z).filter(([, v]) => v).map(([k, v]) => [k.slice(12), new TextDecoder().decode(v)])); assert.deepEqual(got, { "screenshot.png": "one", "a.mp4": "a.mp4", "screenshot (2).png": "two", "c.png": "c.png" });
});

test("text stays text; with a picture beside it (Word, a browser, Excel) the text goes to its box and the picture is added once", async () => {
  const w = await open(); assert.equal(await w.give("paste", [], { text: "Ran a shell", on: "TEXTAREA" }), false); assert.equal(await w.give("paste", [file("image.png")], { text: "12.5\t3.1", on: "TEXTAREA" }), false); assert.equal(await w.give("drop", []), false); assert.deepEqual(w.listed(), ["screenshot.png"]);
  assert.equal(await w.give("paste", [file("image.png")], { text: "12.5\t3.1" }), true, "outside a text box there is nowhere for the text"); assert.deepEqual(w.listed(), ["screenshot.png", "screenshot (2).png"]);
  await w.give("paste", [file("section.png")]); await w.give("drop", [file("image.png")]); assert.deepEqual(w.listed().slice(2), ["section.png", "image.png"], "a file with a name keeps it");
});

test("an idea or a comment carries no files: the window says so, sends none, and a problem written instead has it", async () => {
  const w = await open(); await w.kind("idea"); await w.write("A north arrow"); assert.doesNotMatch(w.text(), ATTACH); await w.give("paste", [file("image.png")], { on: "TEXTAREA" }); assert.match(w.text(), ATTACH); assert.deepEqual(w.listed(), ["screenshot.png"]);
  await w.kind("problem"); assert.doesNotMatch(w.text(), ATTACH); assert.deepEqual(w.listed(), ["screenshot.png"]); await w.kind("comment"); assert.match(w.text(), ATTACH); await w.click("Open email"); assert.equal(globalThis.__mails.length, 1); assert.deepEqual(globalThis.__reports, []); assert.match(w.text(), ATTACH, "still said once the email is open");
});

test("dropped files count for the 100 MB, and one that cannot be read (a folder) is named: nothing is made", async () => {
  const w = await open(); await w.write("It froze"); const big = file("big.mp4"); Object.defineProperty(big, "size", { value: 101e6 }); await w.give("drop", [big]); await w.click("Next: contents"); await w.click("Create report & open email"); assert.match(w.text(), /The attachments are 101 MB — over 100 MB/); assert.deepEqual(globalThis.__reports, []);
  await w.click("Remove big.mp4"); const folder = file("a folder", ""); folder.arrayBuffer = async () => { throw new Error("not a file"); }; await w.give("drop", [folder]); await w.click("Create report & open email"); assert.match(w.text(), /Could not read a folder: not a file/); assert.deepEqual([globalThis.__reports, globalThis.__mails], [[], []]);
});

test("once the report is made a file is left to the email; the window stops listening when it closes", async () => {
  const before = count(), w = await open(); await w.write("It froze"); await w.click("Next: contents"); await w.click("Create report & open email"); assert.match(w.text(), ATTACH); assert.equal(await w.give("paste", [file("late.png")]), false); await w.click("Back"); assert.deepEqual(w.listed(), []);
  assert.equal(await w.give("drop", [file("again.png")]), true, "back on Contents another report can be made"); assert.deepEqual(w.listed(), ["again.png"]); closeWindows(); assert.deepEqual(count(), before);
});
