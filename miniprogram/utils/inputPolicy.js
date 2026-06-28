const JOURNAL_TEXT_MAX_LENGTH = 1000;
const CUSTOM_MOOD_LABEL_MAX_LENGTH = 6;
const CUSTOM_SCENE_LABEL_MAX_LENGTH = 8;

const URL_PATTERN = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|cn|net|org|io|top|xyz)\b)/i;
const PHONE_PATTERN = /(?:\+?86[-\s]?)?1[3-9]\d{9}/;
const CONTACT_PATTERN = /(微信|加我|私聊|VX|QQ|群|客服|代理)/i;
const AD_PATTERN = /(优惠|兼职|刷单|返利|贷款|代办|推广|引流)/i;
const LABEL_ALLOWED_PATTERN = /^[\u4e00-\u9fa5A-Za-z0-9 -]+$/;

function stripUnsafeControls(text) {
  return String(text || "").replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "");
}

function normalizeJournalText(text) {
  return stripUnsafeControls(text).slice(0, JOURNAL_TEXT_MAX_LENGTH);
}

function validateJournalText(text) {
  const value = stripUnsafeControls(text);
  if (value.length > JOURNAL_TEXT_MAX_LENGTH) {
    return {
      valid: false,
      value: value.slice(0, JOURNAL_TEXT_MAX_LENGTH),
      code: "too_long",
      message: `这句话已经超过 ${JOURNAL_TEXT_MAX_LENGTH} 字，可以先删减一点再保存。`,
    };
  }
  return { valid: true, value, code: "", message: "" };
}

function validateCustomMoodLabel(label) {
  return validateCustomLabel(label, {
    maxLength: CUSTOM_MOOD_LABEL_MAX_LENGTH,
    emptyMessage: "写一个情绪名称",
    tooLongMessage: `常用情绪最多 ${CUSTOM_MOOD_LABEL_MAX_LENGTH} 个字。`,
  });
}

function validateCustomSceneLabel(label) {
  return validateCustomLabel(label, {
    maxLength: CUSTOM_SCENE_LABEL_MAX_LENGTH,
    emptyMessage: "写一个场景名称",
    tooLongMessage: `常用场景最多 ${CUSTOM_SCENE_LABEL_MAX_LENGTH} 个字。`,
  });
}

function validateCustomLabel(label, options) {
  const raw = String(label || "");
  if (/[\t\r\n]/.test(raw)) {
    return { valid: false, value: stripUnsafeControls(raw).trim(), code: "invalid_chars", message: "标签只支持中文、英文、数字、空格和短横线。" };
  }
  const value = stripUnsafeControls(raw).trim().replace(/ {2,}/g, " ");
  if (!value) {
    return { valid: false, value: "", code: "empty", message: options.emptyMessage };
  }
  if (URL_PATTERN.test(value) || PHONE_PATTERN.test(value) || CONTACT_PATTERN.test(value) || AD_PATTERN.test(value)) {
    return { valid: false, value, code: "unsafe", message: "这里适合写简短的个人标签，不要填写链接、联系方式或推广内容。" };
  }
  if (value.length > options.maxLength) {
    return { valid: false, value, code: "too_long", message: options.tooLongMessage };
  }
  if (!LABEL_ALLOWED_PATTERN.test(value)) {
    return { valid: false, value, code: "invalid_chars", message: "标签只支持中文、英文、数字、空格和短横线。" };
  }
  return { valid: true, value, code: "", message: "" };
}

module.exports = {
  JOURNAL_TEXT_MAX_LENGTH,
  CUSTOM_MOOD_LABEL_MAX_LENGTH,
  CUSTOM_SCENE_LABEL_MAX_LENGTH,
  normalizeJournalText,
  validateJournalText,
  validateCustomMoodLabel,
  validateCustomSceneLabel,
};
