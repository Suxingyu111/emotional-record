const test = require("node:test");
const assert = require("node:assert/strict");

const {
  createReviewPeriodState,
  filterEntriesByRange,
  shiftReviewPeriod,
} = require("../miniprogram/utils/reviewPeriod");

test("creates month period labels, range, and previous comparison range", () => {
  const state = createReviewPeriodState("month", "2026-06-15");

  assert.equal(state.periodTitle, "2026年6月");
  assert.equal(state.periodSubtitle, "月度复盘");
  assert.equal(state.comparisonLabel, "较上月");
  assert.deepEqual(state.range, { start: "2026-06-01", end: "2026-06-30" });
  assert.deepEqual(state.previousRange, { start: "2026-05-01", end: "2026-05-31" });
});

test("creates week and quarter ranges from the selected anchor date", () => {
  const week = createReviewPeriodState("week", "2026-06-28");
  const quarter = createReviewPeriodState("quarter", "2026-06-28");

  assert.equal(week.periodTitle, "2026年6月22日-28日");
  assert.deepEqual(week.range, { start: "2026-06-22", end: "2026-06-28" });
  assert.equal(week.comparisonLabel, "较上周");
  assert.equal(quarter.periodTitle, "2026年4月-6月");
  assert.deepEqual(quarter.range, { start: "2026-04-01", end: "2026-06-30" });
  assert.equal(quarter.comparisonLabel, "较上季");
});

test("shifts review periods by the selected tab granularity", () => {
  assert.equal(shiftReviewPeriod("week", "2026-06-28", -1), "2026-06-21");
  assert.equal(shiftReviewPeriod("month", "2026-01-31", 1), "2026-02-28");
  assert.equal(shiftReviewPeriod("quarter", "2026-06-28", 1), "2026-09-28");
});

test("filters entries by an inclusive review range", () => {
  const entries = [
    { date: "2026-05-31" },
    { date: "2026-06-01" },
    { date: "2026-06-30" },
    { date: "2026-07-01" },
  ];

  assert.deepEqual(filterEntriesByRange(entries, { start: "2026-06-01", end: "2026-06-30" }), [
    { date: "2026-06-01" },
    { date: "2026-06-30" },
  ]);
});
