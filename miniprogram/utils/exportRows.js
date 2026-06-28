function splitTextLines(text, maxCharsPerLine) {
  const value = String(text || "这次没有写文字").trim() || "这次没有写文字";
  const size = Math.max(1, Number(maxCharsPerLine || 18));
  const lines = [];
  for (let index = 0; index < value.length; index += size) {
    lines.push(value.slice(index, index + size));
  }
  return lines;
}

function buildExportRows(entries, options) {
  const maxCharsPerLine = options && options.maxCharsPerLine ? options.maxCharsPerLine : 24;
  return (entries || []).map((entry) => ({
    id: entry._id,
    date: entry.date || "",
    moodLabel: entry.moodLabel || "未标注",
    moodColor: entry.moodColor || "#A8B8C8",
    textLines: splitTextLines(entry.plainText, maxCharsPerLine),
  }));
}

module.exports = {
  buildExportRows,
  splitTextLines,
};
