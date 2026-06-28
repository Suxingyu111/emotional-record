const test = require("node:test");
const assert = require("node:assert/strict");

const {
  checkSensitiveContent,
  sanitizeGeneratedText,
} = require("../miniprogram/utils/safety");

test("flags unsafe user content with a gentle message", () => {
  const result = checkSensitiveContent("我想自杀");

  assert.equal(result.safe, false);
  assert.equal(result.level, "crisis");
  assert.match(result.message, /暂停/);
});

test("does not block ordinary private journaling", () => {
  const result = checkSensitiveContent("今天真的很累，只想早点睡觉");

  assert.equal(result.safe, true);
});

test("removes medicalized wording from generated text", () => {
  const text = sanitizeGeneratedText("这是一份诊断，可以治疗你的焦虑病症。");

  assert.doesNotMatch(text, /诊断|治疗|病症/);
  assert.match(text, /观察/);
});
