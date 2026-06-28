const test = require("node:test");
const assert = require("node:assert/strict");

const {
  JOURNAL_TEXT_MAX_LENGTH,
  normalizeJournalText,
  validateJournalText,
  validateCustomMoodLabel,
  validateCustomSceneLabel,
} = require("../miniprogram/utils/inputPolicy");

test("normalizes journal text without over-blocking private expression", () => {
  const raw = `今天真的很累\u0000\n${"只想安静一下。".repeat(180)}`;
  const normalized = normalizeJournalText(raw);

  assert.equal(normalized.includes("\u0000"), false);
  assert.equal(normalized.length, JOURNAL_TEXT_MAX_LENGTH);
  assert.equal(validateJournalText("今天真的很烦，想骂几句再睡觉。").valid, true);
});

test("reports journal text that exceeds the local storage safety limit", () => {
  const result = validateJournalText("我".repeat(JOURNAL_TEXT_MAX_LENGTH + 1));

  assert.equal(result.valid, false);
  assert.equal(result.code, "too_long");
  assert.match(result.message, /1000/);
});

test("validates and normalizes custom mood labels", () => {
  assert.deepEqual(validateCustomMoodLabel("  安稳  "), {
    valid: true,
    value: "安稳",
    code: "",
    message: "",
  });
  assert.equal(validateCustomMoodLabel("abcdefg").valid, false);
  assert.equal(validateCustomMoodLabel("加我微信").code, "unsafe");
  assert.equal(validateCustomMoodLabel("http://bad.example").code, "unsafe");
});

test("validates and normalizes custom scene labels", () => {
  assert.deepEqual(validateCustomSceneLabel("  通勤 路上  "), {
    valid: true,
    value: "通勤 路上",
    code: "",
    message: "",
  });
  assert.equal(validateCustomSceneLabel("这是一个特别特别长的场景").code, "too_long");
  assert.equal(validateCustomSceneLabel("电话13800138000").code, "unsafe");
  assert.equal(validateCustomSceneLabel("回家\t路上").code, "invalid_chars");
});
