function createReviewPeriodState(period, anchor) {
  const normalizedPeriod = period === "week" || period === "quarter" ? period : "month";
  const anchorDate = parseAnchorDate(anchor);
  const range = getPeriodRange(normalizedPeriod, anchorDate);
  const previousRange = getPreviousPeriodRange(normalizedPeriod, range.startDate);
  return {
    period: normalizedPeriod,
    periodAnchor: formatDate(anchorDate),
    periodTitle: formatPeriodTitle(normalizedPeriod, range),
    periodSubtitle: formatPeriodSubtitle(normalizedPeriod, range),
    previousPeriodLabel: formatPreviousPeriodLabel(normalizedPeriod),
    nextPeriodLabel: formatNextPeriodLabel(normalizedPeriod),
    comparisonLabel: formatComparisonLabel(normalizedPeriod),
    range: {
      start: formatDate(range.startDate),
      end: formatDate(range.endDate),
    },
    previousRange: {
      start: formatDate(previousRange.startDate),
      end: formatDate(previousRange.endDate),
    },
  };
}

function shiftReviewPeriod(period, anchor, offset) {
  const anchorDate = parseAnchorDate(anchor);
  const safeOffset = Number(offset || 0);
  if (period === "week") {
    anchorDate.setDate(anchorDate.getDate() + safeOffset * 7);
  } else if (period === "quarter") {
    shiftMonth(anchorDate, safeOffset * 3);
  } else {
    shiftMonth(anchorDate, safeOffset);
  }
  return formatDate(anchorDate);
}

function filterEntriesByRange(entries, range) {
  if (!range) return [];
  return (entries || []).filter((entry) => {
    return entry.date >= range.start && entry.date <= range.end;
  });
}

function getPeriodRange(period, anchorDate) {
  if (period === "week") {
    return getWeekRange(anchorDate);
  }
  if (period === "quarter") {
    return getQuarterRange(anchorDate);
  }
  return getMonthRange(anchorDate);
}

function getPreviousPeriodRange(period, startDate) {
  const anchor = cloneDate(startDate);
  if (period === "week") {
    anchor.setDate(anchor.getDate() - 7);
  } else if (period === "quarter") {
    anchor.setMonth(anchor.getMonth() - 3);
  } else {
    anchor.setMonth(anchor.getMonth() - 1);
  }
  return getPeriodRange(period, anchor);
}

function getWeekRange(anchorDate) {
  const startDate = cloneDate(anchorDate);
  const day = startDate.getDay();
  const mondayOffset = day === 0 ? -6 : 1 - day;
  startDate.setDate(startDate.getDate() + mondayOffset);
  const endDate = cloneDate(startDate);
  endDate.setDate(startDate.getDate() + 6);
  return { startDate, endDate };
}

function getMonthRange(anchorDate) {
  const startDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
  const endDate = new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 0);
  return { startDate, endDate };
}

function getQuarterRange(anchorDate) {
  const quarterStartMonth = Math.floor(anchorDate.getMonth() / 3) * 3;
  const startDate = new Date(anchorDate.getFullYear(), quarterStartMonth, 1);
  const endDate = new Date(anchorDate.getFullYear(), quarterStartMonth + 3, 0);
  return { startDate, endDate };
}

function formatPeriodTitle(period, range) {
  const start = range.startDate;
  const end = range.endDate;
  if (period === "week") {
    if (start.getFullYear() === end.getFullYear() && start.getMonth() === end.getMonth()) {
      return `${start.getFullYear()}年${start.getMonth() + 1}月${start.getDate()}日-${end.getDate()}日`;
    }
    return `${formatShortDate(start)}-${formatShortDate(end)}`;
  }
  if (period === "quarter") {
    return `${start.getFullYear()}年${start.getMonth() + 1}月-${end.getMonth() + 1}月`;
  }
  return `${start.getFullYear()}年${start.getMonth() + 1}月`;
}

function formatPeriodSubtitle(period, range) {
  if (period === "week") return "本周范围";
  if (period === "quarter") {
    return `第 ${Math.floor(range.startDate.getMonth() / 3) + 1} 季度`;
  }
  return "月度复盘";
}

function formatPreviousPeriodLabel(period) {
  if (period === "week") return "上一周";
  if (period === "quarter") return "上一季度";
  return "上个月";
}

function formatNextPeriodLabel(period) {
  if (period === "week") return "下一周";
  if (period === "quarter") return "下一季度";
  return "下个月";
}

function formatComparisonLabel(period) {
  if (period === "week") return "较上周";
  if (period === "quarter") return "较上季";
  return "较上月";
}

function formatDeltaText(value) {
  const number = Number(value || 0);
  return number > 0 ? `+${number}` : String(number);
}

function formatShortDate(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}

function parseAnchorDate(anchor) {
  if (anchor instanceof Date) return cloneDate(anchor);
  if (typeof anchor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
    const [year, month, day] = anchor.split("-").map(Number);
    return new Date(year, month - 1, day);
  }
  return new Date();
}

function cloneDate(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function shiftMonth(date, offset) {
  const originalDay = date.getDate();
  const targetMonthIndex = date.getMonth() + offset;
  const targetYear = date.getFullYear() + Math.floor(targetMonthIndex / 12);
  const targetMonth = ((targetMonthIndex % 12) + 12) % 12;
  const safeDay = Math.min(originalDay, daysInMonth(targetYear, targetMonth));
  date.setFullYear(targetYear, targetMonth, safeDay);
}

function daysInMonth(year, month) {
  return new Date(year, month + 1, 0).getDate();
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

module.exports = {
  createReviewPeriodState,
  filterEntriesByRange,
  formatDeltaText,
  shiftReviewPeriod,
};
