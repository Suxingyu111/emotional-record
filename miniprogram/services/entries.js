const { encryptTextAsync, decryptText } = require("../utils/privacyCrypto");
const { getOrCreateSecret, getOrCreateSecretAsync } = require("./local");
const { formatDate } = require("../utils/date");

const ENTRIES_KEY = "sixu_entries";
const ENTRY_STORAGE_PREFIX = "sixu_entry_";
const ENTRY_MANIFEST_VERSION = 2;

function getEntryStorageKey(id) {
  return `${ENTRY_STORAGE_PREFIX}${id}`;
}

function normalizeStoredEntry(entry) {
  if (!entry || typeof entry._id !== "string") return null;
  if (typeof entry.encryptedPayload === "string") {
    return {
      _id: entry._id,
      encryptedPayload: entry.encryptedPayload,
    };
  }
  return { ...entry };
}

function readEntryManifest() {
  const manifest = wx.getStorageSync(ENTRIES_KEY);
  if (!manifest || Array.isArray(manifest) || typeof manifest !== "object") return null;
  if (manifest.version !== ENTRY_MANIFEST_VERSION || !Array.isArray(manifest.ids)) return null;
  return {
    version: ENTRY_MANIFEST_VERSION,
    ids: manifest.ids.filter((id) => typeof id === "string" && id),
  };
}

function readStoredEntries() {
  const storedValue = wx.getStorageSync(ENTRIES_KEY);
  if (Array.isArray(storedValue)) {
    const entries = storedValue.map(normalizeStoredEntry).filter(Boolean);
    writeStoredEntries(entries);
    return entries;
  }

  const manifest = readEntryManifest();
  if (!manifest) return [];
  return manifest.ids
    .map((id) => normalizeStoredEntry(wx.getStorageSync(getEntryStorageKey(id))))
    .filter(Boolean);
}

function writeStoredEntries(entries) {
  const previousManifest = readEntryManifest();
  const previousIds = previousManifest ? previousManifest.ids : [];
  const normalizedEntries = (Array.isArray(entries) ? entries : []).map(normalizeStoredEntry).filter(Boolean);
  const nextIds = [];
  const seen = {};

  try {
    normalizedEntries.forEach((entry) => {
      if (seen[entry._id]) return;
      seen[entry._id] = true;
      nextIds.push(entry._id);
      wx.setStorageSync(getEntryStorageKey(entry._id), entry);
    });

    previousIds.forEach((id) => {
      if (!seen[id]) wx.removeStorageSync(getEntryStorageKey(id));
    });

    wx.setStorageSync(ENTRIES_KEY, {
      version: ENTRY_MANIFEST_VERSION,
      ids: nextIds,
    });
  } catch (error) {
    throw createLocalStorageWriteError(error);
  }
}

function createEntryId() {
  return `entry_${Date.now()}_${createIdSuffix()}`;
}

function decryptEntry(entry) {
  const secret = getOrCreateSecret();
  if (entry.encryptedPayload) {
    const payload = JSON.parse(decryptText(entry.encryptedPayload, secret));
    return {
      ...payload,
      _id: entry._id,
      plainText: payload.encryptedText ? decryptText(payload.encryptedText, secret) : "",
    };
  }
  return decryptLegacyEntry(entry, secret);
}

async function addEntry(payload) {
  const secret = await getOrCreateSecretAsync();
  const plainText = payload.text || "";
  const mood = payload.mood;
  const now = Date.now();

  const id = createEntryId();
  const payloadData = {
    _id: id,
    date: payload.date || formatDate(new Date()),
    moodKey: mood.key,
    moodLabel: mood.label,
    moodScore: mood.score,
    moodColor: mood.color,
    sceneKeys: payload.sceneKeys || [],
    encryptedText: await encryptTextAsync(plainText, secret),
    textDigest: plainText ? String(plainText.length) : "",
    hasText: Boolean(plainText),
    clientCreatedAt: now,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  const data = {
    _id: id,
    encryptedPayload: await encryptTextAsync(JSON.stringify(payloadData), secret),
  };

  const entries = readStoredEntries();
  entries.push(data);
  writeStoredEntries(entries);
  return {
    ...payloadData,
    plainText,
  };
}

async function updateEntry(id, patch) {
  const targetId = String(id || "");
  const entries = readStoredEntries();
  const index = entries.findIndex((entry) => entry && entry._id === targetId);
  if (index < 0) {
    throw new Error("没有找到这条记录。");
  }

  const secret = await getOrCreateSecretAsync();
  const current = decryptEntry(entries[index]);
  const mood = patch && patch.mood ? patch.mood : {
    key: current.moodKey,
    label: current.moodLabel,
    score: current.moodScore,
    color: current.moodColor,
  };
  const plainText = patch && Object.prototype.hasOwnProperty.call(patch, "text")
    ? patch.text || ""
    : current.plainText || "";
  const payloadData = {
    ...current,
    moodKey: mood.key,
    moodLabel: mood.label,
    moodScore: mood.score,
    moodColor: mood.color,
    sceneKeys: patch && Array.isArray(patch.sceneKeys) ? patch.sceneKeys : current.sceneKeys || [],
    encryptedText: await encryptTextAsync(plainText, secret),
    textDigest: plainText ? String(plainText.length) : "",
    hasText: Boolean(plainText),
    updatedAt: Date.now(),
  };
  delete payloadData.plainText;

  entries[index] = {
    _id: targetId,
    encryptedPayload: await encryptTextAsync(JSON.stringify(payloadData), secret),
  };
  writeStoredEntries(entries);
  return {
    ...payloadData,
    _id: targetId,
    plainText,
  };
}

async function listEntries(options) {
  const hasLimit = options && Object.prototype.hasOwnProperty.call(options, "limit");
  const limit = hasLimit ? Number(options.limit) : 100;
  const entries = readStoredEntries()
    .filter((entry) => entry)
    .map(decryptEntry)
    .filter((entry) => entry && !entry.deletedAt)
    .filter((entry) => !options || !options.date || entry.date === options.date)
    .sort((left, right) => {
      return String(right.date || "").localeCompare(String(left.date || "")) ||
        Number(right.clientCreatedAt || 0) - Number(left.clientCreatedAt || 0);
    });
  const limitedEntries = hasLimit && Number.isFinite(limit) && limit > 0 ? entries.slice(0, limit) : entries;
  return limitedEntries;
}

async function listAllEntries(options) {
  return listEntries({ ...(options || {}), limit: 0 });
}

function exportEncryptedEntries() {
  return readStoredEntries()
    .filter((entry) => entry && entry._id && entry.encryptedPayload)
    .map((entry) => ({
      _id: entry._id,
      encryptedPayload: entry.encryptedPayload,
    }));
}

function restoreEncryptedEntries(entries) {
  const restoredEntries = (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && typeof entry._id === "string" && typeof entry.encryptedPayload === "string")
    .map((entry) => ({
      _id: entry._id,
      encryptedPayload: entry.encryptedPayload,
    }));
  writeStoredEntries(restoredEntries);
  return restoredEntries.length;
}

async function softDeleteEntry(id) {
  const entries = readStoredEntries();
  const nextEntries = entries.filter((entry) => !(entry && entry._id === id));
  const updated = entries.length - nextEntries.length;
  writeStoredEntries(nextEntries);
  return { stats: { updated } };
}

function clearAllEntries() {
  const manifest = readEntryManifest();
  if (manifest) {
    manifest.ids.forEach((id) => {
      wx.removeStorageSync(getEntryStorageKey(id));
    });
  }
  wx.removeStorageSync(ENTRIES_KEY);
}

module.exports = {
  addEntry,
  updateEntry,
  listEntries,
  listAllEntries,
  exportEncryptedEntries,
  restoreEncryptedEntries,
  softDeleteEntry,
  clearAllEntries,
  decryptEntry,
};

function decryptLegacyEntry(entry, secret) {
  return {
    ...entry,
    plainText: entry.encryptedText ? decryptText(entry.encryptedText, secret) : "",
  };
}

function createIdSuffix() {
  const timestampPart = String(Date.now()).slice(-6);
  const counterPart = String(readStoredEntries().length).padStart(4, "0");
  return `${timestampPart}_${counterPart}`;
}

function createLocalStorageWriteError(error) {
  const message = String((error && (error.errMsg || error.message)) || "");
  if (/quota|exceed|exceeded|storage|space|空间|容量/i.test(message)) {
    return new Error("本机存储空间不足，请先导出备份或删除旧记录后再试。");
  }
  return new Error("本机存储写入失败，请稍后再试。");
}
