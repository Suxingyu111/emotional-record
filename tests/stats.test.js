const test = require("node:test");
const assert = require("node:assert/strict");

const {
  aggregateEntries,
  createRuleSummary,
  createAiPromptPayload,
  calculateStreakDays,
} = require("../miniprogram/utils/stats");
const {
  createDistributionRows,
  createDonutState,
  createTrendInsight,
  createTrendPoints,
  createTrendSegments,
} = require("../miniprogram/utils/reviewCharts");

const entries = [
  { date: "2026-06-23", moodKey: "tired", moodLabel: "疲惫", moodScore: -2, sceneKeys: ["work_pressure"] },
  { date: "2026-06-24", moodKey: "calm", moodLabel: "平静", moodScore: 1, sceneKeys: ["daily"] },
  { date: "2026-06-24", moodKey: "tired", moodLabel: "疲惫", moodScore: -2, sceneKeys: ["work_pressure", "daily"] },
  { date: "2026-06-25", moodKey: "anxious", moodLabel: "焦虑", moodScore: -2, sceneKeys: ["work_pressure"] },
];

test("aggregates records into distribution, scenes, trend, and active days", () => {
  const result = aggregateEntries(entries);

  assert.equal(result.recordCount, 4);
  assert.equal(result.activeDays, 3);
  assert.equal(result.moodDistribution.tired, 2);
  assert.equal(result.sceneDistribution.work_pressure, 3);
  assert.deepEqual(result.trend.map((item) => item.date), ["2026-06-23", "2026-06-24", "2026-06-25"]);
  assert.equal(result.trend[1].score, -0.5);
});

test("creates a neutral monthly summary without medical language", () => {
  const summary = createRuleSummary(aggregateEntries(entries), "2026-06");

  assert.match(summary, /这个月/);
  assert.match(summary, /疲惫/);
  assert.doesNotMatch(summary, /治疗|诊断|抑郁症|疗效/);
});

test("calculates continuous recording streak by date", () => {
  assert.equal(calculateStreakDays(entries, "2026-06-25"), 3);
  assert.equal(calculateStreakDays(entries, "2026-06-27"), 0);
});

test("creates an AI prompt payload from aggregate data without diary text", () => {
  const payload = createAiPromptPayload(aggregateEntries(entries), "2026-06");

  assert.equal(payload.month, "2026-06");
  assert.equal(payload.recordCount, 4);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "entries"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(payload, "plainText"), false);
});

test("creates review chart rows and donut state from aggregate data", () => {
  const stats = aggregateEntries(entries);
  const rows = createDistributionRows(stats.moodDistribution, stats.moodLabels, { maxRows: 2 });
  const donut = createDonutState(rows);

  assert.equal(rows[0].label, "疲惫");
  assert.equal(rows[0].count, 2);
  assert.equal(rows[0].percentText, "50%");
  assert.match(donut.gradient, /^conic-gradient/);
  assert.equal(donut.topLabel, "疲惫");
});

test("creates trend points and a neutral insight", () => {
  const stats = aggregateEntries(entries);
  const points = createTrendPoints(stats.trend);
  const insight = createTrendInsight(stats.trend, stats.volatilityCount);

  assert.equal(points.length, 3);
  assert.equal(points[0].label, "6/23");
  assert.equal(points[0].axisLabel, "6/23");
  assert.equal(points[0].scoreText, "0");
  assert.equal(points.filter((item) => item.featured).length, 1);
  assert.ok(points[0].bottom >= 11);
  assert.equal(createTrendSegments(points).length, 2);
  assert.match(insight, /明显起伏/);
});
