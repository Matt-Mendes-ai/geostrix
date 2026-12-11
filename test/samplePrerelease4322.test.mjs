// TASKS.csv #4322 — the Woodjam sample is an asset of a GitHub PRERELEASE (tag sample-woodjam-1) on the app's own repository. The updater must
// never take that release for an app update: electron-builder publishes with releaseType "release", the app's version has no prerelease part
// (so electron-updater leaves allowPrerelease off) and the main process never turns it on or sets a channel; with it off, the GitHub provider
// asks for /releases/latest, which GitHub answers with the newest full release only. The last test runs the real provider against a release
// feed whose newest entry is the sample prerelease.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const main = readFileSync(new URL("../electron/main.js", import.meta.url), "utf8");

test("electron-builder publishes full releases; the app's version has no prerelease part", () => {
  assert.equal(pkg.build.publish.provider, "github");
  assert.equal(pkg.build.publish.releaseType, "release");
  const semver = require("semver");
  assert.ok(semver.valid(pkg.version), pkg.version);
  assert.equal(semver.prerelease(pkg.version), null, "a prerelease version would let electron-updater look at prereleases");
});

test("the main process never lets the updater look at prereleases", () => {
  assert.doesNotMatch(main, /allowPrerelease\s*=/);
  assert.doesNotMatch(main, /autoUpdater\.channel\s*=/);
  assert.doesNotMatch(main, /setFeedURL/);
  // electron-updater sets allowPrerelease from the app's version alone (a guard: fails loudly if an upgrade changes that)
  const appUpdater = readFileSync(require.resolve("electron-updater/out/AppUpdater.js"), "utf8");
  assert.match(appUpdater, /this\.allowPrerelease = hasPrereleaseComponents\(currentVersion\);/);
});

test("the GitHub provider skips a newer prerelease (the sample's) and takes the latest full release", async () => {
  const semver = require("semver");
  const { GitHubProvider } = require("electron-updater/out/providers/GitHubProvider.js");
  const asked = [];
  const feed = `<?xml version="1.0" encoding="UTF-8"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><id>1</id><title>Woodjam sample</title><link rel="alternate" type="text/html" href="https://github.com/Matt-Mendes-ai/geostrix/releases/tag/sample-woodjam-1"/><content>sample data</content></entry>
<entry><id>2</id><title>v9.0.1</title><link rel="alternate" type="text/html" href="https://github.com/Matt-Mendes-ai/geostrix/releases/tag/v9.0.1"/><content>notes</content></entry>
</feed>`;
  const executor = {
    request: async (opts) => {
      const p = opts.path;
      asked.push(p);
      if (p.endsWith("/releases.atom")) return feed;
      if (p.endsWith("/releases/latest")) return JSON.stringify({ tag_name: "v9.0.1" }); // what GitHub answers: never a prerelease
      if (p.endsWith("/releases/download/v9.0.1/latest.yml")) return "version: 9.0.1\nfiles:\n  - url: GeoStrix-Setup-9.0.1.exe\n    sha512: abc\n    size: 1\npath: GeoStrix-Setup-9.0.1.exe\nsha512: abc\nreleaseDate: '2026-12-11T00:00:00.000Z'\n";
      throw new Error(`unexpected request ${p}`);
    },
  };
  const updater = { allowPrerelease: false, channel: null, currentVersion: semver.parse(pkg.version), fullChangelog: false };
  const provider = new GitHubProvider({ provider: "github", owner: "Matt-Mendes-ai", repo: "geostrix" }, updater, { executor, platform: "win32", isUseMultipleRangeRequest: false });
  const info = await provider.getLatestVersion();
  assert.equal(info.tag, "v9.0.1");
  assert.equal(info.version, "9.0.1");
  assert.ok(asked.some((p) => p.endsWith("/releases/latest")), "it asks GitHub for the latest full release");
  assert.ok(!asked.some((p) => p.includes("sample-woodjam")), "nothing of the sample release is fetched");
});
