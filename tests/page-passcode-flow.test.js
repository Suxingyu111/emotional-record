const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const CryptoJS = require("../miniprogram/vendor/crypto-js");

test("privacy page completes passcode setup with native async random values", async () => {
  const { page, storage } = loadMiniProgramPage("pages/privacy/index.js");

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();

  assert.equal(typeof storage.sixu_wrapped_secret, "string");
  assert.equal(storage.sixu_lock_enabled, true);
  assert.equal(page.data.settings.hasPasscode, true);
  assert.equal(page.data.modalAction, "notice");
  assert.equal(page.data.modal.title, "已开启隐私锁");
});

test("privacy page shows local storage state without a confirmation action", () => {
  const { page, storage } = loadMiniProgramPage("pages/privacy/index.js");

  page.refresh();

  assert.equal(page.data.privacyAccepted, true);
  assert.equal(storage.sixu_privacy_accepted.version, "2026-06-27");
  assert.equal(page.acceptPrivacy, undefined);
});

test("privacy page verifies biometrics before enabling quick unlock", async () => {
  const authCalls = [];
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();
  await page.toggleBiometric({ detail: { value: true } });

  assert.equal(authCalls.length, 1);
  assert.deepEqual(Array.from(authCalls[0].requestAuthModes), ["fingerPrint"]);
  assert.match(authCalls[0].challenge, /^sixu-enable-biometric-/);
  assert.equal(authCalls[0].authContent, "验证后开启指纹快捷解锁");
  assert.equal(storage.sixu_biometric_enabled, true);
  assert.equal(storage.sixu_lock_enabled, true);
  assert.equal(toastMessages[toastMessages.length - 1].title, "已开启快捷解锁");
});

test("privacy page keeps biometric quick unlock disabled when verification fails", async () => {
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication({ fail }) {
      fail({ errMsg: "startSoterAuthentication:fail auth deny" });
    },
  });

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();
  await page.toggleBiometric({ detail: { value: true } });

  assert.equal(storage.sixu_biometric_enabled, false);
  assert.equal(page.data.settings.biometricEnabled, false);
  assert.equal(toastMessages[toastMessages.length - 1].title, "验证未通过，已保持关闭");
});

test("privacy page keeps biometric switch on when controlled switch bounces during verification", async () => {
  const authCalls = [];
  let pendingAuth = null;
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      pendingAuth = options;
    },
  });

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();

  const enablePromise = page.toggleBiometric({ detail: { value: true } });
  assert.equal(page.data.biometricSwitchPending, true);
  assert.equal(page.data.settings.biometricEnabled, true);
  await waitForCondition(() => pendingAuth);

  await page.toggleBiometric({ detail: { value: false } });
  assert.equal(storage.sixu_biometric_enabled, undefined);
  assert.equal(page.data.biometricSwitchPending, true);

  pendingAuth.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
  await enablePromise;

  assert.equal(authCalls.length, 1);
  assert.equal(storage.sixu_biometric_enabled, true);
  assert.equal(page.data.settings.biometricEnabled, true);
  assert.equal(page.data.biometricSwitchPending, false);
  assert.equal(toastMessages[toastMessages.length - 1].title, "已开启快捷解锁");
});

test("lock screen fingerprint button invokes fingerprint auth instead of passcode modal", async () => {
  const authCalls = [];
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();
  storage.sixu_biometric_enabled = true;
  storage.sixu_locked = true;
  page.setData({ locked: true, modal: { visible: false }, modalAction: "" });

  await page.unlockWithFingerprint();

  assert.equal(authCalls.length, 1);
  assert.match(authCalls[0].challenge, /^sixu-unlock-/);
  assert.equal(authCalls[0].authContent, "验证后打开私叙心情本");
  assert.equal(page.data.modal.visible, false);
  assert.equal(page.data.modalAction, "");
  assert.equal(page.data.locked, false);
  assert.equal(toastMessages[toastMessages.length - 1].title, "已解锁");
});

test("lock screen fingerprint button reports when quick unlock is not enabled", async () => {
  const authCalls = [];
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  storage.sixu_lock_enabled = true;
  storage.sixu_locked = true;
  page.setData({ locked: true });

  await page.unlockWithFingerprint();

  assert.equal(authCalls.length, 0);
  assert.equal(page.data.locked, true);
  assert.equal(toastMessages[toastMessages.length - 1].title, "还没有开启指纹快捷解锁");
});

test("fingerprint unlock still prompts fingerprint when the session secret is unavailable", async () => {
  const authCalls = [];
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  storage.sixu_wrapped_secret = "v1:wrapped-secret";
  storage.sixu_biometric_enabled = true;
  storage.sixu_lock_enabled = true;
  storage.sixu_locked = true;
  page.setData({ locked: true });

  await page.unlockWithFingerprint();

  assert.equal(authCalls.length, 1);
  assert.equal(page.data.modal.visible, false);
  assert.equal(page.data.locked, true);
  assert.equal(toastMessages[toastMessages.length - 1].title, "指纹不可用，请用口令解锁");
});

test("forgotten passcode flow prompts fingerprint auth before reporting unavailable", async () => {
  const authCalls = [];
  const { page, storage } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  page.refresh();
  storage.sixu_biometric_enabled = true;
  page.forgotPasscode();
  await page.onModalConfirm();

  assert.equal(authCalls.length, 1);
  assert.equal(authCalls[0].authContent, "验证后重设隐私锁口令");
  assert.equal(page.data.modalAction, "passcodeRecoveryUnavailable");
  assert.match(page.data.modal.copy, /当前会话没有可用密钥/);
});

test("forgotten passcode flow reports when quick unlock is not enabled", async () => {
  const authCalls = [];
  const { page } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  page.refresh();
  page.forgotPasscode();
  await page.onModalConfirm();

  assert.equal(authCalls.length, 0);
  assert.equal(page.data.modalAction, "passcodeRecoveryUnavailable");
  assert.match(page.data.modal.copy, /还没有开启指纹快捷解锁/);
});

test("privacy page resets a forgotten passcode after fingerprint verification", async () => {
  const authCalls = [];
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js", {
    checkIsSupportSoterAuthentication({ success }) {
      success({ supportMode: ["fingerPrint"] });
    },
    checkIsSoterEnrolledInDevice({ success }) {
      success({ isEnrolled: true });
    },
    startSoterAuthentication(options) {
      authCalls.push(options);
      options.success({ authMode: "fingerPrint", errCode: 0, errMsg: "ok" });
    },
  });

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();
  const previousWrappedSecret = storage.sixu_wrapped_secret;
  storage.sixu_biometric_enabled = true;
  storage.sixu_locked = true;
  page.setData({ locked: true });

  page.forgotPasscode();
  assert.equal(page.data.modalAction, "forgotPasscode");
  await page.onModalConfirm();

  assert.equal(page.data.modalAction, "resetForgottenPasscode");
  assert.equal(authCalls[0].authContent, "验证后重设隐私锁口令");

  page.setData({ modalInput: "654321" });
  await page.onModalConfirm();

  assert.notEqual(storage.sixu_wrapped_secret, previousWrappedSecret);
  assert.equal(storage.sixu_locked, false);
  assert.equal(page.data.locked, false);
  assert.equal(toastMessages[toastMessages.length - 1].title, "口令已重设");

  storage.sixu_locked = true;
  page.setData({ locked: true, modalAction: "unlock", modalInput: "123456" });
  await page.onModalConfirm();
  assert.equal(page.data.modalAction, "unlock");
  assert.equal(page.data.modal.title, "口令不正确");

  page.setData({ modalAction: "unlock", modalInput: "654321" });
  await page.onModalConfirm();
  assert.equal(page.data.locked, false);
});

test("privacy page clears local data when a forgotten passcode cannot be recovered", async () => {
  const { page, storage, toastMessages } = loadMiniProgramPage("pages/privacy/index.js");

  page.refresh();
  page.setPasscode();
  page.setData({ modalInput: "123456" });
  await page.onModalConfirm();
  storage.sixu_entries = { version: 2, ids: ["entry_a"] };
  storage.sixu_entry_entry_a = { _id: "entry_a", encryptedPayload: "v2:payload" };
  storage.sixu_custom_moods = [{ key: "custom_mood_a", label: "安稳" }];
  storage.sixu_locked = true;
  page.setData({ locked: true });

  page.forgotPasscode();
  await page.onModalConfirm();
  assert.equal(page.data.modalAction, "passcodeRecoveryUnavailable");

  await page.onModalConfirm();
  assert.equal(page.data.modalAction, "forgotPasscodeDestroyConfirm");

  page.setData({ modalInput: "确认清空" });
  await page.onModalConfirm();

  assert.equal(storage.sixu_entries, undefined);
  assert.equal(storage.sixu_entry_entry_a, undefined);
  assert.equal(storage.sixu_wrapped_secret, undefined);
  assert.equal(storage.sixu_custom_moods, undefined);
  assert.equal(page.data.locked, false);
  assert.equal(toastMessages[toastMessages.length - 1].title, "已清空本机数据");
});

test("record page stores an entry without forcing passcode setup", async () => {
  const { page, storage } = loadMiniProgramPage("pages/record/index.js");

  page.setData({
    text: "页面级验证记录",
    textLength: 7,
  });
  await page.saveEntry();
  await waitForCondition(() => storage.sixu_entries && Array.isArray(storage.sixu_entries.ids) && storage.sixu_entries.ids.length === 1);
  const storedEntry = storage[`sixu_entry_${storage.sixu_entries.ids[0]}`];

  assert.equal(storage.sixu_privacy_accepted.version, "2026-06-27");
  assert.equal(typeof storage.sixu_local_secret, "string");
  assert.equal(storage.sixu_wrapped_secret, undefined);
  assert.equal(storage.sixu_lock_enabled, undefined);
  assert.equal(storage.sixu_entries.ids.length, 1);
  assert.match(storedEntry.encryptedPayload, /^v2:/);
  assert.equal(page.data.modal.visible, false);
  assert.equal(page.data.toastMessage, "保存好了");
});

test("record page accepts local privacy storage by default without showing confirmation", () => {
  const { page, storage } = loadMiniProgramPage("pages/record/index.js");

  page.onLoad();

  assert.equal(page.data.privacyAccepted, true);
  assert.equal(storage.sixu_privacy_accepted.version, "2026-06-27");
  assert.equal(page.data.modal.visible, false);
  assert.equal(page.data.modalAction, "");
});

function loadMiniProgramPage(pageRelativePath, wxOverrides) {
  const storage = {};
  const toastMessages = [];
  const moduleCache = {};
  let capturedPage = null;
  const root = path.join(__dirname, "../miniprogram");
  const sandbox = {
    console,
    ArrayBuffer,
    Uint8Array,
    Promise,
    setTimeout,
    clearTimeout,
    getApp() {
      return { globalData: { privacyVersion: "2026-06-27" } };
    },
    Page(definition) {
      capturedPage = createPageInstance(definition);
    },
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
          success({ randomValues: makeCrossRealmArrayBuffer(length) });
        }, 0);
      },
      showToast(options) {
        toastMessages.push(options);
      },
      ...(wxOverrides || {}),
    },
  };

  const loadModule = (absolutePath) => {
    if (moduleCache[absolutePath]) return moduleCache[absolutePath].exports;
    if (absolutePath.endsWith(path.join("miniprogram", "vendor", "crypto-js.js"))) return CryptoJS;
    const code = fs.readFileSync(absolutePath, "utf8");
    const module = { exports: {} };
    moduleCache[absolutePath] = module;
    const dirname = path.dirname(absolutePath);
    const localRequire = (request) => {
      if (request === "node:crypto") throw new Error("node crypto is unavailable in mini program runtime");
      if (!request.startsWith(".")) throw new Error(`Unexpected require: ${request}`);
      return loadModule(resolveModulePath(dirname, request));
    };
    const wrapper = vm.runInNewContext(
      `(function(require, module, exports, __dirname, __filename) {\n${code}\n})`,
      sandbox,
      { filename: absolutePath }
    );
    wrapper(localRequire, module, module.exports, dirname, absolutePath);
    return module.exports;
  };

  loadModule(path.join(root, pageRelativePath));
  if (!capturedPage) throw new Error(`Page was not registered for ${pageRelativePath}`);
  return { page: capturedPage, storage, toastMessages };
}

function resolveModulePath(dirname, request) {
  const base = path.resolve(dirname, request);
  if (fs.existsSync(`${base}.js`)) return `${base}.js`;
  if (fs.existsSync(base)) return base;
  throw new Error(`Cannot resolve ${request} from ${dirname}`);
}

function createPageInstance(definition) {
  const page = {
    ...definition,
    data: JSON.parse(JSON.stringify(definition.data || {})),
    setData(patch, callback) {
      Object.keys(patch || {}).forEach((key) => {
        setDataValue(this.data, key, patch[key]);
      });
      if (typeof callback === "function") callback();
    },
  };
  return page;
}

function setDataValue(target, key, value) {
  const parts = String(key).split(".");
  let current = target;
  for (let index = 0; index < parts.length - 1; index += 1) {
    const part = parts[index];
    if (!current[part] || typeof current[part] !== "object") current[part] = {};
    current = current[part];
  }
  current[parts[parts.length - 1]] = value;
}

function makeCrossRealmArrayBuffer(length) {
  return vm.runInNewContext(`
    const bytes = new Uint8Array(${length});
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = (index * 37 + 19) % 256;
    }
    bytes.buffer;
  `);
}

async function waitForCondition(predicate) {
  for (let index = 0; index < 60; index += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw new Error("Timed out waiting for condition");
}
