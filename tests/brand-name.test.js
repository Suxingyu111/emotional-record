const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");

function read(filePath) {
  return fs.readFileSync(path.join(root, filePath), "utf8");
}

function readJson(filePath) {
  return JSON.parse(read(filePath));
}

function readPngSize(filePath) {
  const buffer = fs.readFileSync(path.join(root, filePath));
  return {
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
  };
}

test("uses the public mini program name while keeping existing data identifiers compatible", () => {
  const appJson = readJson("miniprogram/app.json");
  const recordPageJson = readJson("miniprogram/pages/record/index.json");
  const packageJson = readJson("package.json");
  const readme = read("README.md");
  const exportPackage = read("miniprogram/utils/exportPackage.js");

  assert.equal(appJson.window.navigationBarTitleText, "私叙心情本");
  assert.equal(recordPageJson.navigationBarTitleText, "私叙心情本");
  assert.match(packageJson.description, /私叙心情本/);
  assert.match(readme, /^# 私叙心情本/m);
  assert.match(readme, /只属于你的情绪小本本/);

  assert.match(exportPackage, /app:\s*"sixu"/);
  assert.match(exportPackage, /data\.app !== "sixu"/);
});

test("keeps the generated public app icon assets available at upload-ready sizes", () => {
  const manifest = readJson("miniprogram/images/sixu/manifest.json");
  const brandAsset = manifest.brandAssets.find((asset) => asset.name === "sixu-moodbook-app-icon");

  assert.ok(brandAsset);
  assert.deepEqual(readPngSize("docs/design/brand/sixu-moodbook-app-icon-1024.png"), {
    width: 1024,
    height: 1024,
  });
  assert.deepEqual(readPngSize("docs/design/brand/sixu-moodbook-app-icon-256.png"), {
    width: 256,
    height: 256,
  });
  assert.equal(brandAsset.png, "docs/design/brand/sixu-moodbook-app-icon-1024.png");
  assert.match(brandAsset.prompt, /心情本/);
});
