const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

test("protects the privacy page with the same local privacy lock", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");
  const privacyWxml = read("miniprogram/pages/privacy/index.wxml");

  assert.match(privacyJs, /promptUnlock/);
  assert.match(privacyJs, /requestUnlock/);
  assert.match(privacyJs, /forgotPasscode/);
  assert.match(privacyJs, /handlePasscodeRecoveryConfirm/);
  assert.match(privacyJs, /const unlocked = await promptUnlock\(this\)/);
  assert.match(privacyWxml, /wx:if="{{locked}}"/);
  assert.match(privacyWxml, /bindtap="unlock"/);
  assert.match(privacyWxml, /bindtap="forgotPasscode"/);
});

test("does not silently truncate local long-image exports", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");
  const privacyWxml = read("miniprogram/pages/privacy/index.wxml");
  const privacyWxss = read("miniprogram/pages/privacy/index.wxss");

  assert.doesNotMatch(privacyJs, /limit:\s*80/);
  assert.doesNotMatch(privacyJs, /\.slice\(0,\s*34\)/);
  assert.match(privacyJs, /buildExportRows/);
  assert.match(privacyJs, /exportCanvasHeight/);
  assert.match(privacyJs, /EXPORT_PAGE_MAX_HEIGHT/);
  assert.match(privacyWxml, /height:\s*\{\{exportCanvasHeight\}\}px/);
  assert.doesNotMatch(privacyWxss, /height:\s*1200px/);
});

test("does not promise to delete exported album images", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");

  assert.match(privacyJs, /不会删除已保存到系统相册的导出图片/);
  assert.doesNotMatch(privacyJs, /删除记录、统计缓存、导出文件和本地设置/);
});

test("removes historical cloud functions from the deployable project", () => {
  const projectConfig = read("project.config.json");

  assert.equal(fs.existsSync(path.join(root, "cloudfunctions")), false);
  assert.doesNotMatch(projectConfig, /cloudfunctionRoot/);
  assert.doesNotMatch(projectConfig, /cloudfunctionTemplateRoot/);
});

test("refreshes record date before showing and saving", () => {
  const recordJs = read("miniprogram/pages/record/index.js");

  assert.match(recordJs, /refreshToday\(\)/);
  assert.match(recordJs, /onShow\(\)\s*\{[\s\S]*this\.refreshToday\(\)/);
  assert.match(recordJs, /async saveEntry\(\)\s*\{[\s\S]*this\.refreshToday\(\)/);
});

test("adds an explicit export confirmation and temp file cleanup", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");

  assert.match(privacyJs, /exportConfirm/);
  assert.match(privacyJs, /albumAuthFailed/);
  assert.match(privacyJs, /openAlbumSettings/);
  assert.match(privacyJs, /wx\.openSetting/);
  assert.match(privacyJs, /cleanupTempExportFile/);
  assert.match(privacyJs, /getFileSystemManager/);
});

test("keeps local package export and import inside the mini program file space", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");
  const privacyWxml = read("miniprogram/pages/privacy/index.wxml");

  assert.doesNotMatch(privacyJs, /wx\.shareFileMessage/);
  assert.doesNotMatch(privacyJs, /wx\.miniapp\.shareFile/);
  assert.doesNotMatch(privacyJs, /wx\.chooseMessageFile/);
  assert.match(privacyJs, /LOCAL_DATA_PACKAGE_FILES_KEY/);
  assert.match(privacyJs, /rememberLocalDataPackageFile/);
  assert.match(privacyJs, /getLatestLocalDataPackageFile/);
  assert.match(privacyJs, /writeFileSync/);
  assert.match(privacyJs, /readFile\(/);
  assert.match(privacyJs, /restoreEncryptedEntries/);
  assert.match(privacyJs, /restoreLocalExportState/);
  assert.match(privacyWxml, /导入本地数据包/);
});

test("limits local package imports and handles privacy authorization failures", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");

  assert.match(privacyJs, /MAX_LOCAL_DATA_PACKAGE_BYTES/);
  assert.match(privacyJs, /calculateTextByteLength/);
  assert.match(privacyJs, /数据包过大，请保留 2MB 以内的本机备份文件/);
  assert.match(privacyJs, /isPrivacyAuthorizationError/);
  assert.match(privacyJs, /需要微信隐私授权/);
});

test("shows local package and album boundaries directly on the privacy page", () => {
  const privacyWxml = read("miniprogram/pages/privacy/index.wxml");

  assert.match(privacyWxml, /数据包只保存在小程序本机文件空间/);
  assert.match(privacyWxml, /长图会进入系统相册，销毁不会删除相册图片/);
});

test("keeps private devtools config out of git and disables upload source maps", () => {
  const gitignore = read(".gitignore");
  const projectConfig = JSON.parse(read("project.config.json"));

  assert.match(gitignore, /project\.private\.config\.json/);
  assert.equal(projectConfig.setting.uploadWithSourceMap, false);
});

test("allows six-digit numeric privacy passcodes in visible setup copy", () => {
  const localJs = read("miniprogram/services/local.js");
  const recordJs = read("miniprogram/pages/record/index.js");
  const privacyJs = read("miniprogram/pages/privacy/index.js");

  assert.match(localJs, /至少 6 位/);
  assert.doesNotMatch(localJs, /同时包含字母和数字/);
  assert.match(recordJs, /至少 6 位/);
  assert.doesNotMatch(recordJs, /含字母和数字|包含字母和数字/);
  assert.match(privacyJs, /至少 6 位/);
  assert.doesNotMatch(privacyJs, /含字母和数字|包含字母和数字/);
});

test("keeps privacy lock setup retryable after passcode creation fails", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");
  const recordJs = read("miniprogram/pages/record/index.js");

  assert.match(privacyJs, /catch \(error\) \{[\s\S]*this\.refresh\(\)/);
  assert.match(privacyJs, /await setLockPasscode\(this\.data\.modalInput\)/);
  assert.match(privacyJs, /catch \(error\) \{[\s\S]*this\.setPasscode\(\{/);
  assert.match(privacyJs, /setPasscode\(options\) \{[\s\S]*showPageModal\(this,\s*"setPasscode"[\s\S]*showInput:\s*true/);
  assert.doesNotMatch(privacyJs, /showPageModal\(this,\s*"notice",\s*\{\s*variant:\s*"danger",\s*title:\s*"口令格式不正确"[\s\S]*confirmText:\s*"重新设置"/);
  assert.doesNotMatch(privacyJs, /confirmText:\s*"重新设置"/);
  assert.doesNotMatch(recordJs, /confirmText:\s*"重新设置"/);
  assert.match(recordJs, /async onModalConfirm\(\)/);
  assert.match(recordJs, /await setLockPasscode\(this\.data\.modalInput\)/);
  assert.match(privacyJs, /confirmText:\s*modalOptions\.confirmText \|\| "完成设置"/);
});

test("rolls the privacy lock switch back when passcode setup is required", () => {
  const privacyJs = read("miniprogram/pages/privacy/index.js");

  assert.match(privacyJs, /toggleLock\(event\) \{[\s\S]*event\.detail\.value && !this\.data\.settings\.hasPasscode[\s\S]*this\.refresh\(\)[\s\S]*"settings\.lockEnabled":\s*false[\s\S]*this\.setPasscode\(\)/);
});

test("removes decorative passcode dots above modal inputs", () => {
  const modalWxml = read("miniprogram/components/sixu-modal/index.wxml");
  const modalWxss = read("miniprogram/components/sixu-modal/index.wxss");

  assert.doesNotMatch(modalWxml, /modal\.showPasscode/);
  assert.doesNotMatch(modalWxml, /sixu-passcode-dots/);
  assert.doesNotMatch(modalWxss, /sixu-passcode-dots/);
});

test("removes decorative passcode dots from lock screens", () => {
  [
    "miniprogram/pages/record/index.wxml",
    "miniprogram/pages/calendar/index.wxml",
    "miniprogram/pages/review/index.wxml",
    "miniprogram/pages/profile/index.wxml",
    "miniprogram/pages/privacy/index.wxml",
  ].forEach((relativePath) => {
    assert.doesNotMatch(read(relativePath), /passcode-dots/);
  });

  assert.doesNotMatch(read("miniprogram/app.wxss"), /\.passcode-dots/);
  assert.doesNotMatch(read("miniprogram/pages/record/index.wxss"), /\.passcode-dots/);
});
