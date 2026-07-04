const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const CryptoJS = require("../miniprogram/vendor/crypto-js");

function loadEntriesService(options) {
  const settings = options || {};
  const storage = settings.initialStorage || {};
  global.wx = {
    getStorageSync(key) {
      return storage[key];
    },
    setStorageSync(key, value) {
      if (settings.failSetStorage && settings.failSetStorage(key, value)) {
        throw new Error("setStorageSync:fail quota exceeded");
      }
      storage[key] = value;
    },
    removeStorageSync(key) {
      delete storage[key];
    },
  };

  delete require.cache[require.resolve("../miniprogram/services/local")];
  delete require.cache[require.resolve("../miniprogram/services/entries")];

  return {
    storage,
    entries: require("../miniprogram/services/entries"),
  };
}

test("stores diary entries only in local storage with encrypted text", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  await assert.rejects(() => local.setLockPasscode("12345"), /至少 6 位/);
  const savedWithoutPasscode = await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: ["daily"],
    text: "没有口令时不能落盘。",
  });
  assert.equal(savedWithoutPasscode.plainText, "没有口令时不能落盘。");
  assert.equal(typeof storage.sixu_local_secret, "string");
  assert.equal(storage.sixu_wrapped_secret, undefined);

  await local.setLockPasscode("123456");

  const saved = await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: ["daily"],
    text: "今天只存在本机。",
  });

  assert.equal(saved.plainText, "今天只存在本机。");
  assert.deepEqual(storage.sixu_entries, {
    version: 2,
    ids: [savedWithoutPasscode._id, saved._id],
  });
  assert.equal(storage.sixu_local_secret, undefined);
  const firstStoredEntry = storage[`sixu_entry_${savedWithoutPasscode._id}`];
  assert.equal(firstStoredEntry.plainText, undefined);
  assert.equal(firstStoredEntry.date, undefined);
  assert.equal(firstStoredEntry.moodLabel, undefined);
  assert.equal(firstStoredEntry.encryptedText, undefined);
  assert.match(firstStoredEntry.encryptedPayload, /^v2:/);

  const listed = await entries.listEntries({ limit: 10 });
  assert.equal(listed.length, 2);
  assert.equal(listed[0]._id, saved._id);
  assert.equal(listed[0].plainText, "今天只存在本机。");

  const exported = entries.exportEncryptedEntries();
  assert.equal(exported.length, 2);
  assert.equal(exported[1]._id, saved._id);
  assert.match(exported[1].encryptedPayload, /^v2:/);
  assert.equal(exported[1].plainText, undefined);
  assert.equal(exported[1].date, undefined);
});

test("deletes and clears local diary entries", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");
  await local.setLockPasscode("123456");
  const saved = await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "happy", label: "开心", score: 3, color: "#FFD66B" },
    sceneKeys: [],
    text: "",
  });

  const result = await entries.softDeleteEntry(saved._id);
  assert.equal(result.stats.updated, 1);
  assert.equal((await entries.listEntries({ limit: 10 })).length, 0);
  assert.deepEqual(storage.sixu_entries, { version: 2, ids: [] });
  assert.equal(storage[`sixu_entry_${saved._id}`], undefined);

  entries.clearAllEntries();
  assert.equal(storage.sixu_entries, undefined);
});

test("updates a local diary entry by rewriting the encrypted payload", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");
  await local.setLockPasscode("123456");
  const saved = await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: ["daily"],
    text: "原来的正文。",
  });
  const storedBefore = storage[`sixu_entry_${saved._id}`].encryptedPayload;

  const updated = await entries.updateEntry(saved._id, {
    mood: { key: "happy", label: "开心", score: 3, color: "#FFD66B" },
    sceneKeys: ["work_pressure"],
    text: "修改后的正文。",
  });

  assert.equal(updated._id, saved._id);
  assert.equal(updated.date, "2026-06-27");
  assert.equal(updated.moodKey, "happy");
  assert.deepEqual(updated.sceneKeys, ["work_pressure"]);
  assert.equal(updated.plainText, "修改后的正文。");
  assert.equal(updated.clientCreatedAt, saved.clientCreatedAt);
  assert.equal(updated.createdAt, saved.createdAt);
  assert.ok(updated.updatedAt >= saved.updatedAt);
  assert.notEqual(storage[`sixu_entry_${saved._id}`].encryptedPayload, storedBefore);
  assert.equal(storage[`sixu_entry_${saved._id}`].plainText, undefined);
  assert.equal((await entries.listEntries({ limit: 10 }))[0].plainText, "修改后的正文。");
});

test("migrates legacy single-key entry arrays into sharded local storage", () => {
  const { entries, storage } = loadEntriesService();

  storage.sixu_entries = [
    { _id: "legacy_1", encryptedPayload: "v2:legacy-payload-1" },
    { _id: "legacy_2", encryptedPayload: "v2:legacy-payload-2", plainText: "should be dropped" },
  ];

  const exported = entries.exportEncryptedEntries();

  assert.deepEqual(exported, [
    { _id: "legacy_1", encryptedPayload: "v2:legacy-payload-1" },
    { _id: "legacy_2", encryptedPayload: "v2:legacy-payload-2" },
  ]);
  assert.deepEqual(storage.sixu_entries, { version: 2, ids: ["legacy_1", "legacy_2"] });
  assert.deepEqual(storage.sixu_entry_legacy_1, { _id: "legacy_1", encryptedPayload: "v2:legacy-payload-1" });
  assert.deepEqual(storage.sixu_entry_legacy_2, { _id: "legacy_2", encryptedPayload: "v2:legacy-payload-2" });
});

test("reports local storage write failures with recovery guidance", async () => {
  const { entries } = loadEntriesService({
    failSetStorage: (key) => key.startsWith("sixu_entry_"),
  });

  await assert.rejects(() => entries.addEntry({
    date: "2026-06-28",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: ["daily"],
    text: "空间不足时要给出可理解的提示。",
  }), /本机存储空间不足，请先导出备份或删除旧记录/);
});

test("keeps old decrypted-entry compatibility after sharding migration", async () => {
  const { entries, storage } = loadEntriesService();
  const { createLocalSecret, encryptText } = require("../miniprogram/utils/privacyCrypto");
  const secret = createLocalSecret("legacy-entry-secret");

  storage.sixu_local_secret = secret;
  storage.sixu_entries = [
    {
      _id: "legacy_entry",
      date: "2026-06-27",
      moodKey: "calm",
      moodLabel: "平静",
      moodScore: 1,
      moodColor: "#A9D7F5",
      sceneKeys: [],
      encryptedText: encryptText("旧格式正文", secret),
      clientCreatedAt: 100,
      createdAt: 100,
      updatedAt: 100,
      deletedAt: null,
    },
  ];

  const listed = await entries.listEntries({ limit: 10 });

  assert.equal(listed.length, 1);
  assert.equal(listed[0].plainText, "旧格式正文");
  assert.deepEqual(storage.sixu_entries, { version: 2, ids: ["legacy_entry"] });
  assert.match(storage.sixu_entry_legacy_entry.encryptedText, /^v2:/);
});

test("wraps the diary secret with the privacy passcode when lock is enabled", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  await local.setLockPasscode("123456");
  await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: [],
    text: "需要口令才能重新打开的正文。",
  });

  assert.equal(storage.sixu_local_secret, undefined);
  assert.equal(typeof storage.sixu_wrapped_secret, "string");
  assert.equal((await entries.listEntries({ limit: 10 }))[0].plainText, "需要口令才能重新打开的正文。");

  local.lockIfEnabled();
  await assert.rejects(() => entries.listEntries({ limit: 10 }), /请先使用隐私锁口令解锁/);
  assert.equal(local.unlockWithPasscode("654321"), false);
  assert.equal(local.unlockWithPasscode("123456"), true);
  assert.equal((await entries.listEntries({ limit: 10 }))[0].plainText, "需要口令才能重新打开的正文。");
});

test("migrates old high-iteration privacy locks after a successful unlock", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");
  const {
    hashPasscode,
    wrapSecretWithPasscode,
    getDefaultPasscodeIterations,
    createLocalSecret,
  } = require("../miniprogram/utils/privacyCrypto");

  const secret = createLocalSecret("legacy-secret");
  storage.sixu_lock_enabled = true;
  storage.sixu_locked = true;
  storage.sixu_lock_hash = hashPasscode("123456", "old-hash-salt", { iterations: 100000 });
  storage.sixu_wrapped_secret = wrapSecretWithPasscode(secret, "123456", { salt: "old-wrap-salt", iterations: 100000 });
  local.lockIfEnabled();

  assert.equal(local.unlockWithPasscode("123456"), true);
  assert.match(storage.sixu_lock_hash, /^v2:old-hash-salt:100000:/);
  assert.match(storage.sixu_wrapped_secret, /^v1:old-wrap-salt:100000:/);
  await waitForDeferredWork(() => storage.sixu_lock_hash === undefined);
  assert.equal(getDefaultPasscodeIterations(), 10000);
  assert.equal(storage.sixu_lock_hash, undefined);
  assert.match(storage.sixu_wrapped_secret, /^v1:[^:]+:10000:/);
  local.lockIfEnabled();
  assert.equal(local.unlockWithPasscode("123456"), true);
});

test("keeps the session secret for biometric unlock after background locking", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  installBiometricApis();

  await local.setLockPasscode("123456");
  await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: [],
    text: "切后台后也应该能用指纹打开。",
  });

  local.updateSetting("biometricEnabled", true);
  local.lockIfEnabled();

  assert.equal(storage.sixu_locked, true);
  assert.equal(await local.authenticateWithBiometric(), true);
  assert.equal(storage.sixu_locked, false);
  assert.equal((await entries.listEntries({ limit: 10 }))[0].plainText, "切后台后也应该能用指纹打开。");
});

test("pauses automatic locking while exporting or importing local package files", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  await local.setLockPasscode("123456");
  await entries.addEntry({
    date: "2026-06-29",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: [],
    text: "文件导入导出期间不要被锁屏打断。",
  });

  local.pauseAutoLock();
  local.lockIfEnabled();

  assert.equal(storage.sixu_locked, false);
  assert.equal((await entries.listEntries({ limit: 10 }))[0].plainText, "文件导入导出期间不要被锁屏打断。");

  local.resumeAutoLock(0);
  local.lockIfEnabled();

  assert.equal(storage.sixu_locked, true);
  await assert.rejects(() => entries.listEntries({ limit: 10 }), /请先使用隐私锁口令解锁/);
});

test("restores the local secret after cold-start fingerprint unlock", async () => {
  const firstRuntime = loadEntriesService();
  const local = require("../miniprogram/services/local");
  const entries = firstRuntime.entries;

  installBiometricApis();

  await local.setLockPasscode("123456");
  await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: [],
    text: "冷启动后同一个指纹也应该能打开。",
  });

  assert.equal(await local.verifyBiometricForEnable(["fingerPrint"]), true);
  local.updateSetting("biometricEnabled", true);
  local.lockIfEnabled();

  const persistedStorage = firstRuntime.storage;
  assert.equal(persistedStorage.sixu_locked, true);
  assert.equal(typeof persistedStorage.sixu_biometric_secret, "string");
  assert.equal(typeof persistedStorage.sixu_biometric_secret_token, "string");

  const secondRuntime = loadEntriesService({ initialStorage: persistedStorage });
  const coldLocal = require("../miniprogram/services/local");
  installBiometricApis();

  assert.equal(await coldLocal.authenticateWithBiometric(), true);
  assert.equal(persistedStorage.sixu_locked, false);
  assert.equal((await secondRuntime.entries.listEntries({ limit: 10 }))[0].plainText, "冷启动后同一个指纹也应该能打开。");
});

test("rebuilds missing fingerprint material after passcode unlock for existing users", async () => {
  const firstRuntime = loadEntriesService();
  const local = require("../miniprogram/services/local");
  const entries = firstRuntime.entries;

  installBiometricApis();

  await local.setLockPasscode("123456");
  await entries.addEntry({
    date: "2026-06-27",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: [],
    text: "旧版本状态补建材料后也能用指纹打开。",
  });
  firstRuntime.storage.sixu_biometric_enabled = true;
  firstRuntime.storage.sixu_locked = true;
  delete firstRuntime.storage.sixu_biometric_secret;
  delete firstRuntime.storage.sixu_biometric_secret_token;

  const secondRuntime = loadEntriesService({ initialStorage: firstRuntime.storage });
  const oldStateLocal = require("../miniprogram/services/local");
  installBiometricApis();

  assert.equal(await oldStateLocal.authenticateWithBiometric(), false);
  assert.equal(oldStateLocal.unlockWithPasscode("123456"), true);
  await waitForDeferredWork(() => typeof secondRuntime.storage.sixu_biometric_secret === "string");

  const thirdRuntime = loadEntriesService({ initialStorage: secondRuntime.storage });
  const repairedLocal = require("../miniprogram/services/local");
  installBiometricApis();

  thirdRuntime.storage.sixu_locked = true;
  assert.equal(await repairedLocal.authenticateWithBiometric(), true);
  assert.equal((await thirdRuntime.entries.listEntries({ limit: 10 }))[0].plainText, "旧版本状态补建材料后也能用指纹打开。");
});

test("does not treat non-zero soter success results as fingerprint verification", async () => {
  const firstRuntime = loadEntriesService();
  const local = require("../miniprogram/services/local");

  installBiometricApis({
    startSoterAuthentication({ success }) {
      success({ authMode: "fingerPrint", errCode: 90011, errMsg: "auth failed" });
    },
  });

  await local.setLockPasscode("123456");
  assert.equal(await local.verifyBiometricForEnable(["fingerPrint"]), false);
  local.updateSetting("biometricEnabled", true);
  assert.equal(typeof firstRuntime.storage.sixu_biometric_secret, "undefined");
});

test("does not lock or clear the session while enabling fingerprint authentication", async () => {
  const { storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  await local.setLockPasscode("123456");
  installBiometricApis({
    startSoterAuthentication({ success }) {
      local.lockIfEnabled();
      success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  assert.equal(await local.verifyBiometricForEnable(["fingerPrint"]), true);
  assert.equal(storage.sixu_locked, false);
  assert.equal(typeof storage.sixu_biometric_secret, "string");
  assert.equal(typeof storage.sixu_biometric_secret_token, "string");
});

test("restores the local secret for forgotten passcode reset after fingerprint verification", async () => {
  const firstRuntime = loadEntriesService();
  const local = require("../miniprogram/services/local");

  installBiometricApis();

  await local.setLockPasscode("123456");
  assert.equal(await local.verifyBiometricForEnable(["fingerPrint"]), true);
  local.updateSetting("biometricEnabled", true);
  local.lockIfEnabled();

  const secondRuntime = loadEntriesService({ initialStorage: firstRuntime.storage });
  const coldLocal = require("../miniprogram/services/local");
  installBiometricApis();

  assert.equal(await coldLocal.verifyBiometricForPasscodeReset(), true);
  assert.equal(coldLocal.canResetPasscodeWithCurrentSecret(), true);
  await coldLocal.resetLockPasscodeWithCurrentSecret("654321");

  assert.equal(secondRuntime.storage.sixu_locked, false);
  assert.equal(coldLocal.unlockWithPasscode("123456"), false);
  assert.equal(coldLocal.unlockWithPasscode("654321"), true);
});

test("validates custom mood and scene labels before storing them locally", () => {
  loadEntriesService();
  const local = require("../miniprogram/services/local");

  assert.equal(local.addCustomMood(" 安稳 ")[0].label, "安稳");
  assert.equal(local.addCustomMood("安稳").length, 1);
  assert.equal(local.removeCustomMood(local.getCustomMoods()[0].key).length, 0);
  assert.throws(() => local.addCustomMood("加我微信"), /链接、联系方式或推广内容/);

  assert.equal(local.addCustomScene(" 通勤 路上 ")[0].label, "通勤 路上");
  assert.equal(local.addCustomScene("通勤 路上").length, 1);
  assert.equal(local.removeCustomScene(local.getCustomScenes()[0].key).length, 0);
  assert.throws(() => local.addCustomScene("这是一个特别特别长的场景"), /最多 8 个字/);
});

test("exposes only exportable local privacy state for encrypted backups", async () => {
  loadEntriesService();
  const local = require("../miniprogram/services/local");

  local.acceptPrivacy("2026-06-27");
  await local.setLockPasscode("123456");
  local.updateSetting("biometricEnabled", true);
  local.addCustomMood("安稳");
  local.addCustomScene("通勤");

  const state = local.getLocalExportState();

  assert.equal(state.privacyAccepted.version, "2026-06-27");
  assert.equal(state.settings.hasPasscode, true);
  assert.equal(state.customMoods[0].label, "安稳");
  assert.equal(state.customScenes[0].label, "通勤");
  assert.match(state.wrappedSecret, /^v1:/);
  assert.equal(Object.prototype.hasOwnProperty.call(state, "sessionSecret"), false);
});

test("restores encrypted entries and local state from a backup package", async () => {
  const { entries, storage } = loadEntriesService();
  const local = require("../miniprogram/services/local");

  local.acceptPrivacy("2026-06-27");
  await local.setLockPasscode("123456");
  local.updateSetting("biometricEnabled", true);
  local.addCustomMood("安稳");
  local.addCustomScene("通勤");
  const saved = await entries.addEntry({
    date: "2026-06-28",
    mood: { key: "calm", label: "平静", score: 1, color: "#A9D7F5" },
    sceneKeys: ["daily"],
    text: "要迁移到新手机的正文。",
  });
  const backup = {
    privacyAccepted: local.getLocalExportState().privacyAccepted,
    settings: local.getLocalExportState().settings,
    customMoods: local.getLocalExportState().customMoods,
    customScenes: local.getLocalExportState().customScenes,
    wrappedSecret: local.getLocalExportState().wrappedSecret,
    entries: entries.exportEncryptedEntries(),
  };

  entries.clearAllEntries();
  local.clearLocalPrivateData();
  assert.equal(storage.sixu_entries, undefined);
  assert.equal(storage[`sixu_entry_${saved._id}`], undefined);

  assert.equal(entries.restoreEncryptedEntries(backup.entries), 1);
  local.restoreLocalExportState(backup);

  assert.equal(storage.sixu_locked, true);
  assert.equal(storage.sixu_biometric_enabled, false);
  assert.equal(local.getSettings().hasPasscode, true);
  assert.equal(local.unlockWithPasscode("123456"), true);
  const restored = await entries.listEntries({ limit: 10 });
  assert.equal(restored.length, 1);
  assert.equal(restored[0]._id, saved._id);
  assert.equal(restored[0].plainText, "要迁移到新手机的正文。");
  assert.equal(local.getCustomMoods()[0].label, "安稳");
  assert.equal(local.getCustomScenes()[0].label, "通勤");
});

test("sets passcode successfully with only asynchronous wx random APIs available", async () => {
  const { local, storage } = loadLocalServiceInMiniProgramContext();

  await local.setLockPasscode("123456");

  assert.equal(storage.sixu_lock_enabled, true);
  assert.equal(storage.sixu_locked, false);
  assert.equal(typeof storage.sixu_wrapped_secret, "string");
  assert.equal(storage.sixu_local_secret, undefined);
  assert.equal(local.getSettings().hasPasscode, true);
  assert.equal(local.unlockWithPasscode("123456"), true);
});

async function waitForDeferredWork(predicate) {
  for (let index = 0; index < 60; index += 1) {
    if (!predicate || predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting for deferred work");
}

function installBiometricApis(overrides) {
  global.wx.checkIsSupportSoterAuthentication = ({ success }) => {
    success({ supportMode: ["fingerPrint"] });
  };
  global.wx.checkIsSoterEnrolledInDevice = ({ success }) => {
    success({ isEnrolled: true });
  };
  global.wx.startSoterAuthentication = ({ success }) => {
    success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
  };
  Object.assign(global.wx, overrides || {});
}

function loadLocalServiceInMiniProgramContext() {
  const storage = {};
  const moduleCache = {};
  const sandbox = {
    module: null,
    exports: null,
    console,
    wx: {
      getStorageSync(key) {
        return storage[key];
      },
      setStorageSync(key, value) {
        storage[key] = value;
      },
      removeStorageSync(key) {
        delete storage[key];
      },
      getRandomValues({ length, success }) {
        setTimeout(() => {
          success({ randomValues: makeArrayBuffer(length) });
        }, 0);
      },
    },
    ArrayBuffer,
    Uint8Array,
    Promise,
    setTimeout,
    clearTimeout,
  };

  const loadModule = (absolutePath) => {
    if (moduleCache[absolutePath]) return moduleCache[absolutePath].exports;
    const code = fs.readFileSync(absolutePath, "utf8");
    const module = { exports: {} };
    moduleCache[absolutePath] = module;
    const dirname = path.dirname(absolutePath);
    const localRequire = (request) => {
      if (request === "../vendor/crypto-js") return CryptoJS;
      if (request === "node:crypto") throw new Error("node crypto is unavailable in mini program runtime");
      if (request.startsWith(".")) {
        const resolved = path.resolve(dirname, `${request}.js`);
        return loadModule(resolved);
      }
      throw new Error(`Unexpected require: ${request}`);
    };
    const wrapper = vm.runInNewContext(
      `(function(require, module, exports, __dirname, __filename) {\n${code}\n})`,
      sandbox,
      { filename: absolutePath }
    );
    wrapper(localRequire, module, module.exports, dirname, absolutePath);
    return module.exports;
  };

  return {
    storage,
    local: loadModule(path.join(__dirname, "../miniprogram/services/local.js")),
  };
}

function makeArrayBuffer(length) {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = (index * 29 + 11) % 256;
  }
  return bytes.buffer;
}
