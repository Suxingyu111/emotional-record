const MOODS = [
  { key: "happy", label: "开心", score: 3, tone: "warm", color: "#FFD66B" },
  { key: "relaxed", label: "松弛", score: 2, tone: "light", color: "#8FD0B1" },
  { key: "calm", label: "平静", score: 1, tone: "light", color: "#A7C96E" },
  { key: "tired", label: "疲惫", score: -2, tone: "low", color: "#9CC8E8" },
  { key: "anxious", label: "焦虑", score: -2, tone: "low", color: "#FFB36B" },
  { key: "wronged", label: "委屈", score: -2, tone: "low", color: "#F7B7B2" },
  { key: "irritable", label: "烦躁", score: -2, tone: "low", color: "#FF9A7A" },
  { key: "lost", label: "失落", score: -2, tone: "low", color: "#9BC4E8" },
  { key: "lonely", label: "孤独", score: -2, tone: "low", color: "#A8BBD4" },
  { key: "numb", label: "麻木", score: -2, tone: "low", color: "#D9CFC7" },
  { key: "expecting", label: "期待", score: 2, tone: "light", color: "#8EDCC8" },
  { key: "pressed", label: "压抑", score: -3, tone: "deep", color: "#8FA4BC" },
];

const SCENES = [
  { key: "work_pressure", label: "职场压力" },
  { key: "study_pressure", label: "学业压力" },
  { key: "relationship_conflict", label: "人际矛盾" },
  { key: "alone_relax", label: "独处放空" },
  { key: "intimacy", label: "亲密关系" },
  { key: "daydreaming", label: "独处发呆" },
  { key: "body_discomfort", label: "身体不适" },
  { key: "daily", label: "日常小事" },
];

const SCENE_TONE_COUNT = 12;

const PHRASES = [
  "今天能被安放下来，就已经很好。",
  "慢一点也没关系，感受本来就需要时间。",
  "把情绪放在这里，不必立刻解释它。",
  "你可以只是记录，不急着变好。",
  "今天辛苦了，先给自己一点安静。",
  "情绪没有好坏之分，它只是此刻真实的你。",
];

function findByKey(list, key) {
  return list.find((item) => item.key === key) || null;
}

function getMoodByKey(key) {
  return findByKey(MOODS, key);
}

function getSceneByKey(key) {
  return findByKey(SCENES, key);
}

function getPhraseForDate(dateString) {
  const seed = String(dateString || new Date().toISOString().slice(0, 10))
    .split("")
    .reduce((sum, char) => sum + char.charCodeAt(0), 0);
  return PHRASES[seed % PHRASES.length];
}

function mergeCustomMoods(customMoods) {
  return mergeByKey(MOODS, customMoods, (item) => ({
    key: sanitizeKey(item.key || item.label),
    label: String(item.label || "").slice(0, 6),
    score: Number.isFinite(Number(item.score)) ? Number(item.score) : 0,
    tone: item.tone || "custom",
    color: item.color || "#D9CFC7",
    custom: true,
  }));
}

function mergeCustomScenes(customScenes) {
  return mergeByKey(SCENES, customScenes, (item) => ({
    key: sanitizeKey(item.key || item.label),
    label: String(item.label || "").slice(0, 8),
    custom: true,
  }));
}

function assignSceneToneClasses(scenes, selectedSceneKeys) {
  const selected = new Set(selectedSceneKeys || []);
  return (scenes || []).map((item, index) => ({
    ...item,
    selected: selected.has(item.key),
    toneClass: `scene-tone-${index % SCENE_TONE_COUNT}`,
  }));
}

function mergeByKey(base, customItems, normalize) {
  const used = new Set(base.map((item) => item.key));
  const result = base.slice();
  (customItems || []).forEach((item) => {
    const normalized = normalize(item || {});
    if (!normalized.key || !normalized.label || used.has(normalized.key)) return;
    used.add(normalized.key);
    result.push(normalized);
  });
  return result;
}

function sanitizeKey(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\u4e00-\u9fa5-]/g, "_")
    .slice(0, 32);
}

module.exports = {
  MOODS,
  SCENES,
  SCENE_TONE_COUNT,
  PHRASES,
  getMoodByKey,
  getSceneByKey,
  getPhraseForDate,
  mergeCustomMoods,
  mergeCustomScenes,
  assignSceneToneClasses,
};
