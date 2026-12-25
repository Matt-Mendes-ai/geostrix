// TASKS.csv #5769 — a change of language re-mounts the app (main.jsx): the open tab was lost, and the last "go to this tool" request the store
// still held was carried out again (an assay import, then Maps, then Arabic: Geochem came forward).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import { useKeptTab, useOnNewRequest } from "../src/lib/keptTab.js";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

test("#5769 the re-mounted app is on the tab it was on, and an old request is not carried out again", () => {
  let tab, setTab;
  function App({ request }) {
    [tab, setTab] = useKeptTab();
    useOnNewRequest(request.seq, () => setTab(request.to));
    return null;
  }
  const at = (language, request) => React.createElement(App, { key: language, request });
  let root;
  act(() => { root = TestRenderer.create(at("en", { seq: 0, to: null })); });
  assert.equal(tab, "viewer");
  act(() => root.update(at("en", { seq: 1, to: "geochem" }))); // an assay import
  assert.equal(tab, "geochem");
  act(() => setTab("maps"));
  act(() => root.update(at("ar", { seq: 1, to: "geochem" }))); // the language: a new App, the same store
  assert.equal(tab, "maps");
  act(() => root.update(at("ar", { seq: 2, to: "geochem" }))); // asked again after the change: still carried out
  assert.equal(tab, "geochem");
  act(() => root.unmount());
});

test("#5769 the app keeps its tab and its module requests through these", () => {
  const app = readFileSync(new URL("../src/App.jsx", import.meta.url), "utf8");
  assert.match(app, /const \[active, setActive\] = useKeptTab\(\);/);
  assert.match(app, /useOnNewRequest\(moduleRequestSeq,/);
});
