const { encryptTextAsync, decryptText } = require("../utils/privacyCrypto");
const { getOrCreateSecret, getOrCreateSecretAsync } = require("./local");
const { formatDate } = require("../utils/date");

const ENTRIES_KEY = "sixu_entries";

function readStoredEntries() {
  const entries = wx.getStorageSync(ENTRIES_KEY);
  return Array.isArray(entries) ? entries : [];
}

function writeStoredEntries(entries) {
  wx.setStorageSync(ENTRIES_KEY, entries);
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
  wx.removeStorageSync(ENTRIES_KEY);
}

module.exports = {
  addEntry,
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
