const test = require("node:test");
const assert = require("node:assert/strict");

const { buildExportRows, splitTextLines } = require("../miniprogram/utils/exportRows");

test("builds export rows for every entry without dropping long text", () => {
  const longText = "这是一段超过三十四个字符的长正文，用来确认导出不会静默截断用户真正想保留的内容。";
  const entries = Array.from({ length: 81 }, (_, index) => ({
    _id: `entry_${index}`,
    date: "2026-06-27",
    moodLabel: "平静",
    moodColor: "#A9D7F5",
    plainText: index === 80 ? longText : `第 ${index + 1} 条记录`,
  }));

  const rows = buildExportRows(entries, { maxCharsPerLine: 12 });

  assert.equal(rows.length, 81);
  assert.equal(rows[80].textLines.join(""), longText);
});

test("splits export text into readable lines while preserving all characters", () => {
  const text = "今天只想完整保存下来，不想被导出逻辑截断。";
  const lines = splitTextLines(text, 8);

  assert.deepEqual(lines, ["今天只想完整保存", "下来，不想被导出", "逻辑截断。"]);
  assert.equal(lines.join(""), text);
});
