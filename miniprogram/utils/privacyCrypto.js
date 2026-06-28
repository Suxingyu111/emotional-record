let CryptoJS = null;
const DEFAULT_PASSCODE_ITERATIONS = 10000;

try {
  CryptoJS = require("../vendor/crypto-js");
} catch (error) {
  CryptoJS = null;
}

function assertCrypto() {
  if (!CryptoJS) {
    throw new Error("加密模块加载失败，请确认 miniprogram/vendor/crypto-js.js 存在。");
  }
}

function createLocalSecret(seed) {
  assertCrypto();
  if (seed) return CryptoJS.SHA256(String(seed)).toString();
  return wordArrayToHex(createRandomWordArray(32));
}

async function createLocalSecretAsync(seed) {
  assertCrypto();
  if (seed) return CryptoJS.SHA256(String(seed)).toString();
  return wordArrayToHex(await createRandomWordArrayAsync(32));
}

function encryptText(plainText, secret) {
  assertCrypto();
  if (!plainText) return "";
  const iv = createRandomWordArray(16);
  const cipherBase64 = encryptWithAesCbc(String(plainText), deriveAesKey(secret), iv);
  const ivBase64 = CryptoJS.enc.Base64.stringify(iv);
  const payload = ["v2", ivBase64, cipherBase64].join(":");
  return `${payload}:${createMac(payload, secret)}`;
}

async function encryptTextAsync(plainText, secret) {
  assertCrypto();
  if (!plainText) return "";
  const iv = await createRandomWordArrayAsync(16);
  const cipherBase64 = encryptWithAesCbc(String(plainText), deriveAesKey(secret), iv);
  const ivBase64 = CryptoJS.enc.Base64.stringify(iv);
  const payload = ["v2", ivBase64, cipherBase64].join(":");
  return `${payload}:${createMac(payload, secret)}`;
}

function decryptText(encryptedText, secret) {
  assertCrypto();
  if (!encryptedText) return "";
  const text = String(encryptedText);
  if (text.startsWith("v2:")) {
    const parts = text.split(":");
    if (parts.length !== 4) throw new Error("密文格式不正确。");
    const [version, ivBase64, cipherBase64, mac] = parts;
    const payload = [version, ivBase64, cipherBase64].join(":");
    if (createMac(payload, secret) !== mac) {
      throw new Error("密文完整性校验失败。");
    }
    return decryptAesCbc(cipherBase64, deriveAesKey(secret), CryptoJS.enc.Base64.parse(ivBase64));
  }
  if (text.startsWith("v1:")) {
    const [, ivBase64, cipherBase64] = text.split(":");
    if (!ivBase64 || !cipherBase64) return "";
    return decryptAesCbc(cipherBase64, deriveAesKey(secret), CryptoJS.enc.Base64.parse(ivBase64));
  }

  const bytes = CryptoJS.AES.decrypt(String(encryptedText), secret);
  return bytes.toString(CryptoJS.enc.Utf8);
}

function hashPasscode(passcode, salt, options) {
  assertCrypto();
  const actualSalt = salt || wordArrayToHex(createRandomWordArray(16));
  const iterations = options && options.iterations ? Number(options.iterations) : DEFAULT_PASSCODE_ITERATIONS;
  const digest = derivePasscodeKey(passcode, actualSalt, iterations);
  return `v2:${actualSalt}:${iterations}:${digest}`;
}

function verifyPasscode(passcode, storedHash) {
  if (!storedHash || !String(storedHash).includes(":")) return false;
  const parts = String(storedHash).split(":");
  if (parts[0] === "v2" && parts.length === 4) {
    const [, salt, iterationsText, digest] = parts;
    return derivePasscodeKey(passcode, salt, Number(iterationsText)) === digest;
  }
  const [salt] = parts;
  const legacyDigest = CryptoJS.SHA256(`${salt}:${passcode}`).toString();
  return `${salt}:${legacyDigest}` === storedHash;
}

function wrapSecretWithPasscode(secret, passcode, options) {
  assertCrypto();
  const salt = options && options.salt ? String(options.salt) : wordArrayToHex(createRandomWordArray(16));
  const iterations = options && options.iterations ? Number(options.iterations) : DEFAULT_PASSCODE_ITERATIONS;
  const key = derivePasscodeKey(passcode, salt, iterations);
  return [
    "v1",
    salt,
    String(iterations),
    encryptText(secret, key),
  ].join(":");
}

async function wrapSecretWithPasscodeAsync(secret, passcode, options) {
  assertCrypto();
  const salt = options && options.salt ? String(options.salt) : wordArrayToHex(await createRandomWordArrayAsync(16));
  const iterations = options && options.iterations ? Number(options.iterations) : DEFAULT_PASSCODE_ITERATIONS;
  const key = derivePasscodeKey(passcode, salt, iterations);
  return [
    "v1",
    salt,
    String(iterations),
    await encryptTextAsync(secret, key),
  ].join(":");
}

function unwrapSecretWithPasscode(wrappedSecret, passcode) {
  assertCrypto();
  const parts = String(wrappedSecret || "").split(":");
  if (parts.length < 5 || parts[0] !== "v1") return "";
  const [, salt, iterationsText, ...encryptedParts] = parts;
  const encryptedSecret = encryptedParts.join(":");
  const key = derivePasscodeKey(passcode, salt, Number(iterationsText));
  try {
    return decryptText(encryptedSecret, key);
  } catch (error) {
    return "";
  }
}

function getDefaultPasscodeIterations() {
  return DEFAULT_PASSCODE_ITERATIONS;
}

function derivePasscodeKey(passcode, salt, iterations) {
  const rounds = Number.isFinite(iterations) && iterations > 0 ? iterations : DEFAULT_PASSCODE_ITERATIONS;
  return CryptoJS.PBKDF2(String(passcode || ""), String(salt || ""), {
    keySize: 256 / 32,
    iterations: rounds,
    hasher: CryptoJS.algo.SHA256,
  }).toString();
}

function deriveAesKey(secret) {
  return CryptoJS.SHA256(`aes:${String(secret || "")}`);
}

function deriveMacKey(secret) {
  return CryptoJS.SHA256(`mac:${String(secret || "")}`);
}

function encryptWithAesCbc(plainText, key, iv) {
  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plainText), key, {
    iv,
    mode: CryptoJS.mode.CBC,
    padding: CryptoJS.pad.Pkcs7,
  });
  return CryptoJS.enc.Base64.stringify(encrypted.ciphertext);
}

function decryptAesCbc(cipherBase64, key, iv) {
  const bytes = CryptoJS.AES.decrypt(
    CryptoJS.lib.CipherParams.create({
      ciphertext: CryptoJS.enc.Base64.parse(cipherBase64),
    }),
    key,
    {
      iv,
      mode: CryptoJS.mode.CBC,
      padding: CryptoJS.pad.Pkcs7,
    }
  );
  return bytes.toString(CryptoJS.enc.Utf8);
}

function createMac(payload, secret) {
  return CryptoJS.HmacSHA256(payload, deriveMacKey(secret)).toString();
}

function createRandomWordArray(nBytes) {
  const bytes = createRandomBytes(nBytes);
  const words = [];
  for (let index = 0; index < bytes.length; index += 1) {
    words[index >>> 2] = (words[index >>> 2] || 0) | (bytes[index] << (24 - (index % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, nBytes);
}

async function createRandomWordArrayAsync(nBytes) {
  const bytes = await createRandomBytesAsync(nBytes);
  const words = [];
  for (let index = 0; index < bytes.length; index += 1) {
    words[index >>> 2] = (words[index >>> 2] || 0) | (bytes[index] << (24 - (index % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, nBytes);
}

function createRandomBytes(nBytes) {
  const browserCrypto = getBrowserCrypto();
  if (browserCrypto && typeof browserCrypto.getRandomValues === "function" && typeof Uint8Array !== "undefined") {
    const bytes = new Uint8Array(nBytes);
    browserCrypto.getRandomValues(bytes);
    return Array.from(bytes);
  }

  const wxBytes = getWeChatRandomBytes(nBytes);
  if (wxBytes.length) return wxBytes;

  if (typeof process !== "undefined" && process.versions && process.versions.node && typeof require === "function") {
    const nodeCrypto = require("node:crypto");
    return Array.from(nodeCrypto.randomBytes(nBytes));
  }

  throw new Error("当前环境缺少安全随机数能力，无法创建私密记录。");
}

async function createRandomBytesAsync(nBytes) {
  const browserCrypto = getBrowserCrypto();
  if (browserCrypto && typeof browserCrypto.getRandomValues === "function" && typeof Uint8Array !== "undefined") {
    const bytes = new Uint8Array(nBytes);
    browserCrypto.getRandomValues(bytes);
    return Array.from(bytes);
  }

  const wxBytes = await getWeChatRandomBytesAsync(nBytes);
  if (wxBytes.length) return wxBytes;

  if (typeof process !== "undefined" && process.versions && process.versions.node && typeof require === "function") {
    const nodeCrypto = require("node:crypto");
    return Array.from(nodeCrypto.randomBytes(nBytes));
  }

  throw new Error("当前环境缺少安全随机数能力，无法创建私密记录。");
}

function getBrowserCrypto() {
  if (typeof globalThis !== "undefined" && globalThis.crypto) return globalThis.crypto;
  if (typeof crypto !== "undefined") return crypto;
  return null;
}

function getWeChatRandomBytes(nBytes) {
  if (typeof wx === "undefined") return [];
  const directBytes = typeof wx.getRandomValues === "function"
    ? callWeChatRandomProvider(wx, "getRandomValues", nBytes)
    : [];
  if (directBytes.length) return directBytes;
  if (typeof wx.getUserCryptoManager !== "function") return [];
  const manager = wx.getUserCryptoManager();
  if (!manager) return [];
  return callWeChatRandomProvider(manager, "getRandomValues", nBytes);
}

async function getWeChatRandomBytesAsync(nBytes) {
  if (typeof wx === "undefined") return [];
  const directBytes = typeof wx.getRandomValues === "function"
    ? await callWeChatRandomProviderAsync(wx, "getRandomValues", nBytes)
    : [];
  if (directBytes.length) return directBytes;
  if (typeof wx.getUserCryptoManager !== "function") return [];
  const manager = wx.getUserCryptoManager();
  if (!manager) return [];
  return callWeChatRandomProviderAsync(manager, "getRandomValues", nBytes);
}

function callWeChatRandomProvider(target, methodName, nBytes) {
  if (!target || typeof target[methodName] !== "function") return [];
  const callbackBytes = [];
  try {
    const result = target[methodName]({
      length: nBytes,
      success: (res) => {
        callbackBytes.push(...normalizeRandomResult(getRandomPayload(res)));
      },
    });
    const resultBytes = normalizeRandomResult(getRandomPayload(result));
    if (resultBytes.length) return resultBytes;
    if (callbackBytes.length) return callbackBytes;
  } catch (error) {
    // Try the older synchronous signature below.
  }
  try {
    return normalizeRandomResult(getRandomPayload(target[methodName](nBytes)));
  } catch (error) {
    return [];
  }
}

function callWeChatRandomProviderAsync(target, methodName, nBytes) {
  if (!target || typeof target[methodName] !== "function") return Promise.resolve([]);
  return new Promise((resolve) => {
    let settled = false;
    let timer = null;
    const settle = (bytes) => {
      if (settled) return;
      settled = true;
      if (timer && typeof clearTimeout === "function") clearTimeout(timer);
      resolve(bytes);
    };
    const settlePayload = (value) => {
      const bytes = normalizeRandomResult(getRandomPayload(value));
      settle(bytes);
    };
    const options = {
      length: nBytes,
      success: settlePayload,
      fail: () => settle([]),
      complete: (res) => {
        const bytes = normalizeRandomResult(getRandomPayload(res));
        settle(bytes);
      },
    };
    try {
      const result = target[methodName](options);
      const resultBytes = normalizeRandomResult(getRandomPayload(result));
      if (resultBytes.length) {
        settle(resultBytes);
        return;
      }
      if (result && typeof result.then === "function") {
        result.then(settlePayload).catch(() => settle([]));
      }
      if (typeof setTimeout === "function") {
        timer = setTimeout(() => settle([]), 1000);
      }
    } catch (error) {
      settle([]);
    }
  });
}

function getRandomPayload(value) {
  if (value && value.randomValues) return value.randomValues;
  if (value && value.values) return value.values;
  return value;
}

function normalizeRandomResult(value) {
  if (!value) return [];
  if (isArrayBufferLike(value)) return Array.from(new Uint8Array(value));
  if (typeof ArrayBuffer !== "undefined" && typeof ArrayBuffer.isView === "function" && ArrayBuffer.isView(value)) {
    return Array.from(new Uint8Array(value.buffer, value.byteOffset, value.byteLength));
  }
  if (Array.isArray(value)) return value.slice();
  return [];
}

function isArrayBufferLike(value) {
  if (typeof ArrayBuffer !== "undefined" && value instanceof ArrayBuffer) return true;
  if (Object.prototype.toString.call(value) !== "[object ArrayBuffer]") return false;
  try {
    return Number.isFinite(Number(value.byteLength)) && new Uint8Array(value).byteLength === Number(value.byteLength);
  } catch (error) {
    return false;
  }
}

function wordArrayToHex(wordArray) {
  return CryptoJS.enc.Hex.stringify(wordArray);
}

module.exports = {
  createLocalSecret,
  createLocalSecretAsync,
  encryptText,
  encryptTextAsync,
  decryptText,
  hashPasscode,
  verifyPasscode,
  wrapSecretWithPasscode,
  wrapSecretWithPasscodeAsync,
  unwrapSecretWithPasscode,
  getDefaultPasscodeIterations,
};
