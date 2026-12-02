import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const file = name => readFile(new URL("../" + name, import.meta.url), "utf8");
test("candidate release metadata, Account label and closed induction gate", async () => {
  const pkg = JSON.parse(await file("package.json"));
  const lock = JSON.parse(await file("package-lock.json"));
  const gradle = await file("android/app/build.gradle");
  const induction = await file("src/author-induction.js");
  assert.equal(pkg.version, "0.2.4");
  assert.equal(lock.version, pkg.version);
  assert.equal(lock.packages[""].version, pkg.version);
  assert.match(gradle, /versionCode\s+10\b/);
  assert.equal(gradle.match(/versionName\s+"([^"]+)"/)?.[1], pkg.version);
  const html = await file("dist/index.html");
  assert.equal(html.match(/id="account-version">([^<]+)/)?.[1], pkg.version);
  assert.equal(JSON.parse(await file("dist/build-info.json")).version, pkg.version);
  assert.match(induction, /AUTHOR_INDUCTION_ENABLED\s*=\s*false/);
});
test("Account Privacy information points to Privacy Policy", async () => {
  const html = await file("src/index.html");
  assert.match(html, /data-external="https:\/\/blackwoodpublishing\.co\.uk\/pages\/privacy-policy\.html"/);
});
