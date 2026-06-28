const test = require("node:test");
const assert = require("node:assert/strict");

const {
  buildLocalDataPackage,
  createLocalDataPackageFileName,
  parseLocalDataPackage,
  serializeLocalDataPackage,
} = require("../miniprogram/utils/exportPackage");

test("builds a local encrypted data package without plaintext diary content", () => {
  const dataPackage = buildLocalDataPackage({
    exportedAt: "2026-06-28T00:00:00.000Z",
    entries: [
      {
        _id: "entry_1",
        encryptedPayload: "v2:iv:cipher:mac",
        plainText: "不应导出的明文",
      },
    ],
    localState: {
      privacyAccepted: { version: "2026-06-27", acceptedAt: 1 },
      settings: {
        hideAds: true,
        lockEnabled: true,
        locked: true,
        biometricEnabled: true,
        hasPasscode: true,
      },
      customMoods: [{ key: "custom_mood_1", label: "安稳", score: 0, color: "#D9CFC7" }],
      customScenes: [{ key: "custom_scene_1", label: "通勤路上" }],
      wrappedSecret: "v1:salt:10000:cipher",
    },
  });

  assert.equal(dataPackage.app, "sixu");
  assert.equal(dataPackage.type, "local-encrypted-backup");
  assert.equal(dataPackage.recordCount, 1);
  assert.equal(dataPackage.entries[0]._id, "entry_1");
  assert.equal(dataPackage.entries[0].encryptedPayload, "v2:iv:cipher:mac");
  assert.equal(dataPackage.entries[0].plainText, undefined);
  assert.equal(dataPackage.settings.locked, undefined);
  assert.equal(dataPackage.wrappedSecret, "v1:salt:10000:cipher");
  assert.match(serializeLocalDataPackage(dataPackage), /local-encrypted-backup/);
  assert.doesNotMatch(serializeLocalDataPackage(dataPackage), /不应导出的明文/);
});

test("creates a stable suxx package file name", () => {
  const fileName = createLocalDataPackageFileName(new Date(2026, 5, 28, 1, 2, 3));

  assert.equal(fileName, "sixu-local-data-2026-06-28-01-02-03.suxx");
});

test("parses a restorable local data package", () => {
  const parsed = parseLocalDataPackage(JSON.stringify({
    app: "sixu",
    type: "local-encrypted-backup",
    schemaVersion: 1,
    exportedAt: "2026-06-28T00:00:00.000Z",
    privacyAccepted: { version: "2026-06-27", acceptedAt: 1 },
    settings: { hideAds: true, lockEnabled: true, biometricEnabled: true, hasPasscode: true },
    customMoods: [{ key: "custom_mood_1", label: "安稳", score: 0, color: "#D9CFC7" }],
    customScenes: [{ key: "custom_scene_1", label: "通勤路上" }],
    wrappedSecret: "v1:salt:10000:cipher",
    entries: [{ _id: "entry_1", encryptedPayload: "v2:iv:cipher:mac", plainText: "不应导入" }],
  }));

  assert.equal(parsed.recordCount, 1);
  assert.equal(parsed.entries[0]._id, "entry_1");
  assert.equal(parsed.entries[0].plainText, undefined);
  assert.equal(parsed.wrappedSecret, "v1:salt:10000:cipher");
});

test("rejects packages that cannot restore encrypted entries", () => {
  assert.throws(() => parseLocalDataPackage("{"), /格式不正确/);
  assert.throws(() => parseLocalDataPackage(JSON.stringify({
    app: "sixu",
    type: "local-encrypted-backup",
    schemaVersion: 1,
    entries: [{ _id: "entry_1", encryptedPayload: "v2:iv:cipher:mac" }],
  })), /缺少恢复密钥/);
});
