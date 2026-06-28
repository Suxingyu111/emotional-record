const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const {
  encryptText,
  decryptText,
  createLocalSecret,
  hashPasscode,
  verifyPasscode,
  wrapSecretWithPasscode,
  unwrapSecretWithPasscode,
  getDefaultPasscodeIterations,
} = require("../miniprogram/utils/privacyCrypto");
const CryptoJS = require("../miniprogram/vendor/crypto-js");

test("encrypts and decrypts diary text with a local secret", () => {
  const secret = createLocalSecret("fixed-seed-for-test");
  const plainText = "今天很疲惫，但晚风让人安静了一点。";
  const encrypted = encryptText(plainText, secret);

  assert.notEqual(encrypted, plainText);
  assert.match(encrypted, /^v2:/);
  assert.equal(decryptText(encrypted, secret), plainText);
});

test("rejects tampered authenticated ciphertext", () => {
  const secret = createLocalSecret("fixed-seed-for-test");
  const plainText = "捡到钱了";
  const encrypted = encryptText(plainText, secret);
  const tampered = encrypted.replace(/.$/, (char) => char === "A" ? "B" : "A");

  assert.throws(() => decryptText(tampered, secret), /完整性校验失败/);
});

test("does not use Math.random for production crypto material", () => {
  const source = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../miniprogram/utils/privacyCrypto.js"),
    "utf8"
  );

  assert.doesNotMatch(source, /Math\.random/);
});

test("uses wx.getRandomValues when user crypto manager is unavailable", () => {
  const source = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../miniprogram/utils/privacyCrypto.js"),
    "utf8"
  );

  assert.match(source, /wx\.getRandomValues/);
  assert.match(source, /randomValues/);
});

test("creates crypto material from asynchronous wx.getRandomValues in mini program runtimes", async () => {
  const cryptoModule = loadPrivacyCryptoInMiniProgramContext();

  const secret = await cryptoModule.createLocalSecretAsync();
  const encrypted = await cryptoModule.encryptTextAsync("异步随机数也能保存", secret);
  const wrapped = await cryptoModule.wrapSecretWithPasscodeAsync(secret, "123456", {
    salt: "fixed-wrap-salt",
    iterations: 10,
  });

  assert.match(secret, /^[a-f0-9]{64}$/);
  assert.match(encrypted, /^v2:/);
  assert.equal(cryptoModule.decryptText(encrypted, secret), "异步随机数也能保存");
  assert.equal(cryptoModule.unwrapSecretWithPasscode(wrapped, "123456"), secret);
});

test("accepts ArrayBuffer values returned from a different runtime realm", async () => {
  const cryptoModule = loadPrivacyCryptoInMiniProgramContext({ crossRealmRandomValues: true });

  const secret = await cryptoModule.createLocalSecretAsync();

  assert.match(secret, /^[a-f0-9]{64}$/);
});

test("decrypts legacy passphrase ciphertext", () => {
  const secret = createLocalSecret("fixed-seed-for-test");
  const plainText = "旧记录也要能打开";
  const legacyEncrypted = CryptoJS.AES.encrypt(plainText, secret).toString();

  assert.equal(decryptText(legacyEncrypted, secret), plainText);
});

test("returns empty text for empty encrypted payloads", () => {
  const secret = createLocalSecret("fixed-seed-for-test");

  assert.equal(encryptText("", secret), "");
  assert.equal(decryptText("", secret), "");
});

test("hashes and verifies privacy lock passcodes", () => {
  const hash = hashPasscode("stable-passphrase-2026", "fixed-salt");

  assert.equal(hash.includes("stable-passphrase-2026"), false);
  assert.equal(verifyPasscode("stable-passphrase-2026", hash), true);
  assert.equal(verifyPasscode("wrong-passphrase-2026", hash), false);
});

test("uses versioned passcode hashing for new privacy locks", () => {
  const hash = hashPasscode("stable-passphrase-2026", "fixed-salt", { iterations: 10 });

  assert.match(hash, /^v2:fixed-salt:10:/);
  assert.equal(hash.includes("stable-passphrase-2026"), false);
  assert.equal(verifyPasscode("stable-passphrase-2026", hash), true);
  assert.equal(verifyPasscode("wrong-passphrase-2026", hash), false);
});

test("keeps default passcode derivation responsive for mini program unlock", () => {
  assert.equal(getDefaultPasscodeIterations(), 10000);
  assert.match(hashPasscode("stable-passphrase-2026", "fixed-salt"), /^v2:fixed-salt:10000:/);
});

test("wraps and unwraps the local diary secret with the privacy passcode", () => {
  const secret = createLocalSecret("fixed-diary-secret");
  const wrapped = wrapSecretWithPasscode(secret, "stable-passphrase-2026", { salt: "fixed-wrap-salt", iterations: 10 });

  assert.notEqual(wrapped.includes(secret), true);
  assert.equal(unwrapSecretWithPasscode(wrapped, "stable-passphrase-2026"), secret);
  assert.equal(unwrapSecretWithPasscode(wrapped, "wrong-passphrase-2026"), "");
});

function loadPrivacyCryptoInMiniProgramContext(options = {}) {
  const source = fs.readFileSync(path.join(__dirname, "../miniprogram/utils/privacyCrypto.js"), "utf8");
  const sandbox = {
    module: { exports: {} },
    exports: {},
    require(request) {
      if (request === "../vendor/crypto-js") return CryptoJS;
      if (request === "node:crypto") throw new Error("node crypto is unavailable in mini program runtime");
      throw new Error(`Unexpected require: ${request}`);
    },
    wx: {
      getRandomValues({ length, success }) {
        setTimeout(() => {
          success({
            randomValues: options.crossRealmRandomValues
              ? makeCrossRealmArrayBuffer(length)
              : makeArrayBuffer(length),
          });
        }, 0);
      },
    },
    ArrayBuffer,
    Uint8Array,
    Promise,
    setTimeout,
  };
  vm.runInNewContext(source, sandbox, { filename: "privacyCrypto.js" });
  return sandbox.module.exports;
}

function makeArrayBuffer(length) {
  const bytes = new Uint8Array(length);
  for (let index = 0; index < length; index += 1) {
    bytes[index] = (index * 17 + 23) % 256;
  }
  return bytes.buffer;
}

function makeCrossRealmArrayBuffer(length) {
  return vm.runInNewContext(`
    const bytes = new Uint8Array(${length});
    for (let index = 0; index < bytes.length; index += 1) {
      bytes[index] = (index * 31 + 7) % 256;
    }
    bytes.buffer;
  `);
}
