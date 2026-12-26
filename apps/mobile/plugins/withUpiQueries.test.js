const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const test = require("node:test");
const { XML } = require("@expo/config-plugins");
const {
  UPI_PACKAGES,
  UPI_SCHEMES,
  applyUpiQueriesToManifest,
} = require("./withUpiQueries");

test("applyUpiQueriesToManifest configures Android 11+ UPI packages and intent schemes idempotently", async () => {
  const sampleXml = `
    <manifest xmlns:android="http://schemas.android.com/apk/res/android" package="com.agrinest.mobile">
      <queries>
        <intent>
          <action android:name="android.intent.action.VIEW" />
          <category android:name="android.intent.category.BROWSABLE" />
          <data android:scheme="https" />
        </intent>
      </queries>
      <application android:name=".MainApplication" />
    </manifest>
  `;
  const parsed = await XML.parseXMLAsync(sampleXml);
  applyUpiQueriesToManifest(parsed);
  applyUpiQueriesToManifest(parsed);

  const formatted = XML.format(parsed);

  for (const pkgName of UPI_PACKAGES) {
    assert.ok(formatted.includes(`<package android:name="${pkgName}"/>`), `Missing package query ${pkgName}`);
    const matches = formatted.match(new RegExp(pkgName.replaceAll(".", "\\."), "g")) || [];
    assert.equal(matches.length, 1, `Duplicate package query for ${pkgName}`);
  }

  for (const scheme of UPI_SCHEMES) {
    assert.ok(formatted.includes(`<data android:scheme="${scheme}"/>`), `Missing scheme query ${scheme}`);
  }

  assert.ok(formatted.includes('<data android:scheme="https"/>'), "Existing https query must be preserved");
});

test("app.json registers withUpiQueries plugin", () => {
  const appJson = JSON.parse(
    fs.readFileSync(path.resolve(__dirname, "..", "app.json"), "utf8"),
  );
  assert.ok(
    Array.isArray(appJson.expo?.plugins) && appJson.expo.plugins.includes("./plugins/withUpiQueries"),
    "app.json must register ./plugins/withUpiQueries",
  );
});
