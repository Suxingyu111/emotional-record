function pad(value) {
  return String(value).padStart(2, "0");
}

function formatDate(date) {
  const target = date || new Date();
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

function formatMonth(date) {
  const target = date || new Date();
  return `${target.getFullYear()}-${pad(target.getMonth() + 1)}`;
}

function getWeekday(date) {
  return ["周日", "周一", "周二", "周三", "周四", "周五", "周六"][(date || new Date()).getDay()];
}

function formatTime(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function normalizeDateTime(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value === "number") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value === "string") {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
  }
  if (typeof value.toDate === "function") {
    const date = value.toDate();
    return date instanceof Date && !Number.isNaN(date.getTime()) ? date : null;
  }
  return null;
}

function formatEntryTime(entry) {
  const source = entry && (entry.clientCreatedAt || entry.createdAt || entry.updatedAt);
  const date = normalizeDateTime(source);
  return date ? formatTime(date) : ((entry && entry.date) || "");
}

function getMonthDays(year, month) {
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const offset = first.getDay();
  const result = [];

  for (let index = 0; index < offset; index += 1) {
    result.push({ key: `empty-${index}`, empty: true });
  }

  for (let day = 1; day <= days; day += 1) {
    const date = `${year}-${pad(month)}-${pad(day)}`;
    result.push({ key: date, date, day, empty: false });
  }

  return result;
}

module.exports = {
  formatDate,
  formatMonth,
  formatEntryTime,
  getWeekday,
  getMonthDays,
};
