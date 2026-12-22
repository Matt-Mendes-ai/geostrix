// TASKS.csv #5351 — the pop-up over the view shows one message: within one batch an error wins over an info, whichever came last,
// so "2 collars skipped" is not replaced by "Loaded 3 collars"; a later, separate success replaces it as before.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { pickToast, BATCH_MS, errorNotice, infoNotice } from "../src/lib/notices.js";
import { watchUserActions, userActions } from "../src/lib/userActions.js";

const red = errorNotice("2 collar(s) skipped");
const ok = infoNotice("Loaded 3 collars");
// what the view does: remember what the pop-up shows, hand over the list each time it changes
const run = (steps) => {
  let prev = null, shown = null;
  for (const { list, at = 0, actions = 0, dismiss = false } of steps) {
    if (dismiss) shown = null;
    const n = pickToast(prev, list, shown, at, actions);
    prev = list;
    if (n !== null) shown = { notice: n, level: n.level ?? "info", at, actions };
  }
  return shown?.notice;
};

test("#5351 the error first, the info of the same batch after it: the error stays", () => {
  assert.equal(run([{ list: [red] }, { list: [red, ok], at: 800 }]), red);
});

test("#5351 the info first, the error after it: the error is shown", () => {
  assert.equal(run([{ list: [ok] }, { list: [ok, red], at: 800 }]), red);
});

test("#5351 both added at once, either order: the error is shown", () => {
  assert.equal(run([{ list: [] }, { list: [red, ok] }]), red);
  assert.equal(run([{ list: [] }, { list: [ok, red] }]), red);
});

test("#5351 several errors: the newest; several infos: the newest", () => {
  const red2 = errorNotice("second"), ok2 = infoNotice("second ok");
  assert.equal(run([{ list: [] }, { list: [red, red2, ok] }]), red2);
  assert.equal(run([{ list: [] }, { list: [ok, ok2] }]), ok2);
});

test("#5351 a success after the person's next click, or long after, replaces the error", () => {
  assert.equal(run([{ list: [red] }, { list: [red, ok], at: 800, actions: 1 }]), ok);
  assert.equal(run([{ list: [red] }, { list: [red, ok], at: BATCH_MS + 1 }]), ok);
});

test("#5351 a dismissed error does not hold back the next message", () => {
  assert.equal(run([{ list: [red] }, { list: [red, ok], at: 800, dismiss: true }]), ok);
});

test("#5351 a plain string said again is new; a list that only lost lines keeps the old rule (its last one)", () => {
  assert.equal(pickToast(["Saved."], ["Saved.", "Saved."], null, 0, 0), "Saved.");
  assert.equal(pickToast([ok, red], [ok], null, 0, 0), ok);
  assert.equal(pickToast([ok], [], null, 0, 0), null);
  assert.equal(pickToast(null, [red, ok], null, 0, 0), ok); // the list there on opening the view: the last one, as before
});

test("#5351 a click, a key press and a file drop each end the batch", () => {
  const target = new EventTarget();
  watchUserActions(target);
  const before = userActions();
  for (const type of ["click", "keydown", "drop"]) target.dispatchEvent(new Event(type));
  assert.equal(userActions() - before, 3);
});

test("#5351 the view's pop-up picks its message with pickToast", () => {
  const src = fs.readFileSync(new URL("../src/modules/ViewerModule.jsx", import.meta.url), "utf8");
  assert.match(src, /pickToast\(toastSeenRef\.current, notices, toastRef\.current, Date\.now\(\), userActions\(\)\)/);
});
