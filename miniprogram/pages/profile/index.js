const { listEntries } = require("../../services/entries");
const { getCustomMoods, getCustomScenes, addCustomMood, addCustomScene, removeCustomMood, removeCustomScene, getSettings, promptUnlock, requestUnlock, requestBiometricUnlock, unlockWithPasscode } = require("../../services/local");
const { mergeCustomMoods, mergeCustomScenes } = require("../../utils/domain");
const { syncTabBar } = require("../../utils/tabBar");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");
const { calculateStreakDays } = require("../../utils/stats");
const { formatDate } = require("../../utils/date");

const LOCAL_DATA_PACKAGE_FILES_KEY = "sixu_local_data_package_files";

Page({
  data: {
    totalEntries: 0,
    activeDays: 0,
    streakDays: 0,
    moodLabel: "",
    sceneLabel: "",
    customMoods: [],
    customScenes: [],
    displayMoodTags: [],
    displaySceneTags: [],
    settings: {},
    backupStateText: "建议备份",
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
  },

  async onShow() {
    syncTabBar(this, 3);
    const unlocked = await promptUnlock(this);
    if (!unlocked) return;
    this.loadProfile();
  },

  async loadProfile() {
    try {
      const entries = await listEntries({ limit: 500 });
      const activeDays = new Set(entries.map((entry) => entry.date)).size;
      const customMoods = getCustomMoods();
      const customScenes = getCustomScenes();
      this.setData({
        totalEntries: entries.length,
        activeDays,
        streakDays: calculateStreakDays(entries, formatDate(new Date())),
        customMoods,
        customScenes,
        displayMoodTags: createDisplayMoodTags(customMoods),
        displaySceneTags: createDisplaySceneTags(customScenes),
        settings: getSettings(),
        backupStateText: getProfileBackupState().text,
      });
    } catch (error) {
      this.setData({
        totalEntries: 0,
        activeDays: 0,
        streakDays: 0,
        customMoods: getCustomMoods(),
        customScenes: getCustomScenes(),
        displayMoodTags: createDisplayMoodTags(getCustomMoods()),
        displaySceneTags: createDisplaySceneTags(getCustomScenes()),
        settings: getSettings(),
        backupStateText: getProfileBackupState().text,
      });
    }
  },

  onMoodInput(event) {
    this.setData({ moodLabel: event.detail.value });
  },

  onSceneInput(event) {
    this.setData({ sceneLabel: event.detail.value });
  },

  openPrivacySettings() {
    wx.navigateTo({ url: "/pages/privacy/index" });
  },

  openMoodModal() {
    showPageModal(this, "addMood", {
      variant: "safe",
      title: "添加情绪",
      copy: "写一个 6 字以内的情绪名称。",
      cancelText: "取消",
      confirmText: "添加",
      showInput: true,
      inputPlaceholder: "例如：期待",
      maxlength: 6,
    });
  },

  openSceneModal() {
    showPageModal(this, "addScene", {
      variant: "safe",
      title: "添加场景",
      copy: "写一个 8 字以内的常用场景。",
      cancelText: "取消",
      confirmText: "添加",
      showInput: true,
      inputPlaceholder: "例如：家庭关系",
      maxlength: 8,
    });
  },

  addMood() {
    const label = this.data.moodLabel.trim();
    this.saveMoodLabel(label, { clearInlineInput: true });
  },

  deleteMood(event) {
    const moods = removeCustomMood(event.currentTarget.dataset.key);
    this.setData({ customMoods: moods, displayMoodTags: createDisplayMoodTags(moods) });
    wx.showToast({ title: "已删除", icon: "success" });
  },

  addScene() {
    const label = this.data.sceneLabel.trim();
    this.saveSceneLabel(label, { clearInlineInput: true });
  },

  saveMoodLabel(label, options) {
    if (!label) {
      wx.showToast({ title: "写一个情绪名称", icon: "none" });
      return;
    }
    try {
      const moods = addCustomMood(label);
      const nextData = { customMoods: moods, displayMoodTags: createDisplayMoodTags(moods) };
      if (options && options.clearInlineInput) {
        nextData.moodLabel = "";
      }
      this.setData(nextData);
      hidePageModal(this);
      wx.showToast({ title: "已添加", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "添加失败", icon: "none" });
    }
  },

  saveSceneLabel(label, options) {
    if (!label) {
      wx.showToast({ title: "写一个场景名称", icon: "none" });
      return;
    }
    try {
      const scenes = addCustomScene(label);
      const nextData = { customScenes: scenes, displaySceneTags: createDisplaySceneTags(scenes) };
      if (options && options.clearInlineInput) {
        nextData.sceneLabel = "";
      }
      this.setData(nextData);
      hidePageModal(this);
      wx.showToast({ title: "已添加", icon: "success" });
    } catch (error) {
      wx.showToast({ title: error.message || "添加失败", icon: "none" });
    }
  },

  deleteScene(event) {
    const scenes = removeCustomScene(event.currentTarget.dataset.key);
    this.setData({ customScenes: scenes, displaySceneTags: createDisplaySceneTags(scenes) });
    wx.showToast({ title: "已删除", icon: "success" });
  },

  unlock() {
    requestUnlock(this);
  },

  unlockWithFingerprint() {
    return requestBiometricUnlock(this);
  },

  forgotPasscode() {
    showForgotPasscode(this);
  },

  openUnlockModal() {
    return showUnlockModal(this);
  },

  onModalInput(event) {
    updatePageModalInput(this, event.detail.value);
  },

  onModalCancel() {
    if (this.data.modalAction === "unlock") {
      resolveUnlockModal(this, false);
    }
    hidePageModal(this);
  },

  async onModalConfirm() {
    const action = this.data.modalAction;
    if (await handlePasscodeRecoveryConfirm(this, action)) return;
    if (action === "unlock") {
      if (unlockWithPasscode(this.data.modalInput)) {
        this.setData({ locked: false });
        resolveUnlockModal(this, true);
        hidePageModal(this);
        wx.showToast({ title: "已解锁", icon: "success" });
        this.loadProfile();
        return;
      }
      showPageModal(this, "unlockFailed", {
        variant: "danger",
        title: "口令不正确",
        copy: "再试一次，或使用系统指纹快捷解锁。",
        cancelText: "取消",
        confirmText: "重新输入",
      });
      return;
    }
    if (action === "unlockFailed") {
      showPageModal(this, "unlock", {
        variant: "safe",
        title: "私叙已锁定",
        copy: "输入口令后继续。",
        cancelText: "取消",
        confirmText: "解锁",
        showInput: true,
        inputPlaceholder: "输入隐私锁口令",
        inputType: "text",
        inputMode: "passcode",
        maxlength: 32,
        showPasscode: true,
      });
      return;
    }
    if (action === "addMood") {
      this.saveMoodLabel(this.data.modalInput.trim());
      return;
    }
    if (action === "addScene") {
      this.saveSceneLabel(this.data.modalInput.trim());
      return;
    }
    hidePageModal(this);
  },
});

function createDisplayMoodTags(customMoods) {
  return mergeCustomMoods(customMoods).map((item, index) => ({
    ...item,
    toneClass: `tone-${index % 5}`,
  }));
}

function createDisplaySceneTags(customScenes) {
  return mergeCustomScenes(customScenes).map((item, index) => ({
    ...item,
    toneClass: `tone-${index % 5}`,
  }));
}

function getProfileBackupState() {
  const files = normalizeBackupFiles(wx.getStorageSync(LOCAL_DATA_PACKAGE_FILES_KEY));
  if (!files.length) {
    return { text: "建议备份" };
  }
  const latest = files[0];
  return {
    text: `最近备份：${formatBackupDate(latest.exportedAt || latest.createdAt)}`,
  };
}

function normalizeBackupFiles(value) {
  return (Array.isArray(value) ? value : [])
    .filter((item) => item && item.fileName)
    .slice()
    .sort((left, right) => Number(right.exportedAt || right.createdAt || 0) - Number(left.exportedAt || left.createdAt || 0));
}

function formatBackupDate(value) {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "刚刚";
  const month = date.getMonth() + 1;
  const day = date.getDate();
  return `${month}月${day}日`;
}
