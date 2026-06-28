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

test("record page stores an entry without forcing passcode setup", async () => {
  const { page, storage } = loadMiniProgramPage("pages/record/index.js");

  page.setData({
    text: "页面级验证记录",
    textLength: 7,
  });
  await page.saveEntry();
  await waitForCondition(() => Array.isArray(storage.sixu_entries) && storage.sixu_entries.length === 1);

  assert.equal(storage.sixu_privacy_accepted.version, "2026-06-27");
  assert.equal(typeof storage.sixu_local_secret, "string");
  assert.equal(storage.sixu_wrapped_secret, undefined);
  assert.equal(storage.sixu_lock_enabled, undefined);
  assert.equal(storage.sixu_entries.length, 1);
  assert.match(storage.sixu_entries[0].encryptedPayload, /^v2:/);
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

function loadMiniProgramPage(pageRelativePath) {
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
