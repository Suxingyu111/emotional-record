const test = require("node:test");
const assert = require("node:assert/strict");

const {
  MOODS,
  SCENES,
  getMoodByKey,
  getSceneByKey,
  mergeCustomMoods,
  mergeCustomScenes,
  SCENE_TONE_COUNT,
  assignSceneToneClasses,
} = require("../miniprogram/utils/domain");

test("defines the approved mood and scene catalog", () => {
  assert.equal(MOODS.length, 12);
  assert.equal(SCENES.length, 8);
  assert.equal(getMoodByKey("calm").label, "平静");
  assert.equal(getSceneByKey("work_pressure").label, "职场压力");
});

test("marks negative and positive moods with stable scores", () => {
  assert.equal(getMoodByKey("happy").score > 0, true);
  assert.equal(getMoodByKey("anxious").score < 0, true);
  assert.equal(getMoodByKey("numb").score, -2);
});

test("merges valid custom moods and scenes without duplicating built-ins", () => {
  const moods = mergeCustomMoods([
    { key: "calm", label: "重复平静" },
    { key: "custom_soft", label: "柔软" },
  ]);
  const scenes = mergeCustomScenes([
    { key: "daily", label: "重复日常" },
    { key: "custom_commute", label: "通勤路上" },
  ]);

  assert.equal(moods.filter((item) => item.key === "calm").length, 1);
  assert.equal(moods.at(-1).key, "custom_soft");
  assert.equal(moods.some((item) => item.key === "custom_soft" && item.label === "柔软"), true);
  assert.equal(scenes.filter((item) => item.key === "daily").length, 1);
  assert.equal(scenes.at(-1).key, "custom_commute");
  assert.equal(scenes.some((item) => item.key === "custom_commute" && item.label === "通勤路上"), true);
});

test("assigns a broad rotating tone class set to built-in and custom scenes", () => {
  const scenes = assignSceneToneClasses(
    mergeCustomScenes([
      { key: "custom_commute", label: "通勤路上" },
      { key: "custom_family", label: "家里片刻" },
      { key: "custom_friend", label: "朋友聊天" },
      { key: "custom_sleep", label: "睡前" },
      { key: "custom_walk", label: "散步" },
    ]),
    ["study_pressure", "custom_commute"],
  );

  assert.equal(SCENE_TONE_COUNT >= 12, true);
  assert.equal(scenes[0].toneClass, "scene-tone-0");
  assert.equal(scenes[7].toneClass, "scene-tone-7");
  assert.equal(scenes[8].toneClass, "scene-tone-8");
  assert.equal(scenes[12].toneClass, "scene-tone-0");
  assert.equal(scenes.find((item) => item.key === "study_pressure").selected, true);
  assert.equal(scenes.find((item) => item.key === "custom_commute").selected, true);
});
