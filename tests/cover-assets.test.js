const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const coverPath = "miniprogram/images/sixu/brand/sixu-moodbook-cover-720.jpg";
const coverRuntimeSrc = "/images/sixu/brand/sixu-moodbook-cover-720.jpg";
const coverSourcePath = "docs/design/brand/sixu-moodbook-cover-source.png";
const lockPages = ["record", "calendar", "review", "profile", "privacy"];

function read(filePath) {
  return fs.readFileSync(path.join(root, filePath), "utf8");
}

function readJpegSize(filePath) {
  const buffer = fs.readFileSync(path.join(root, filePath));
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) break;
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    if (marker >= 0xc0 && marker <= 0xc3) {
      return {
        height: buffer.readUInt16BE(offset + 5),
        width: buffer.readUInt16BE(offset + 7),
      };
    }
    offset += 2 + length;
  }
  throw new Error(`Cannot read JPEG dimensions from ${filePath}`);
}

test("loads a branded cover before the record page content", () => {
  const recordWxml = read("miniprogram/pages/record/index.wxml");
  const recordJs = read("miniprogram/pages/record/index.js");
  const appJs = read("miniprogram/app.js");
  const appWxss = read("miniprogram/app.wxss");

  assert.match(recordWxml, /wx:if="\{\{showLaunchCover\}\}"[^>]+class="launch-cover"/);
  assert.match(recordWxml, new RegExp(coverRuntimeSrc));
  assert.match(recordWxml, /私叙心情本/);
  assert.match(recordJs, /showLaunchCover:\s*false/);
  assert.match(recordJs, /prepareLaunchCover/);
  assert.match(recordJs, /hideLaunchCover/);
  assert.match(appJs, /launchCoverShown:\s*false/);
  assert.match(appWxss, /\.launch-cover\s*\{/);
});

test("uses the generated cover image on every lock screen", () => {
  lockPages.forEach((page) => {
    const wxml = read(`miniprogram/pages/${page}/index.wxml`);
    assert.match(wxml, /lock-cover-panel/);
    assert.match(wxml, /lock-cover-image/);
    assert.match(wxml, new RegExp(coverRuntimeSrc));
  });
});

test("keeps cover assets available without bloating the mini program package", () => {
  const runtimeStat = fs.statSync(path.join(root, coverPath));
  const sourceStat = fs.statSync(path.join(root, coverSourcePath));
  const runtimeSize = readJpegSize(coverPath);
  const manifest = read("miniprogram/images/sixu/manifest.json");

  assert.ok(runtimeStat.size > 20 * 1024);
  assert.ok(runtimeStat.size < 700 * 1024);
  assert.ok(runtimeSize.width >= 900);
  assert.ok(runtimeSize.height >= 1600);
  assert.ok(sourceStat.size > runtimeStat.size);
  assert.match(manifest, /sixu-moodbook-cover/);
  assert.match(manifest, new RegExp(coverPath));
  assert.match(manifest, new RegExp(coverSourcePath));
});
