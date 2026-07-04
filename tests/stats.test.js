const test = require("node:test");
const assert = require("node:assert/strict");

const {
  aggregateEntries,
  createRuleSummary,
  createAiPromptPayload,
  calculateStreakDays,
  createCombinationInsights,
  createYearPixelGrid,
} = require("../miniprogram/utils/stats");
const {
  createDistributionRows,
  createDonutState,
  createTrendChartState,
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
  assert.equal(points[0].scoreText, "1.7");
  assert.equal(points.filter((item) => item.featured).length, 1);
  assert.ok(points[0].y >= 62);
  assert.equal(createTrendSegments(points).length, 2);
  assert.match(insight, /明显起伏/);
});

test("creates dynamic trend axis and connected line geometry", () => {
  const trend = [
    { date: "2026-06-29", score: 0 },
    { date: "2026-06-30", score: 3 },
    { date: "2026-07-01", score: 5 },
  ];

  const state = createTrendChartState(trend);

  assert.ok(state.axis.max > 10);
  assert.equal(state.points.length, 3);
  assert.equal(state.segments.length, 2);
  state.points.forEach((point) => {
    assert.ok(point.y >= state.axis.lowY);
    assert.ok(point.y <= state.axis.highY);
  });
  state.segments.forEach((segment, index) => {
    assert.equal(segment.left, state.points[index].x);
    assert.equal(segment.bottom, state.points[index].y);
    assert.ok(segment.width > 0);
  });
});

test("creates neutral mood and scene combination insights", () => {
  const insights = createCombinationInsights(entries, { maxRows: 2 });

  assert.equal(insights.length, 2);
  assert.equal(insights[0].moodLabel, "疲惫");
  assert.equal(insights[0].sceneLabel, "职场压力");
  assert.equal(insights[0].count, 2);
  assert.match(insights[0].summary, /疲惫 \+ 职场压力/);
  assert.doesNotMatch(insights.map((item) => item.summary).join(""), /导致|诊断|治疗|病症/);
});

test("creates a yearly emotion pixel grid without diary text", () => {
  const pixels = createYearPixelGrid(entries, 2026);

  assert.equal(pixels.length, 365);
  const june24 = pixels.find((item) => item.date === "2026-06-24");
  assert.equal(june24.hasEntry, true);
  assert.equal(june24.recordCount, 2);
  assert.equal(june24.moodLabel, "疲惫");
  assert.equal(Object.prototype.hasOwnProperty.call(june24, "plainText"), false);
  assert.equal(Object.prototype.hasOwnProperty.call(june24, "entries"), false);
});
