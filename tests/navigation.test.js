const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");

test("keeps privacy page out of tabBar and available from profile settings", () => {
  const appConfig = JSON.parse(fs.readFileSync(path.join(root, "miniprogram/app.json"), "utf8"));
  const tabPages = (appConfig.tabBar && appConfig.tabBar.list || []).map((item) => item.pagePath);
  const profileWxml = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.wxml"), "utf8");
  const profileJs = fs.readFileSync(path.join(root, "miniprogram/pages/profile/index.js"), "utf8");

  assert.equal(tabPages.includes("pages/privacy/index"), false);
  assert.equal(tabPages.includes("pages/profile/index"), true);
  assert.match(profileWxml, /bindtap="openPrivacySettings"/);
  assert.match(profileJs, /url:\s*"\/pages\/privacy\/index"/);
});
