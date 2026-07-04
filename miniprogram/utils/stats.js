const { getMoodByKey, getSceneByKey } = require("./domain");

function normalizeEntries(entries) {
  return (entries || []).filter((entry) => entry && !entry.deletedAt && entry.date);
}

function increment(target, key) {
  if (!key) return;
  target[key] = (target[key] || 0) + 1;
}

function toSortedEntries(entries) {
  return normalizeEntries(entries).slice().sort((left, right) => {
    const leftTime = `${left.date} ${left.clientCreatedAt || left.createdAt || ""}`;
    const rightTime = `${right.date} ${right.clientCreatedAt || right.createdAt || ""}`;
    return leftTime.localeCompare(rightTime);
  });
}

function aggregateEntries(entries) {
  const validEntries = toSortedEntries(entries);
  const moodDistribution = {};
  const moodLabels = {};
  const sceneDistribution = {};
  const sceneLabels = {};
  const dailyScores = {};

  validEntries.forEach((entry) => {
    const mood = getMoodByKey(entry.moodKey);
    const moodLabel = entry.moodLabel || (mood && mood.label) || entry.moodKey;
    increment(moodDistribution, entry.moodKey);
    moodLabels[entry.moodKey] = moodLabel;

    (entry.sceneKeys || []).forEach((sceneKey) => {
      const scene = getSceneByKey(sceneKey);
      increment(sceneDistribution, sceneKey);
      sceneLabels[sceneKey] = scene ? scene.label : sceneKey;
    });

    if (!dailyScores[entry.date]) {
      dailyScores[entry.date] = [];
    }
    dailyScores[entry.date].push(Number(entry.moodScore || 0));
  });

  const trend = Object.keys(dailyScores).sort().map((date) => {
    const scores = dailyScores[date];
    const score = scores.reduce((sum, item) => sum + item, 0) / scores.length;
    return { date, score: Number(score.toFixed(2)) };
  });

  return {
    recordCount: validEntries.length,
    activeDays: trend.length,
    moodDistribution,
    moodLabels,
    sceneDistribution,
    sceneLabels,
    trend,
    volatilityCount: calculateVolatilityCount(trend),
  };
}

function topKey(distribution) {
  return Object.keys(distribution || {}).sort((left, right) => {
    return distribution[right] - distribution[left] || left.localeCompare(right);
  })[0];
}

function createRuleSummary(stats, periodLabel) {
  if (!stats || !stats.recordCount) {
    return "还没有足够记录。";
  }

  const topMoodKey = topKey(stats.moodDistribution);
  const topSceneKey = topKey(stats.sceneDistribution);
  const moodLabel = stats.moodLabels[topMoodKey] || topMoodKey || "某种情绪";
  const sceneLabel = stats.sceneLabels[topSceneKey] || topSceneKey || "一些日常场景";
  const trendText = describeTrend(stats.trend);

  return `${formatPeriodLabel(periodLabel)}你记录较多的是“${moodLabel}”，它更多出现在“${sceneLabel}”相关时刻。${trendText}你可以继续用很轻的方式记录，不必急着解释每一种感受。`;
}

function formatPeriodLabel(periodLabel) {
  if (!periodLabel) return "这个周期";
  if (/^\d{4}-\d{2}$/.test(periodLabel)) return "这个月";
  return periodLabel;
}

function describeTrend(trend) {
  if (!trend || trend.length < 2) {
    return "目前记录天数还不多，先让自己保持一个容易完成的节奏。";
  }

  const first = trend[0].score;
  const last = trend[trend.length - 1].score;
  if (last - first >= 1) {
    return "整体看，后半段的情绪状态比前面更轻一些。";
  }
  if (first - last >= 1) {
    return "整体看，后半段的情绪负担比前面更明显一些。";
  }
  return "整体看，情绪起伏比较平缓。";
}

function calculateVolatilityCount(trend) {
  if (!trend || trend.length < 2) return 0;
  let count = 0;
  for (let index = 1; index < trend.length; index += 1) {
    if (Math.abs(trend[index].score - trend[index - 1].score) >= 2) {
      count += 1;
    }
  }
  return count;
}

function calculateStreakDays(entries, todayString) {
  const dates = new Set(normalizeEntries(entries).map((entry) => entry.date));
  const current = parseDate(todayString);
  let streak = 0;

  while (dates.has(formatDate(current))) {
    streak += 1;
    current.setDate(current.getDate() - 1);
  }

  return streak;
}

function createCombinationInsights(entries, options) {
  const maxRows = Number(options && options.maxRows) || 3;
  const combinations = {};
  const labels = {};

  normalizeEntries(entries).forEach((entry) => {
    const mood = getMoodByKey(entry.moodKey);
    const moodLabel = entry.moodLabel || mood && mood.label || entry.moodKey;
    (entry.sceneKeys || []).forEach((sceneKey) => {
      const scene = getSceneByKey(sceneKey);
      const sceneLabel = scene ? scene.label : sceneKey;
      const key = `${entry.moodKey}::${sceneKey}`;
      combinations[key] = (combinations[key] || 0) + 1;
      labels[key] = {
        moodKey: entry.moodKey,
        moodLabel,
        sceneKey,
        sceneLabel,
      };
    });
  });

  return Object.keys(combinations)
    .sort((left, right) => combinations[right] - combinations[left] || left.localeCompare(right))
    .slice(0, maxRows)
    .map((key) => ({
      ...labels[key],
      key,
      count: combinations[key],
      summary: `${labels[key].moodLabel} + ${labels[key].sceneLabel} 出现 ${combinations[key]} 次`,
    }));
}

function createYearPixelGrid(entries, year) {
  const targetYear = Number(year) || new Date().getFullYear();
  const entriesByDate = {};
  toSortedEntries(entries)
    .filter((entry) => String(entry.date || "").startsWith(`${targetYear}-`))
    .forEach((entry) => {
      if (!entriesByDate[entry.date]) entriesByDate[entry.date] = [];
      entriesByDate[entry.date].push(entry);
    });

  const start = new Date(targetYear, 0, 1);
  const end = new Date(targetYear + 1, 0, 1);
  const pixels = [];
  for (const current = new Date(start); current < end; current.setDate(current.getDate() + 1)) {
    const date = formatDate(current);
    const dayEntries = entriesByDate[date] || [];
    const latest = dayEntries[dayEntries.length - 1] || null;
    pixels.push({
      date,
      month: current.getMonth() + 1,
      day: current.getDate(),
      hasEntry: dayEntries.length > 0,
      recordCount: dayEntries.length,
      moodKey: latest ? latest.moodKey : "",
      moodLabel: latest ? latest.moodLabel || latest.moodKey : "",
      moodColor: latest ? latest.moodColor || "#D9CFC7" : "",
      score: latest ? Number(latest.moodScore || 0) : null,
    });
  }
  return pixels;
}

function createAiPromptPayload(stats, month) {
  const safeStats = stats || aggregateEntries([]);
  return {
    month,
    recordCount: safeStats.recordCount || 0,
    activeDays: safeStats.activeDays || 0,
    moodDistribution: safeStats.moodDistribution || {},
    sceneDistribution: safeStats.sceneDistribution || {},
    trend: safeStats.trend || [],
    volatilityCount: safeStats.volatilityCount || 0,
  };
}

function parseDate(dateString) {
  const [year, month, day] = String(dateString).split("-").map(Number);
  return new Date(year, month - 1, day);
}

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

module.exports = {
  aggregateEntries,
  createRuleSummary,
  createAiPromptPayload,
  calculateStreakDays,
  createCombinationInsights,
  createYearPixelGrid,
  calculateVolatilityCount,
  formatDate,
};
