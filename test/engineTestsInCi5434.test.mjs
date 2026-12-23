// TASKS.csv #5434 — eight of the engine's test files were named in no workflow, so a wrong engine result would have passed every check.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

// a test file that no workflow can run goes here with the reason; an empty list is the normal state
const NOT_IN_CI = {};

const root = new URL("../", import.meta.url);
const files = readdirSync(new URL("python-sidecar/tests/", root)).filter((f) => f.endsWith(".py"));
// what the workflows run: their lines without the comments
const runs = readdirSync(new URL(".github/workflows/", root)).map((f) => readFileSync(new URL(`.github/workflows/${f}`, root), "utf8")
  .split("\n").filter((l) => !/^\s*#/.test(l)).join("\n")).join("\n");
const run = (f) => new RegExp(`tests/${f.replace(".", "\\.")}(?![\\w.])`).test(runs);

test("#5434 every engine test file is run by a workflow, or listed with its reason", () => {
  assert.deepEqual(files.filter((f) => !run(f) && !NOT_IN_CI[f]), []);
});

test("#5434 the list names only files that exist and no workflow runs", () => {
  assert.deepEqual(Object.keys(NOT_IN_CI).filter((f) => !files.includes(f) || run(f)), []);
});
