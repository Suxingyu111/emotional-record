const PACKAGE_SCHEMA_VERSION = 1;

function buildLocalDataPackage(input) {
  const source = input || {};
  const exportedAt = source.exportedAt || new Date().toISOString();
  const entries = Array.isArray(source.entries) ? source.entries : [];
  const localState = source.localState || {};

  const warnings = [
    "数据包包含本机加密记录和口令包裹后的密钥材料，请只保存到自己的设备。",
    "数据包不包含明文正文；导入恢复后需要使用原本地口令解锁。",
  ];
  if (localState.hasLegacyPlainSecret) {
    warnings.push("检测到旧版本地明文密钥，本数据包不会导出该旧密钥。");
  }

  return {
    app: "sixu",
    type: "local-encrypted-backup",
    schemaVersion: PACKAGE_SCHEMA_VERSION,
    exportedAt,
    recordCount: entries.length,
    privacyAccepted: localState.privacyAccepted || null,
    settings: sanitizeSettings(localState.settings),
    customMoods: sanitizeList(localState.customMoods),
    customScenes: sanitizeList(localState.customScenes),
    wrappedSecret: localState.wrappedSecret || "",
    entries: entries.map((entry) => ({
      _id: entry._id,
      encryptedPayload: entry.encryptedPayload,
    })),
    warnings,
  };
}

function serializeLocalDataPackage(dataPackage) {
  return JSON.stringify(dataPackage, null, 2);
}

function parseLocalDataPackage(content) {
  let data;
  try {
    data = JSON.parse(String(content || ""));
  } catch (error) {
    throw new Error("数据包格式不正确。");
  }
  return normalizeLocalDataPackage(data);
}

function normalizeLocalDataPackage(data) {
  if (!data || data.app !== "sixu" || data.type !== "local-encrypted-backup") {
    throw new Error("这不是私叙心情本的本地数据包。");
  }
  if (Number(data.schemaVersion) !== PACKAGE_SCHEMA_VERSION) {
    throw new Error("数据包版本不兼容，请升级私叙心情本后再试。");
  }

  const entries = sanitizePackageEntries(data.entries);
  const wrappedSecret = typeof data.wrappedSecret === "string" ? data.wrappedSecret : "";
  if (entries.length && !wrappedSecret) {
    throw new Error("数据包缺少恢复密钥，无法恢复记录正文。");
  }

  return {
    app: "sixu",
    type: "local-encrypted-backup",
    schemaVersion: PACKAGE_SCHEMA_VERSION,
    exportedAt: typeof data.exportedAt === "string" ? data.exportedAt : "",
    recordCount: entries.length,
    privacyAccepted: sanitizePrivacyAccepted(data.privacyAccepted),
    settings: sanitizeSettings(data.settings),
    customMoods: sanitizeList(data.customMoods),
    customScenes: sanitizeList(data.customScenes),
    wrappedSecret,
    entries,
    warnings: sanitizeWarnings(data.warnings),
  };
}

function createLocalDataPackageFileName(date) {
  const source = date || new Date();
  const value = source instanceof Date ? formatTimestamp(source) : String(source || "").replace(/[^0-9A-Za-z_-]/g, "-");
  return `sixu-local-data-${value}.suxx`;
}

function sanitizeSettings(settings) {
  const source = settings || {};
  return {
    hideAds: Boolean(source.hideAds),
    lockEnabled: Boolean(source.lockEnabled),
    biometricEnabled: Boolean(source.biometricEnabled),
    hasPasscode: Boolean(source.hasPasscode),
  };
}

function sanitizeList(items) {
  return (items || [])
    .filter(Boolean)
    .map((item) => ({ ...item }));
}

function sanitizePackageEntries(entries) {
  if (!Array.isArray(entries)) return [];
  return entries
    .filter((entry) => entry && typeof entry._id === "string" && typeof entry.encryptedPayload === "string")
    .map((entry) => ({
      _id: entry._id,
      encryptedPayload: entry.encryptedPayload,
    }));
}

function sanitizePrivacyAccepted(value) {
  if (!value || typeof value !== "object") return null;
  return {
    version: typeof value.version === "string" ? value.version : "",
    acceptedAt: Number(value.acceptedAt) || 0,
  };
}

function sanitizeWarnings(warnings) {
  return Array.isArray(warnings) ? warnings.filter((item) => typeof item === "string") : [];
}

function formatTimestamp(date) {
  const pad = (value) => String(value).padStart(2, "0");
  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
    pad(date.getHours()),
    pad(date.getMinutes()),
    pad(date.getSeconds()),
  ].join("-");
}

module.exports = {
  PACKAGE_SCHEMA_VERSION,
  buildLocalDataPackage,
  parseLocalDataPackage,
  serializeLocalDataPackage,
  createLocalDataPackageFileName,
};
