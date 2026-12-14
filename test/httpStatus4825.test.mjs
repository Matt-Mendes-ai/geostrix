// TASKS.csv #4825 — an engine error with no detail names the HTTP status.
import test from "node:test";
import assert from "node:assert/strict";
import { engine, reply } from "./helpers/sidecarMock.mjs";
const D = await import("../src/lib/desktop.js");

test("#4825 no detail: the status code; a validation message is kept", async () => {
  for (const body of [undefined, "null", {}, { detail: [] }, { detail: "" }]) {
    engine(() => reply(body, 503));
    assert.equal((await D.sidecarJson("/v1/x")).error, "Sidecar returned HTTP 503", JSON.stringify(body));
  }
  engine(() => reply({ detail: [{ loc: ["body", "mesh"], msg: "too fine" }] }, 422));
  assert.equal((await D.sidecarJson("/v1/x")).error, "mesh: too fine");
});
