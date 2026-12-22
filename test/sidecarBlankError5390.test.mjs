// TASKS.csv #5390 — an engine error made of spaces is not shown as an empty message: the HTTP status is.
import test from "node:test";
import assert from "node:assert/strict";
import { formatSidecarErrorDetail } from "../src/lib/desktop.js";

test("#5390 a blank detail falls back to the status", () => {
  assert.equal(formatSidecarErrorDetail("   ", 502), "Sidecar returned HTTP 502");
  assert.equal(formatSidecarErrorDetail("\n\t", 500), "Sidecar returned HTTP 500");
  assert.equal(formatSidecarErrorDetail(["  "], 500), "Sidecar returned HTTP 500");
});

test("#5390 a detail with words passes as it is", () => {
  assert.equal(formatSidecarErrorDetail("not enough points", 400), "not enough points");
  assert.equal(formatSidecarErrorDetail([{ loc: ["body", "cell"], msg: "too small" }], 422), "cell: too small");
});
