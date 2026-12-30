// TASKS.csv #6070 (Matt's yes, 2026-12-29) — "Add screenshots or videos…" in a problem report mostly added nothing, since the first version (0.1.37), and no word was said: the file box was cleared
// before React read its files (now and then React reads at once: 1 of 4 in the built app). Also: two files of one name stay two in the .zip, and a file that cannot be read is named and nothing is made.
import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { buildProblemReport } from "../src/lib/problemReport.js";
import { readZipEntries } from "../src/lib/shapefile.js";
import { loadWindow, openWindow, closeWindows } from "./helpers/toolWindow.mjs";

const { default: ReportProblemModal } = await loadWindow("ReportProblemModal.jsx");
test.afterEach(closeWindows);
const enc = new TextEncoder(), dec = new TextDecoder();
const file = (name, content = name, more = {}) => { const b = typeof content === "string" ? enc.encode(content) : content; return { name, size: b.length, arrayBuffer: async () => b.buffer.slice(b.byteOffset, b.byteOffset + b.length), ...more }; };
// the file box as the browser has it: once its value is cleared it holds no files
const fileBox = (files) => ({ held: files, get files() { return this.held; }, set value(v) { if (v === "") this.held = []; } });
const open = async () => {
  Object.assign(globalThis, { __mails: [], __reports: [], __copies: [], __copyFails: false, __mailFails: false });
  const w = await openWindow(React.createElement(ReportProblemModal, { screenshot: null, onClose: () => {} }), { getProjectPayload: () => ({}), project: {} });
  await w.act(() => w.host((n) => n.type === "textarea")[0].props.onChange({ target: { value: "It froze" } })); await w.click("Next: contents");
  return Object.assign(w, {
    add: (...files) => w.act(() => w.host((n) => n.type === "input" && n.props.type === "file")[0].props.onChange({ target: fileBox(files) })),
    listed: () => w.host((n) => n.type === "li").map(w.words).filter((x) => / MB\) remove$/.test(x)).map((x) => x.replace(/ \([\d.]+ MB\) remove$/, "")),
    make: () => w.click("Create report & open email"),
  });
};
const packed = async (bytes) => Object.fromEntries(Object.entries(await readZipEntries(bytes, /.*/)).filter(([k]) => k.startsWith("attachments/")).map(([k, v]) => [k.slice(12), dec.decode(v)]));

test("chosen files are listed, several at once and in two rounds, and all are in the .zip whole", async () => {
  const w = await open(); await w.add(file("one.png", "first"), file("two.mp4", "second")); assert.deepEqual(w.listed(), ["one.png", "two.mp4"]);
  await w.add(file("three.txt", "third")); assert.deepEqual(w.listed(), ["one.png", "two.mp4", "three.txt"]); await w.make(); assert.equal(globalThis.__reports.length, 1);
  assert.deepEqual(await packed(globalThis.__reports[0].bytes), { "one.png": "first", "two.mp4": "second", "three.txt": "third" });
});

test("a cancelled file box changes nothing; a removed file can be added again; the same file twice is two", async () => {
  const w = await open(), one = file("one.png", "first"); await w.add(); assert.deepEqual(w.listed(), []); await w.add(one); await w.add(); assert.deepEqual(w.listed(), ["one.png"]);
  await w.click("Remove one.png"); assert.deepEqual(w.listed(), []); await w.add(one); assert.deepEqual(w.listed(), ["one.png"]); await w.add(one); assert.deepEqual(w.listed(), ["one.png", "one.png"]);
  await w.make(); assert.deepEqual(await packed(globalThis.__reports[0].bytes), { "one.png": "first", "one (2).png": "first" });
});

test("files stay while the user goes back to the text", async () => {
  const w = await open(); await w.add(file("one.png")); await w.click("Back"); await w.click("Next: contents"); assert.deepEqual(w.listed(), ["one.png"]);
});

test("a file that cannot be read is named and nothing is made; without it the report goes", async () => {
  const w = await open(); await w.add(file("good.png"), file("gone.mp4", "x", { arrayBuffer: async () => { throw new Error("it is no longer there"); } })); await w.make();
  assert.match(w.text(), /Could not read gone\.mp4: it is no longer there/); assert.deepEqual([globalThis.__reports, globalThis.__mails], [[], []]); assert.deepEqual(w.listed(), ["good.png", "gone.mp4"]);
  await w.click("Remove gone.mp4"); await w.make(); assert.deepEqual(await packed(globalThis.__reports[0].bytes), { "good.png": "good.png" });
});

test("over 20 MB the window warns; over 100 MB it says so and makes nothing", async () => {
  const w = await open(); await w.add(file("a.mp4", "a", { size: 25e6 })); assert.match(w.text(), /Attachments add up to 25 MB, over most email limits/); await w.add(file("b.mp4", "b", { size: 80e6 })); await w.make();
  assert.match(w.text(), /The attachments are 105 MB — over 100 MB/); assert.deepEqual(globalThis.__reports, []); assert.deepEqual(w.listed(), ["a.mp4", "b.mp4"]);
});

test("names: two of one name stay two, whatever the case of the letters; report.txt lists what is there", async () => {
  const names = ["a.png", "a.png", "A.PNG", "a (2).png", "notes", "notes", "my.site.plan.png", "my.site.plan.png", ".log", ".log"], r = buildProblemReport({ what: "x", files: names.map((name, i) => ({ name, data: enc.encode(String(i)) })) }), got = await packed(r.bytes);
  assert.deepEqual(Object.values(got).sort(), names.map((_, i) => String(i)).sort(), "every file, with its own content"); assert.equal(new Set(Object.keys(got).map((x) => x.toLowerCase())).size, names.length, "Windows takes a.png and A.PNG for one file");
  assert.equal(got["a.png"], "0"); assert.equal(got["a (2).png"], "1"); assert.equal(got["my.site.plan (2).png"], "7"); assert.equal(got["notes (2)"], "5");
  const report = dec.decode((await readZipEntries(r.bytes, /report\.txt/))["report.txt"]); for (const k of Object.keys(got)) assert.ok(report.includes(`attachments/${k}`), k);
});
