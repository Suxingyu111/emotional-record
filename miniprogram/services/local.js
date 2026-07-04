const {
  createLocalSecret,
  createLocalSecretAsync,
  decryptText,
  encryptTextAsync,
  verifyPasscode,
  wrapSecretWithPasscode,
  wrapSecretWithPasscodeAsync,
  unwrapSecretWithPasscode,
  getDefaultPasscodeIterations,
} = require("../utils/privacyCrypto");
const {
  validateCustomMoodLabel,
  validateCustomSceneLabel,
} = require("../utils/inputPolicy");

const PRIVACY_ACCEPTED_KEY = "sixu_privacy_accepted";
const SECRET_KEY = "sixu_local_secret";
const WRAPPED_SECRET_KEY = "sixu_wrapped_secret";
const LOCK_ENABLED_KEY = "sixu_lock_enabled";
const LOCKED_KEY = "sixu_locked";
const LOCK_HASH_KEY = "sixu_lock_hash";
const BIOMETRIC_ENABLED_KEY = "sixu_biometric_enabled";
const BIOMETRIC_SECRET_KEY = "sixu_biometric_secret";
const BIOMETRIC_SECRET_TOKEN_KEY = "sixu_biometric_secret_token";
const CUSTOM_MOODS_KEY = "sixu_custom_moods";
const CUSTOM_SCENES_KEY = "sixu_custom_scenes";
const AUTO_LOCK_RESUME_GRACE_MS = 2000;
let sessionSecret = "";
let pendingPasscodeMigrationSource = "";
let biometricSetupInProgress = false;
let autoLockPauseCount = 0;
let autoLockPausedUntil = 0;

function getPrivacyAccepted() {
  return wx.getStorageSync(PRIVACY_ACCEPTED_KEY) || null;
}

function acceptPrivacy(version) {
  const payload = {
    version,
    acceptedAt: Date.now(),
  };
  wx.setStorageSync(PRIVACY_ACCEPTED_KEY, payload);
  return payload;
}

function getOrCreateSecret() {
  if (sessionSecret) return sessionSecret;
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (wrappedSecret) {
    throw new Error("请先使用隐私锁口令解锁。");
  }
  const secret = wx.getStorageSync(SECRET_KEY);
  if (secret) {
    sessionSecret = secret;
    return secret;
  }
  return savePlainSecret(createLocalSecret());
}

async function getOrCreateSecretAsync() {
  if (sessionSecret) return sessionSecret;
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (wrappedSecret) {
    throw new Error("请先使用隐私锁口令解锁。");
  }
  const secret = wx.getStorageSync(SECRET_KEY);
  if (secret) {
    sessionSecret = secret;
    return secret;
  }
  return savePlainSecret(await createLocalSecretAsync());
}

function getSettings() {
  const hasWrappedSecret = Boolean(wx.getStorageSync(WRAPPED_SECRET_KEY));
  const hasLegacyHash = Boolean(wx.getStorageSync(LOCK_HASH_KEY));
  return {
    lockEnabled: Boolean(wx.getStorageSync(LOCK_ENABLED_KEY)) || hasWrappedSecret,
    locked: Boolean(wx.getStorageSync(LOCKED_KEY)),
    hasPasscode: hasWrappedSecret || hasLegacyHash,
    biometricEnabled: Boolean(wx.getStorageSync(BIOMETRIC_ENABLED_KEY)),
  };
}

function updateSetting(key, value) {
  const map = {
    lockEnabled: LOCK_ENABLED_KEY,
    locked: LOCKED_KEY,
    biometricEnabled: BIOMETRIC_ENABLED_KEY,
  };
  if (map[key]) {
    if (key === "lockEnabled" && value === false && wx.getStorageSync(WRAPPED_SECRET_KEY)) return;
    if (key === "biometricEnabled" && value === false) {
      clearBiometricUnlockMaterial();
    }
    wx.setStorageSync(map[key], value);
  }
}

async function setLockPasscode(passcode) {
  validateStrongPasscode(passcode);
  const secret = await getPlainSecretForWrappingAsync();
  wx.setStorageSync(WRAPPED_SECRET_KEY, await wrapSecretWithPasscodeAsync(secret, passcode));
  wx.removeStorageSync(LOCK_HASH_KEY);
  wx.removeStorageSync(SECRET_KEY);
  sessionSecret = secret;
  if (wx.getStorageSync(BIOMETRIC_ENABLED_KEY)) {
    await persistBiometricUnlockMaterial(secret);
  }
  wx.setStorageSync(LOCK_ENABLED_KEY, true);
  wx.setStorageSync(LOCKED_KEY, false);
}

function verifyLockPasscode(passcode) {
  return verifyPasscode(passcode, wx.getStorageSync(LOCK_HASH_KEY));
}

function lockIfEnabled() {
  if (autoLockPauseCount > 0 || Date.now() < autoLockPausedUntil) return;
  if (biometricSetupInProgress) return;
  if ((wx.getStorageSync(LOCK_ENABLED_KEY) || wx.getStorageSync(WRAPPED_SECRET_KEY)) && getSettings().hasPasscode) {
    if (!wx.getStorageSync(BIOMETRIC_ENABLED_KEY)) {
      sessionSecret = "";
    }
    // 指纹快捷解锁会在系统验证通过后恢复会话密钥；关闭时才清空当前进程密钥。
    wx.setStorageSync(LOCKED_KEY, true);
  }
}

function pauseAutoLock() {
  autoLockPauseCount += 1;
}

function resumeAutoLock(graceMs) {
  autoLockPauseCount = Math.max(0, autoLockPauseCount - 1);
  if (autoLockPauseCount === 0) {
    const duration = typeof graceMs === "number" ? graceMs : AUTO_LOCK_RESUME_GRACE_MS;
    autoLockPausedUntil = Date.now() + Math.max(0, duration);
  }
}

function unlockWithPasscode(passcode) {
  if (!unlockSecretWithPasscode(passcode)) return false;
  wx.setStorageSync(LOCKED_KEY, false);
  refreshBiometricUnlockMaterialIfNeeded();
  schedulePasscodeMaterialMigration(passcode);
  return true;
}

function getSupportedBiometricModes() {
  if (!wx.checkIsSupportSoterAuthentication) {
    return Promise.resolve([]);
  }
  return new Promise((resolve) => {
    wx.checkIsSupportSoterAuthentication({
      success: (res) => resolve(res.supportMode || []),
      fail: () => resolve([]),
    });
  });
}

function checkBiometricEnrolled(mode) {
  if (!wx.checkIsSoterEnrolledInDevice) {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    wx.checkIsSoterEnrolledInDevice({
      checkAuthMode: mode,
      success: (res) => resolve(Boolean(res.isEnrolled)),
      fail: () => resolve(false),
    });
  });
}

async function getUsableBiometricModes() {
  const modes = await getSupportedBiometricModes();
  const preferred = ["fingerPrint"].filter((mode) => modes.indexOf(mode) >= 0);
  const checks = await Promise.all(preferred.map((mode) => checkBiometricEnrolled(mode)));
  return preferred.filter((mode, index) => checks[index]);
}

async function authenticateWithBiometric() {
  const modes = await getUsableBiometricModes();
  if (!modes.length || !wx.startSoterAuthentication) return false;
  return new Promise((resolve) => {
    wx.startSoterAuthentication({
      requestAuthModes: modes,
      challenge: `sixu-unlock-${Date.now()}`,
      authContent: "验证后打开私叙心情本",
      success: (res) => {
        if (!isSuccessfulSoterResult(res)) {
          resolve(false);
          return;
        }
        if (!restoreSecretAfterBiometric()) {
          resolve(false);
          return;
        }
        wx.setStorageSync(LOCKED_KEY, false);
        resolve(true);
      },
      fail: () => resolve(false),
    });
  });
}

function canResetPasscodeWithCurrentSecret() {
  return Boolean(sessionSecret);
}

async function verifyBiometricForEnable(usableModes) {
  const modes = Array.isArray(usableModes) ? usableModes : await getUsableBiometricModes();
  if (!modes.length || !wx.startSoterAuthentication || cannotUnlockWithBiometric()) return false;
  biometricSetupInProgress = true;
  return new Promise((resolve) => {
    const finish = (passed) => {
      biometricSetupInProgress = false;
      resolve(Boolean(passed));
    };
    wx.startSoterAuthentication({
      requestAuthModes: modes,
      challenge: `sixu-enable-biometric-${Date.now()}`,
      authContent: "验证后开启指纹快捷解锁",
      success: (res) => {
        if (!isSuccessfulSoterResult(res)) {
          finish(false);
          return;
        }
        if (!sessionSecret && !restoreSecretAfterBiometric()) {
          finish(false);
          return;
        }
        persistBiometricUnlockMaterial(sessionSecret).then(finish).catch(() => finish(false));
      },
      fail: () => finish(false),
    });
  });
}

async function verifyBiometricForPasscodeReset() {
  const modes = await getUsableBiometricModes();
  if (!modes.length || !wx.startSoterAuthentication) return false;
  return new Promise((resolve) => {
    wx.startSoterAuthentication({
      requestAuthModes: modes,
      challenge: `sixu-reset-passcode-${Date.now()}`,
      authContent: "验证后重设隐私锁口令",
      success: (res) => resolve(isSuccessfulSoterResult(res) && restoreSecretAfterBiometric()),
      fail: () => resolve(false),
    });
  });
}

async function resetLockPasscodeWithCurrentSecret(passcode) {
  validateStrongPasscode(passcode);
  if (!sessionSecret) {
    throw new Error("当前会话无法恢复正文密钥。");
  }
  wx.setStorageSync(WRAPPED_SECRET_KEY, await wrapSecretWithPasscodeAsync(sessionSecret, passcode));
  wx.removeStorageSync(LOCK_HASH_KEY);
  wx.removeStorageSync(SECRET_KEY);
  if (wx.getStorageSync(BIOMETRIC_ENABLED_KEY)) {
    await persistBiometricUnlockMaterial(sessionSecret);
  }
  wx.setStorageSync(LOCK_ENABLED_KEY, true);
  wx.setStorageSync(LOCKED_KEY, false);
}

function promptPasscodeUnlock(page, resolve) {
  wx.showModal({
    title: "私叙已锁定",
    editable: true,
    placeholderText: "输入隐私锁口令",
    confirmText: "解锁",
    success: (res) => {
      if (res.confirm && unlockWithPasscode(res.content)) {
        if (page && page.setData) page.setData({ locked: false });
        wx.showToast({ title: "已解锁", icon: "success" });
        resolve(true);
      } else {
        wx.showToast({ title: "口令不正确", icon: "none" });
        resolve(false);
      }
    },
    fail: () => resolve(false),
  });
}

function promptUnlock(page) {
  const settings = getSettings();
  const needsSecret = Boolean(wx.getStorageSync(WRAPPED_SECRET_KEY) && !sessionSecret);
  if (!settings.lockEnabled || !settings.locked) {
    if (needsSecret) {
      if (page && page.setData) page.setData({ locked: true });
      return Promise.resolve(false);
    }
    if (page && page.setData) page.setData({ locked: false });
    return Promise.resolve(true);
  }
  if (page && page.setData) page.setData({ locked: true });
  return Promise.resolve(false);
}

function requestUnlock(page) {
  const settings = getSettings();
  const needsSecret = Boolean(wx.getStorageSync(WRAPPED_SECRET_KEY) && !sessionSecret);
  if (!settings.lockEnabled || !settings.locked) {
    if (needsSecret) {
      if (page && page.setData) page.setData({ locked: true });
    } else {
      if (page && page.setData) page.setData({ locked: false });
      return Promise.resolve(true);
    }
  }
  if (page && page.setData) page.setData({ locked: true });
  return new Promise((resolve) => {
    if (!settings.biometricEnabled) {
      if (page && typeof page.openUnlockModal === "function") {
        page.openUnlockModal().then(resolve);
        return;
      }
      promptPasscodeUnlock(page, resolve);
      return;
    }
    authenticateWithBiometric().then((passed) => {
      if (passed) {
        if (page && page.setData) page.setData({ locked: false });
        wx.showToast({ title: "已解锁", icon: "success" });
        resolve(true);
        return;
      }
      if (page && typeof page.openUnlockModal === "function") {
        page.openUnlockModal().then(resolve);
        return;
      }
      promptPasscodeUnlock(page, resolve);
    });
  });
}

function requestBiometricUnlock(page) {
  if (page && page.setData) page.setData({ locked: true });
  if (!getSettings().biometricEnabled) {
    wx.showToast({ title: "还没有开启指纹快捷解锁", icon: "none" });
    return Promise.resolve(false);
  }
  return authenticateWithBiometric().then((passed) => {
    if (passed) {
      if (page && page.setData) page.setData({ locked: false });
      wx.showToast({ title: "已解锁", icon: "success" });
      return true;
    }
    wx.showToast({ title: "指纹不可用，请用口令解锁", icon: "none" });
    return false;
  });
}

function getCustomMoods() {
  return wx.getStorageSync(CUSTOM_MOODS_KEY) || [];
}

function getCustomScenes() {
  return wx.getStorageSync(CUSTOM_SCENES_KEY) || [];
}

function addCustomMood(label) {
  const moods = getCustomMoods();
  const result = validateCustomMoodLabel(label);
  if (!result.valid) throw new Error(result.message);
  if (moods.some((item) => item && item.label === result.value)) return moods;
  const key = `custom_mood_${Date.now()}`;
  moods.push({ key, label: result.value, score: 0, color: "#B8AEA3" });
  wx.setStorageSync(CUSTOM_MOODS_KEY, moods);
  return moods;
}

function removeCustomMood(key) {
  const targetKey = String(key || "");
  const moods = getCustomMoods();
  const nextMoods = moods.filter((item) => item && item.key !== targetKey);
  if (nextMoods.length !== moods.length) {
    wx.setStorageSync(CUSTOM_MOODS_KEY, nextMoods);
  }
  return nextMoods;
}

function addCustomScene(label) {
  const scenes = getCustomScenes();
  const result = validateCustomSceneLabel(label);
  if (!result.valid) throw new Error(result.message);
  if (scenes.some((item) => item && item.label === result.value)) return scenes;
  const key = `custom_scene_${Date.now()}`;
  scenes.push({ key, label: result.value });
  wx.setStorageSync(CUSTOM_SCENES_KEY, scenes);
  return scenes;
}

function removeCustomScene(key) {
  const targetKey = String(key || "");
  const scenes = getCustomScenes();
  const nextScenes = scenes.filter((item) => item && item.key !== targetKey);
  if (nextScenes.length !== scenes.length) {
    wx.setStorageSync(CUSTOM_SCENES_KEY, nextScenes);
  }
  return nextScenes;
}

function clearLocalPrivateData() {
  [
    PRIVACY_ACCEPTED_KEY,
    SECRET_KEY,
    WRAPPED_SECRET_KEY,
    "sixu_hide_ads",
    LOCK_ENABLED_KEY,
    LOCKED_KEY,
    LOCK_HASH_KEY,
    BIOMETRIC_ENABLED_KEY,
    BIOMETRIC_SECRET_KEY,
    BIOMETRIC_SECRET_TOKEN_KEY,
    CUSTOM_MOODS_KEY,
    CUSTOM_SCENES_KEY,
  ].forEach((key) => wx.removeStorageSync(key));
  sessionSecret = "";
}

function getLocalExportState() {
  return {
    privacyAccepted: getPrivacyAccepted(),
    settings: getSettings(),
    customMoods: getCustomMoods(),
    customScenes: getCustomScenes(),
    wrappedSecret: wx.getStorageSync(WRAPPED_SECRET_KEY) || "",
    hasLegacyPlainSecret: Boolean(wx.getStorageSync(SECRET_KEY)),
  };
}

function restoreLocalExportState(localState) {
  const source = localState || {};
  const settings = source.settings || {};

  clearLocalPrivateData();
  if (source.privacyAccepted && typeof source.privacyAccepted === "object") {
    wx.setStorageSync(PRIVACY_ACCEPTED_KEY, {
      version: String(source.privacyAccepted.version || ""),
      acceptedAt: Number(source.privacyAccepted.acceptedAt) || Date.now(),
    });
  }
  if (source.wrappedSecret) {
    wx.setStorageSync(WRAPPED_SECRET_KEY, String(source.wrappedSecret));
    wx.setStorageSync(LOCK_ENABLED_KEY, true);
    wx.setStorageSync(LOCKED_KEY, true);
  } else {
    wx.setStorageSync(LOCK_ENABLED_KEY, false);
    wx.setStorageSync(LOCKED_KEY, false);
  }
  wx.setStorageSync(BIOMETRIC_ENABLED_KEY, false);
  clearBiometricUnlockMaterial();
  wx.setStorageSync(CUSTOM_MOODS_KEY, sanitizeRestoredList(source.customMoods));
  wx.setStorageSync(CUSTOM_SCENES_KEY, sanitizeRestoredList(source.customScenes));
  sessionSecret = "";
}

function getPlainSecretForWrapping() {
  if (sessionSecret) return sessionSecret;
  const secret = wx.getStorageSync(SECRET_KEY);
  if (secret) {
    sessionSecret = secret;
    return secret;
  }
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (wrappedSecret) {
    throw new Error("请先使用隐私锁口令解锁。");
  }
  sessionSecret = createLocalSecret();
  return sessionSecret;
}

async function getPlainSecretForWrappingAsync() {
  if (sessionSecret) return sessionSecret;
  const secret = wx.getStorageSync(SECRET_KEY);
  if (secret) {
    sessionSecret = secret;
    return secret;
  }
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (wrappedSecret) {
    throw new Error("请先使用隐私锁口令解锁。");
  }
  sessionSecret = await createLocalSecretAsync();
  return sessionSecret;
}

function hydrateSecretWithPasscode(passcode) {
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (!wrappedSecret) {
    const plainSecret = wx.getStorageSync(SECRET_KEY);
    if (plainSecret) sessionSecret = plainSecret;
    return true;
  }
  const secret = unwrapSecretWithPasscode(wrappedSecret, passcode);
  if (!isValidLocalSecret(secret)) return false;
  sessionSecret = secret;
  return true;
}

function unlockSecretWithPasscode(passcode) {
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (wrappedSecret) {
    return hydrateSecretWithPasscode(passcode);
  }
  if (!verifyLockPasscode(passcode)) return false;
  return hydrateSecretWithPasscode(passcode);
}

function schedulePasscodeMaterialMigration(passcode) {
  const wrappedSecret = wx.getStorageSync(WRAPPED_SECRET_KEY);
  if (!wrappedSecret || !sessionSecret) return;

  const defaultIterations = getDefaultPasscodeIterations();
  const currentIterations = getWrappedSecretIterations(wrappedSecret);
  const hasLegacyHash = Boolean(wx.getStorageSync(LOCK_HASH_KEY));
  if (currentIterations === defaultIterations && !hasLegacyHash) return;
  if (pendingPasscodeMigrationSource === wrappedSecret) return;

  pendingPasscodeMigrationSource = wrappedSecret;
  const secret = sessionSecret;
  const passcodeValue = String(passcode || "");

  runDeferred(async () => {
    try {
      if (wx.getStorageSync(WRAPPED_SECRET_KEY) !== wrappedSecret) return;
      const nextWrappedSecret = await wrapSecretWithPasscodeAsync(secret, passcodeValue, {
        iterations: defaultIterations,
      });
      if (wx.getStorageSync(WRAPPED_SECRET_KEY) !== wrappedSecret) return;
      wx.setStorageSync(WRAPPED_SECRET_KEY, nextWrappedSecret);
      wx.removeStorageSync(LOCK_HASH_KEY);
    } catch (error) {
      // 解锁结果已经生效，迁移失败时保留旧材料，下次成功解锁再尝试。
    } finally {
      if (pendingPasscodeMigrationSource === wrappedSecret) {
        pendingPasscodeMigrationSource = "";
      }
    }
  });
}

function getWrappedSecretIterations(wrappedSecret) {
  const parts = String(wrappedSecret || "").split(":");
  if (parts[0] !== "v1" || parts.length < 5) return 0;
  const iterations = Number(parts[2]);
  return Number.isFinite(iterations) ? iterations : 0;
}

function runDeferred(task) {
  if (typeof setTimeout === "function") {
    setTimeout(task, 0);
    return;
  }
  Promise.resolve().then(task);
}

function isValidLocalSecret(secret) {
  return /^[a-f0-9]{64}$/i.test(String(secret || ""));
}

function savePlainSecret(secret) {
  sessionSecret = secret;
  wx.setStorageSync(SECRET_KEY, secret);
  return secret;
}

function cannotUnlockWithBiometric() {
  return Boolean(wx.getStorageSync(WRAPPED_SECRET_KEY) && !sessionSecret && !hasBiometricUnlockMaterial());
}

function refreshBiometricUnlockMaterialIfNeeded() {
  if (!wx.getStorageSync(BIOMETRIC_ENABLED_KEY) || !sessionSecret) return;
  runDeferred(() => persistBiometricUnlockMaterial(sessionSecret));
}

async function persistBiometricUnlockMaterial(secret) {
  if (!isValidLocalSecret(secret)) return false;
  try {
    const token = await createLocalSecretAsync();
    const encryptedSecret = await encryptTextAsync(secret, token);
    wx.setStorageSync(BIOMETRIC_SECRET_TOKEN_KEY, token);
    wx.setStorageSync(BIOMETRIC_SECRET_KEY, encryptedSecret);
    return true;
  } catch (error) {
    clearBiometricUnlockMaterial();
    return false;
  }
}

function hasBiometricUnlockMaterial() {
  return Boolean(wx.getStorageSync(BIOMETRIC_SECRET_KEY) && wx.getStorageSync(BIOMETRIC_SECRET_TOKEN_KEY));
}

function restoreSecretAfterBiometric() {
  if (sessionSecret) return true;
  const encryptedSecret = wx.getStorageSync(BIOMETRIC_SECRET_KEY);
  const token = wx.getStorageSync(BIOMETRIC_SECRET_TOKEN_KEY);
  if (!encryptedSecret || !token) return false;
  try {
    const secret = decryptText(encryptedSecret, token);
    if (!isValidLocalSecret(secret)) return false;
    sessionSecret = secret;
    return true;
  } catch (error) {
    return false;
  }
}

function clearBiometricUnlockMaterial() {
  wx.removeStorageSync(BIOMETRIC_SECRET_KEY);
  wx.removeStorageSync(BIOMETRIC_SECRET_TOKEN_KEY);
}

function isSuccessfulSoterResult(res) {
  if (!res || typeof res.errCode === "undefined") return true;
  return Number(res.errCode) === 0;
}

function validateStrongPasscode(passcode) {
  const value = String(passcode || "");
  if (value.length < 6) {
    throw new Error("隐私锁口令至少 6 位。");
  }
  if (value.length > 32) {
    throw new Error("隐私锁口令最多 32 位。");
  }
}

function sanitizeRestoredList(items) {
  return Array.isArray(items) ? items.filter(Boolean).map((item) => ({ ...item })) : [];
}

module.exports = {
  getPrivacyAccepted,
  acceptPrivacy,
  getOrCreateSecret,
  getOrCreateSecretAsync,
  getSettings,
  updateSetting,
  setLockPasscode,
  verifyLockPasscode,
  lockIfEnabled,
  pauseAutoLock,
  resumeAutoLock,
  unlockWithPasscode,
  getSupportedBiometricModes,
  getUsableBiometricModes,
  authenticateWithBiometric,
  verifyBiometricForEnable,
  verifyBiometricForPasscodeReset,
  canResetPasscodeWithCurrentSecret,
  resetLockPasscodeWithCurrentSecret,
  promptUnlock,
  requestUnlock,
  requestBiometricUnlock,
  getCustomMoods,
  getCustomScenes,
  addCustomMood,
  addCustomScene,
  removeCustomMood,
  removeCustomScene,
  clearLocalPrivateData,
  getLocalExportState,
  restoreLocalExportState,
};
