const { listEntries, updateEntry } = require("../../services/entries");
const { getCustomScenes, promptUnlock, requestUnlock, requestBiometricUnlock, unlockWithPasscode } = require("../../services/local");
const { MOODS, mergeCustomScenes, assignSceneToneClasses } = require("../../utils/domain");
const { JOURNAL_TEXT_MAX_LENGTH, normalizeJournalText, validateJournalText } = require("../../utils/inputPolicy");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");

Page({
  data: {
    entryId: "",
    entry: null,
    moods: MOODS,
    scenes: [],
    selectedMoodKey: "",
    selectedSceneKeys: [],
    text: "",
    textLength: 0,
    textMaxLength: JOURNAL_TEXT_MAX_LENGTH,
    saving: false,
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
  },

  async onLoad(options) {
    this.setData({ entryId: options && options.id ? decodeURIComponent(options.id) : "" });
  },

  async onShow() {
    const unlocked = await promptUnlock(this);
    if (!unlocked) return;
    this.loadEntry();
  },

  onHide() {
    this.clearReturnTimer();
    this.clearSensitiveDataForLock();
  },

  onUnload() {
    this.clearReturnTimer();
  },

  async loadEntry() {
    try {
      const entries = await listEntries({ limit: 0 });
      const entry = entries.find((item) => item._id === this.data.entryId);
      if (!entry) {
        wx.showToast({ title: "记录不存在", icon: "none" });
        return;
      }
      const selectedSceneKeys = entry.sceneKeys || [];
      this.setData({
        entry,
        selectedMoodKey: entry.moodKey,
        selectedSceneKeys,
        scenes: buildSceneChips(selectedSceneKeys),
        text: entry.plainText || "",
        textLength: String(entry.plainText || "").length,
      });
    } catch (error) {
      wx.showToast({ title: "读取记录失败", icon: "none" });
    }
  },

  selectMood(event) {
    this.setData({ selectedMoodKey: event.currentTarget.dataset.key });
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
    });
  },

  onInput(event) {
    const text = normalizeJournalText(event.detail.value);
    this.setData({ text, textLength: text.length });
  },

  async saveEntry() {
    const textResult = validateJournalText(this.data.text);
    if (!textResult.valid) {
      wx.showToast({ title: textResult.message, icon: "none" });
      return;
    }
    const mood = MOODS.find((item) => item.key === this.data.selectedMoodKey) || MOODS[0];
    this.setData({ saving: true });
    try {
      await updateEntry(this.data.entryId, {
        mood,
        sceneKeys: this.data.selectedSceneKeys,
        text: textResult.value,
      });
      wx.showToast({ title: "已保存修改", icon: "success" });
      this.scheduleReturnAfterSave();
    } catch (error) {
      wx.showToast({ title: error.message || "保存失败", icon: "none" });
    } finally {
      this.setData({ saving: false });
    }
  },

  cancelEdit() {
    this.clearReturnTimer();
    wx.navigateBack({ delta: 1 });
  },

  scheduleReturnAfterSave() {
    this.clearReturnTimer();
    this.returnTimer = setTimeout(() => {
      this.returnTimer = null;
      if (!isCurrentRecordEditPage()) return;
      const pages = getCurrentPages();
      if (pages.length > 1) {
        wx.navigateBack({
          delta: 1,
          fail() {
            wx.switchTab({ url: "/pages/calendar/index" });
          },
        });
        return;
      }
      wx.switchTab({ url: "/pages/calendar/index" });
    }, 350);
  },

  clearReturnTimer() {
    if (!this.returnTimer) return;
    clearTimeout(this.returnTimer);
    this.returnTimer = null;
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
        this.loadEntry();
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
      showUnlockModal(this);
      return;
    }
    hidePageModal(this);
  },

  clearSensitiveDataForLock() {
    this.setData({
      entry: null,
      text: "",
      textLength: 0,
      selectedSceneKeys: [],
      scenes: [],
    });
  },
});

function buildSceneChips(selectedSceneKeys) {
  return assignSceneToneClasses(mergeCustomScenes(getCustomScenes()), selectedSceneKeys || []);
}

function isCurrentRecordEditPage() {
  const pages = getCurrentPages();
  const currentPage = pages[pages.length - 1];
  return Boolean(currentPage && currentPage.route === "pages/record-edit/index");
}
