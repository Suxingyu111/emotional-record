const CHART_COLORS = ["#8EA4B8", "#A8BFA3", "#E7C19F", "#C9B8CA", "#E5D0A5", "#A7C6C2"];

function createDistributionRows(distribution, labels, options) {
  const maxRows = options && options.maxRows ? options.maxRows : 6;
  const colorOffset = options && options.colorOffset ? options.colorOffset : 0;
  const entries = Object.keys(distribution || {})
    .filter((key) => Number(distribution[key]) > 0)
    .sort((left, right) => {
      return distribution[right] - distribution[left] || left.localeCompare(right);
    });
  const total = entries.reduce((sum, key) => sum + Number(distribution[key] || 0), 0);
  if (!total) return [];

  const visibleKeys = entries.slice(0, maxRows);
  const rows = visibleKeys.map((key, index) => {
    const count = Number(distribution[key] || 0);
    const percent = Math.round((count / total) * 100);
    return {
      key,
      label: labels && labels[key] ? labels[key] : key,
      count,
      percent,
      percentText: `${percent}%`,
      color: CHART_COLORS[(index + colorOffset) % CHART_COLORS.length],
    };
  });

  const otherCount = entries.slice(maxRows).reduce((sum, key) => sum + Number(distribution[key] || 0), 0);
  if (otherCount > 0) {
    const percent = Math.round((otherCount / total) * 100);
    rows.push({
      key: "__other",
      label: "其他",
      count: otherCount,
      percent,
      percentText: `${percent}%`,
      color: CHART_COLORS[(rows.length + colorOffset) % CHART_COLORS.length],
    });
  }

  return rows;
}

function createDonutState(rows) {
  const total = (rows || []).reduce((sum, item) => sum + Number(item.count || 0), 0);
  if (!total) {
    return {
      gradient: "conic-gradient(#E6DED3 0deg 360deg)",
      topLabel: "还没有",
      topPercentText: "0%",
    };
  }

  let start = 0;
  const segments = rows.map((item, index) => {
    const end = index === rows.length - 1 ? 360 : start + (Number(item.count || 0) / total) * 360;
    const segment = `${item.color} ${roundAngle(start)}deg ${roundAngle(end)}deg`;
    start = end;
    return segment;
  });
  const top = rows[0];

  return {
    gradient: `conic-gradient(${segments.join(", ")})`,
    topLabel: top.label,
    topPercentText: top.percentText,
  };
}

function createTrendPoints(trend) {
  const source = trend || [];
  const featuredIndex = findFeaturedTrendIndex(source);
  return source.map((item, index) => {
    const score = Number(item.score || 0);
    const chartScore = scoreToChartScore(score);
    return {
      date: item.date,
      label: formatTrendLabel(item.date),
      axisLabel: shouldShowAxisLabel(item.date, index, source.length) ? formatTrendLabel(item.date) : "",
      score,
      chartScore,
      scoreText: formatScore(chartScore),
      bottom: scoreToBottom(score),
      featured: index === featuredIndex,
      tone: score >= 1 ? "is-positive" : score <= -1 ? "is-low" : "is-neutral",
    };
  });
}

function createTrendSegments(points) {
  const safePoints = points || [];
  if (safePoints.length < 2) return [];
  const step = 100 / (safePoints.length - 1);
  return safePoints.slice(0, -1).map((point, index) => {
    const next = safePoints[index + 1];
    const left = index * step;
    const bottom = Number(point.bottom || 0);
    const nextBottom = Number(next.bottom || 0);
    const deltaY = nextBottom - bottom;
    const angle = Math.atan2(-deltaY * 2.15, step) * (180 / Math.PI);
    const scaledDeltaY = deltaY * 0.46;
    const width = Math.sqrt((step * step) + (scaledDeltaY * scaledDeltaY));
    return {
      key: `${point.date}-${next.date}`,
      left: roundAngle(left),
      bottom: roundAngle(bottom),
      width: roundAngle(width),
      angle: roundAngle(angle),
    };
  });
}

function createTrendInsight(trend, volatilityCount) {
  if (!trend || trend.length === 0) {
    return "还没有趋势。";
  }
  if (trend.length === 1) {
    return "目前只有一天数据，继续记录后会看到变化。";
  }

  const first = Number(trend[0].score || 0);
  const last = Number(trend[trend.length - 1].score || 0);
  const diff = last - first;
  const prefix = diff >= 1 ? "后段状态更轻一些" : diff <= -1 ? "后段负担更明显一些" : "整体走势比较平稳";
  const volatility = Number(volatilityCount || 0);
  return volatility > 0 ? `${prefix}，其中有 ${volatility} 次明显起伏。` : `${prefix}，暂未出现明显起伏。`;
}

function scoreToBottom(score) {
  const clamped = Math.max(-2, Math.min(2, score));
  return Math.round(((clamped + 2) / 4) * 78 + 11);
}

function scoreToChartScore(score) {
  const clamped = Math.max(-2, Math.min(2, Number(score || 0)));
  return Math.round((((clamped + 2) / 4) * 10) * 10) / 10;
}

function findFeaturedTrendIndex(trend) {
  if (!trend || trend.length === 0) return -1;
  return trend.reduce((bestIndex, item, index) => {
    const bestScore = Number(trend[bestIndex] && trend[bestIndex].score || 0);
    const score = Number(item && item.score || 0);
    return score > bestScore ? index : bestIndex;
  }, 0);
}

function shouldShowAxisLabel(date, index, total) {
  if (total <= 7) return true;
  if (index === 0 || index === total - 1) return true;
  const parts = String(date || "").split("-");
  const day = Number(parts[2] || 0);
  return day === 8 || day === 15 || day === 22;
}

function formatTrendLabel(date) {
  const parts = String(date || "").split("-");
  if (parts.length < 3) return String(date || "");
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

function formatScore(score) {
  if (Number.isInteger(score)) return String(score);
  return score.toFixed(1);
}

function roundAngle(value) {
  return Math.round(value * 10) / 10;
}

module.exports = {
  createDistributionRows,
  createDonutState,
  createTrendInsight,
  createTrendPoints,
  createTrendSegments,
};
