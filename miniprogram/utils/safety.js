const { normalizeJournalText } = require("./inputPolicy");

const CRISIS_PATTERNS = [
  /自杀/,
  /轻生/,
  /不想活/,
  /结束生命/,
  /伤害自己/,
];

const VIOLENCE_PATTERNS = [
  /杀了/,
  /砍死/,
  /炸掉/,
  /报复/,
];

const MEDICALIZED_REPLACEMENTS = [
  [/诊断/g, "观察"],
  [/治疗/g, "舒缓"],
  [/治愈/g, "整理"],
  [/疗效/g, "变化"],
  [/病症/g, "状态"],
  [/心理医生/g, "专业支持"],
  [/抑郁症/g, "持续低落"],
  [/焦虑症/g, "持续紧绷"],
];

function matchesAny(text, patterns) {
  return patterns.some((pattern) => pattern.test(text));
}

function checkSensitiveContent(text) {
  const value = normalizeJournalText(text).trim();
  if (!value) {
    return { safe: true, level: "none", message: "" };
  }

  if (matchesAny(value, CRISIS_PATTERNS)) {
    return {
      safe: false,
      level: "crisis",
      message: "这段内容看起来比较强烈。建议先暂停一下，做几次深呼吸，或联系身边可信任的人。",
    };
  }

  if (matchesAny(value, VIOLENCE_PATTERNS)) {
    return {
      safe: false,
      level: "violence",
      message: "这段内容包含较强烈的伤害表达，先把自己和他人放在安全的位置。",
    };
  }

  return { safe: true, level: "none", message: "" };
}

function sanitizeGeneratedText(text) {
  return MEDICALIZED_REPLACEMENTS.reduce((current, [pattern, replacement]) => {
    return current.replace(pattern, replacement);
  }, String(text || ""));
}

module.exports = {
  checkSensitiveContent,
  sanitizeGeneratedText,
};
