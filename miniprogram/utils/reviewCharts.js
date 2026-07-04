const CHART_COLORS = ["#8EA4B8", "#A8BFA3", "#E7C19F", "#C9B8CA", "#E5D0A5", "#A7C6C2"];
const TREND_CHART_MIN_WIDTH_RPX = 620;
const TREND_CHART_POINT_STEP_RPX = 88;
const TREND_CHART_LEFT_RPX = 56;
const TREND_CHART_RIGHT_RPX = 22;
const TREND_CHART_BOTTOM_RPX = 62;
const TREND_CHART_PLOT_HEIGHT_RPX = 222;
const TREND_CHART_POINT_INSET_RPX = 32;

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
  const axis = createTrendAxis(source);
  const widthRpx = createTrendChartWidth(source.length);
  const plotWidth = getTrendPlotWidth(widthRpx);
  return source.map((item, index) => {
    const score = Number(item.score || 0);
    const chartScore = scoreToChartScore(score);
    const position = scoreToPosition(chartScore, axis);
    return {
      date: item.date,
      label: formatTrendLabel(item.date),
      axisLabel: shouldShowAxisLabel(item.date, index, source.length) ? formatTrendLabel(item.date) : "",
      score,
      chartScore,
      scoreText: formatScore(chartScore),
      bottom: position.bottomPercent,
      x: pointIndexToX(index, source.length, plotWidth),
      y: position.y,
      featured: index === featuredIndex,
      tone: score >= 1 ? "is-positive" : score <= -1 ? "is-low" : "is-neutral",
    };
  });
}

function createTrendSegments(points) {
  const safePoints = points || [];
  if (safePoints.length < 2) return [];
  return safePoints.slice(0, -1).map((point, index) => {
    const next = safePoints[index + 1];
    const left = Number(point.x || 0);
    const bottom = Number(point.y || 0);
    const deltaX = Number(next.x || 0) - left;
    const deltaY = Number(next.y || 0) - bottom;
    const angle = Math.atan2(-deltaY, deltaX) * (180 / Math.PI);
    const width = Math.sqrt((deltaX * deltaX) + (deltaY * deltaY));
    return {
      key: `${point.date}-${next.date}`,
      left: roundNumber(left),
      bottom: roundNumber(bottom),
      width: roundNumber(width),
      angle: roundAngle(angle),
    };
  });
}

function createTrendChartState(trend) {
  const source = trend || [];
  const axis = createTrendAxis(source);
  const widthRpx = createTrendChartWidth(source.length);
  const points = createTrendPoints(source);
  return {
    widthRpx,
    axis,
    points,
    segments: createTrendSegments(points),
  };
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

function scoreToChartScore(score) {
  const value = Number(score || 0);
  return roundNumber(((value + 3) / 6) * 10);
}

function createTrendAxis(trend) {
  const values = (trend || []).map((item) => scoreToChartScore(Number(item && item.score || 0)));
  const minValue = values.length ? Math.min.apply(null, values) : 0;
  const maxValue = values.length ? Math.max.apply(null, values) : 10;
  const min = minValue < 0 ? niceFloor(minValue) : 0;
  const max = niceCeil(maxValue);
  const mid = (min + max) / 2;
  return {
    min,
    mid,
    max,
    lowLabel: formatScore(min),
    midLabel: formatScore(mid),
    highLabel: formatScore(max),
    lowY: TREND_CHART_BOTTOM_RPX,
    midY: TREND_CHART_BOTTOM_RPX + TREND_CHART_PLOT_HEIGHT_RPX / 2,
    highY: TREND_CHART_BOTTOM_RPX + TREND_CHART_PLOT_HEIGHT_RPX,
  };
}

function scoreToPosition(score, axis) {
  const min = Number(axis && axis.min || 0);
  const max = Number(axis && axis.max || 10);
  const range = max - min || 1;
  const ratio = Math.max(0, Math.min(1, (Number(score || 0) - min) / range));
  const y = TREND_CHART_BOTTOM_RPX + ratio * TREND_CHART_PLOT_HEIGHT_RPX;
  return {
    y: roundNumber(y),
    bottomPercent: roundNumber(((y - TREND_CHART_BOTTOM_RPX) / TREND_CHART_PLOT_HEIGHT_RPX) * 100),
  };
}

function createTrendChartWidth(length) {
  if (!length || length <= 7) return TREND_CHART_MIN_WIDTH_RPX;
  return Math.max(TREND_CHART_MIN_WIDTH_RPX, TREND_CHART_LEFT_RPX + TREND_CHART_RIGHT_RPX + (length - 1) * TREND_CHART_POINT_STEP_RPX + TREND_CHART_POINT_INSET_RPX * 2);
}

function getTrendPlotWidth(widthRpx) {
  return Math.max(1, Number(widthRpx || TREND_CHART_MIN_WIDTH_RPX) - TREND_CHART_LEFT_RPX - TREND_CHART_RIGHT_RPX);
}

function pointIndexToX(index, length, plotWidth) {
  if (!length || length === 1) {
    return roundNumber(TREND_CHART_LEFT_RPX + plotWidth / 2);
  }
  const usableWidth = Math.max(1, plotWidth - TREND_CHART_POINT_INSET_RPX * 2);
  return roundNumber(TREND_CHART_LEFT_RPX + TREND_CHART_POINT_INSET_RPX + (index / (length - 1)) * usableWidth);
}

function niceCeil(value) {
  const numeric = Number(value || 0);
  if (numeric <= 0) return 10;
  if (numeric < 9.5) return 10;
  if (numeric <= 10) return 12;
  return Math.ceil((numeric + 1) / 5) * 5;
}

function niceFloor(value) {
  const numeric = Number(value || 0);
  if (numeric >= 0) return 0;
  return Math.floor((numeric - 1) / 5) * 5;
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

function roundNumber(value) {
  return Math.round(value * 10) / 10;
}

module.exports = {
  createDistributionRows,
  createDonutState,
  createTrendChartState,
  createTrendInsight,
  createTrendPoints,
  createTrendSegments,
};
