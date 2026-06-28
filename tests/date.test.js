const test = require("node:test");
const assert = require("node:assert/strict");

const { formatEntryTime } = require("../miniprogram/utils/date");

test("formats entry client timestamp as hour and minute", () => {
  const timestamp = new Date(2026, 5, 25, 23, 22, 10).getTime();

  assert.equal(formatEntryTime({ clientCreatedAt: timestamp, date: "2026-06-25" }), "23:22");
});

test("falls back to entry date when timestamp is missing or invalid", () => {
  assert.equal(formatEntryTime({ date: "2026-06-25" }), "2026-06-25");
  assert.equal(formatEntryTime({ clientCreatedAt: "bad-time", date: "2026-06-25" }), "2026-06-25");
});
