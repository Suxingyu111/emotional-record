const { MOODS, SCENES, getPhraseForDate, mergeCustomMoods, mergeCustomScenes, assignSceneToneClasses } = require("../../utils/domain");
const { formatDate, getWeekday } = require("../../utils/date");
const { JOURNAL_TEXT_MAX_LENGTH, normalizeJournalText, validateJournalText } = require("../../utils/inputPolicy");
const { checkSensitiveContent } = require("../../utils/safety");
const { syncTabBar } = require("../../utils/tabBar");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");
const { getPrivacyAccepted, acceptPrivacy, getCustomMoods, getCustomScenes, getSettings, addCustomScene, promptUnlock, requestUnlock, requestBiometricUnlock, setLockPasscode, unlockWithPasscode } = require("../../services/local");
const { addEntry, listEntries } = require("../../services/entries");

const LAUNCH_COVER_DURATION = 1200;
const INITIAL_MOOD_CARDS = prepareMoodCards(MOODS);

Page({
  data: {
    today: "",
    weekday: "",
    phrase: "",
    moods: INITIAL_MOOD_CARDS,
    moodPages: buildMoodPages(INITIAL_MOOD_CARDS),
    moodPageIndex: 0,
    scenes: assignSceneToneClasses(SCENES, []),
    recentSceneChips: [],
    selectedMoodKey: "calm",
    selectedSceneKeys: [],
    text: "",
    textLength: 0,
    textMaxLength: JOURNAL_TEXT_MAX_LENGTH,
    saving: false,
    privacyAccepted: false,
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
    toastMessage: "",
    showSaveActions: false,
    showLaunchCover: false,
  },

  onLoad() {
    this.prepareLaunchCover();
    this.refreshToday();
    this.ensurePrivacyAccepted();
    this.refreshCatalogs();
  },

  async onShow() {
    syncTabBar(this, 0);
    this.refreshToday();
    this.refreshCatalogs();
    const unlocked = await this.ensureUnlocked();
    if (unlocked === false) return;
    this.refreshRecentScenes();
  },

  onHide() {
    this.clearSensitiveDataForLock();
  },

  onUnload() {
    if (this.launchCoverTimer) {
      clearTimeout(this.launchCoverTimer);
      this.launchCoverTimer = null;
    }
  },

  prepareLaunchCover() {
    const app = getApp();
    if (!app.globalData) app.globalData = {};
    if (app.globalData.launchCoverShown) return;
    app.globalData.launchCoverShown = true;
    this.setData({ showLaunchCover: true });
    this.launchCoverTimer = setTimeout(() => this.hideLaunchCover(), LAUNCH_COVER_DURATION);
  },

  hideLaunchCover() {
    if (this.launchCoverTimer) {
      clearTimeout(this.launchCoverTimer);
      this.launchCoverTimer = null;
    }
    if (this.data.showLaunchCover) {
      this.setData({ showLaunchCover: false });
    }
  },

  refreshToday() {
    const now = new Date();
    const today = formatDate(now);
    this.setData({
      today,
      weekday: getWeekday(now),
      phrase: getPhraseForDate(today),
    });
  },

  refreshCatalogs() {
    const moods = prepareMoodCards(mergeCustomMoods(getCustomMoods()));
    const selected = this.data.selectedSceneKeys || [];
    const moodPages = buildMoodPages(moods);
    this.setData({
      moods,
      moodPages,
      moodPageIndex: Math.min(this.data.moodPageIndex || 0, Math.max(moodPages.length - 1, 0)),
      scenes: buildSceneChips(selected),
    });
  },

  ensureUnlocked() {
    return promptUnlock(this);
  },

  ensurePrivacyAccepted() {
    if (getPrivacyAccepted()) {
      if (!this.data.privacyAccepted) this.setData({ privacyAccepted: true });
      return;
    }
    const app = getApp();
    acceptPrivacy(app.globalData.privacyVersion);
    this.setData({ privacyAccepted: true });
  },

  selectMood(event) {
    this.setData({
      selectedMoodKey: event.currentTarget.dataset.key,
    });
  },

  onMoodPageChange(event) {
    this.setData({
      moodPageIndex: event.detail.current || 0,
    });
  },

  turnMoodPage(event) {
    const direction = Number(event.currentTarget.dataset.direction) || 0;
    const lastIndex = Math.max((this.data.moodPages || []).length - 1, 0);
    const nextIndex = Math.max(0, Math.min(lastIndex, (this.data.moodPageIndex || 0) + direction));
    this.setData({ moodPageIndex: nextIndex });
  },

  goMoodPage(event) {
    const pageIndex = Number(event.currentTarget.dataset.page);
    if (!Number.isFinite(pageIndex)) return;
    const lastIndex = Math.max((this.data.moodPages || []).length - 1, 0);
    this.setData({
      moodPageIndex: Math.max(0, Math.min(lastIndex, pageIndex)),
    });
  },

  toggleScene(event) {
    const key = event.currentTarget.dataset.key;
    const selected = this.data.selectedSceneKeys.slice();
    const index = selected.indexOf(key);
    if (index >= 0) {
      selected.splice(index, 1);
    } else {
      selected.push(key);
    }
    this.setData({
      selectedSceneKeys: selected,
      scenes: buildSceneChips(selected),
      recentSceneChips: buildRecentSceneChips(this.recentSceneSource || [], selected),
    });
  },

  onInput(event) {
    const text = normalizeJournalText(event.detail.value);
    this.setData({ text, textLength: text.length, showSaveActions: false });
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
    if (action === "setPasscode") {
      try {
        await setLockPasscode(this.data.modalInput);
        hidePageModal(this);
        wx.showToast({ title: "已开启隐私锁", icon: "success" });
        this.saveEntry();
      } catch (error) {
        showPageModal(this, "setPasscode", {
          variant: "danger",
          title: "设置本地口令",
          copy: error.message || "口令至少 6 位，可以使用纯数字。",
          cancelText: "取消",
          confirmText: "完成设置",
          showInput: true,
          inputPlaceholder: "至少 6 位，可用纯数字",
          inputType: "text",
          inputMode: "passcode",
          maxlength: 32,
          showPasscode: true,
        });
      }
      return;
    }
    if (action === "addCustomScene") {
      try {
        addCustomScene(this.data.modalInput);
        const selected = this.data.selectedSceneKeys || [];
        this.setData({
          scenes: buildSceneChips(selected),
          recentSceneChips: buildRecentSceneChips(this.recentSceneSource || [], selected),
        });
        hidePageModal(this);
        wx.showToast({ title: "已添加场景", icon: "success" });
      } catch (error) {
        showPageModal(this, "addCustomScene", {
          variant: "danger",
          title: "添加自定义场景",
          copy: error.message || "请填写 8 个字以内的场景名称。",
          cancelText: "取消",
          confirmText: "添加",
          showInput: true,
          inputPlaceholder: "如 通勤路上",
          inputType: "text",
          maxlength: 8,
        });
      }
      return;
    }
    hidePageModal(this);
  },

  openCustomSceneModal() {
    showPageModal(this, "addCustomScene", {
      variant: "safe",
      title: "添加自定义场景",
      copy: "添加后会出现在记录页和我的页，方便之后快速选择。",
      cancelText: "取消",
      confirmText: "添加",
      showInput: true,
      inputPlaceholder: "如 通勤路上",
      inputType: "text",
      maxlength: 8,
    });
  },

  async saveEntry() {
    this.refreshToday();
    if (!this.data.privacyAccepted) {
      this.ensurePrivacyAccepted();
    }
    const textValidation = validateJournalText(this.data.text);
    if (!textValidation.valid) {
      showPageModal(this, "notice", {
        variant: "danger",
        title: "内容太长",
        copy: textValidation.message,
        single: true,
        confirmText: "知道了",
      });
      return;
    }

    const safety = checkSensitiveContent(textValidation.value);
    if (!safety.safe) {
      showPageModal(this, "sensitive", {
        variant: "danger",
        title: "先暂停一下",
        copy: safety.message,
        cancelText: "返回修改",
        confirmText: "我知道了",
      });
      return;
    }

    const mood = toStoredMood(this.data.moods.find((item) => item.key === this.data.selectedMoodKey));
    if (!mood) {
      wx.showToast({ title: "请选择情绪", icon: "none" });
      return;
    }

    this.setData({ saving: true });
    try {
      await addEntry({
        date: this.data.today,
        mood,
        sceneKeys: this.data.selectedSceneKeys,
        text: textValidation.value,
      });
      this.setData({
        selectedSceneKeys: [],
        scenes: buildSceneChips([]),
        recentSceneChips: buildRecentSceneChips(this.recentSceneSource || [], []),
        text: "",
        textLength: 0,
        toastMessage: "保存好了",
        showSaveActions: true,
      });
      this.refreshRecentScenes();
      clearTimeout(this._toastTimer);
      this._toastTimer = setTimeout(() => {
        this.setData({ toastMessage: "" });
      }, 1800);
    } catch (error) {
      showPageModal(this, "notice", {
        variant: "danger",
        title: "保存失败",
        copy: error.message || "请稍后再试。",
        single: true,
        confirmText: "知道了",
      });
    } finally {
      this.setData({ saving: false });
    }
  },

  clearSensitiveDataForLock() {
    this.setData({
      text: "",
      textLength: 0,
      selectedSceneKeys: [],
      scenes: buildSceneChips([]),
      recentSceneChips: buildRecentSceneChips(this.recentSceneSource || [], []),
      showSaveActions: false,
    });
  },

  startAnotherEntry() {
    this.setData({
      toastMessage: "",
      showSaveActions: false,
      text: "",
      textLength: 0,
      selectedSceneKeys: [],
      scenes: buildSceneChips([]),
      recentSceneChips: buildRecentSceneChips(this.recentSceneSource || [], []),
    });
  },

  viewTodayEntries() {
    this.setData({ showSaveActions: false, toastMessage: "" });
    wx.switchTab({ url: "/pages/calendar/index" });
  },

  async refreshRecentScenes() {
    try {
      const entries = await listEntries({ limit: 30 });
      this.recentSceneSource = entries;
      this.setData({
        recentSceneChips: buildRecentSceneChips(entries, this.data.selectedSceneKeys || []),
      });
    } catch (error) {
      this.recentSceneSource = [];
      this.setData({ recentSceneChips: [] });
    }
  },
});

function prepareMoodCards(moods) {
  return moods.map((item, index) => {
    const score = Number(item.score) || 0;
    return {
      ...item,
      scoreText: score > 0 ? `+${score}` : String(score),
      levelText: getMoodLevelText(score),
      spectrumClass: `spectrum-${index % 6}`,
    };
  });
}

function buildMoodPages(moods) {
  const pages = [];
  for (let index = 0; index < moods.length; index += 6) {
    pages.push({
      key: `mood-page-${pages.length}`,
      items: moods.slice(index, index + 6),
    });
  }
  return pages;
}

function buildSceneChips(selectedSceneKeys) {
  return assignSceneToneClasses(mergeCustomScenes(getCustomScenes()), selectedSceneKeys);
}

function buildRecentSceneChips(entries, selectedSceneKeys) {
  const counts = {};
  (entries || []).forEach((entry) => {
    (entry.sceneKeys || []).forEach((sceneKey) => {
      if (!sceneKey) return;
      counts[sceneKey] = (counts[sceneKey] || 0) + 1;
    });
  });
  const catalog = mergeCustomScenes(getCustomScenes());
  const byKey = {};
  catalog.forEach((scene) => {
    byKey[scene.key] = scene;
  });
  const recentScenes = Object.keys(counts)
    .sort((left, right) => counts[right] - counts[left] || left.localeCompare(right))
    .slice(0, 4)
    .map((key) => ({
      ...(byKey[key] || { key, label: key }),
      count: counts[key],
    }));
  return assignSceneToneClasses(recentScenes, selectedSceneKeys || []);
}

function getMoodLevelText(score) {
  if (score >= 3) return "明亮";
  if (score >= 1) return "舒展";
  if (score === 0) return "中性";
  if (score <= -3) return "沉潜";
  return "低伏";
}

function toStoredMood(mood) {
  if (!mood) return null;
  const stored = {
    key: mood.key,
    label: mood.label,
    score: mood.score,
    tone: mood.tone,
    color: mood.color,
  };
  if (mood.custom) {
    stored.custom = true;
  }
  return stored;
}
