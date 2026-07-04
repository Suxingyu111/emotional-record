const { getMonthDays, formatMonth, formatDate, formatEntryTime } = require("../../utils/date");
const { syncTabBar } = require("../../utils/tabBar");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");
const { mergeCustomScenes } = require("../../utils/domain");
const { listEntries, softDeleteEntry } = require("../../services/entries");
const { getCustomScenes, promptUnlock, requestUnlock, requestBiometricUnlock, unlockWithPasscode } = require("../../services/local");

Page({
  data: {
    month: "",
    monthDisplay: "",
    monthPickerValue: "",
    monthPickerStart: "1970-01-01",
    monthPickerEnd: "2100-12-31",
    monthRecordCount: 0,
    weekdays: ["日", "一", "二", "三", "四", "五", "六"],
    days: [],
    entries: [],
    selectedEntries: [],
    selectedDate: "",
    selectedDateLabel: "",
    selectedWeekdayLabel: "",
    filterOptions: [
      { key: "all", label: "全部" },
      { key: "text", label: "有文字" },
    ],
    activeFilterKey: "all",
    loading: false,
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
    pendingDeleteId: "",
  },

  async onShow() {
    syncTabBar(this, 1);
    const unlocked = await promptUnlock(this);
    if (!unlocked) return;
    const now = this.data.month ? parseMonth(this.data.month) : new Date();
    const selectedDate = this.data.selectedDate || formatDate(now);
    this.setData({
      month: formatMonth(now),
      monthDisplay: formatMonthLabel(now),
      monthPickerValue: formatMonthPickerValue(now),
      selectedDate,
      selectedDateLabel: formatShortDateLabel(selectedDate),
      selectedWeekdayLabel: formatSelectedWeekdayLabel(selectedDate),
    });
    this.loadEntries();
  },

  onHide() {
    this.clearSensitiveDataForLock();
  },

  async loadEntries() {
    this.setData({ loading: true });
    try {
      const sceneCatalog = mergeCustomScenes(getCustomScenes());
      const entries = (await listEntries({ limit: 1000 })).map((entry) => decorateEntry(entry, sceneCatalog));
      const filteredEntries = this.filterEntriesByActiveFilter(entries);
      const monthEntries = this.filterEntriesForMonth(filteredEntries, this.data.month);
      this.setData({
        entries,
        filterOptions: buildFilterOptions(entries, sceneCatalog),
        monthRecordCount: monthEntries.length,
        selectedEntries: this.filterEntriesForDate(filteredEntries, this.data.selectedDate),
        days: this.buildCalendar(filteredEntries),
      });
    } catch (error) {
      wx.showToast({ title: "读取记录失败", icon: "none" });
    } finally {
      this.setData({ loading: false });
    }
  },

  buildCalendar(entries) {
    const [year, month] = this.data.month.split("-").map(Number);
    const dayMetaMap = {};
    entries.forEach((entry) => {
      if (!dayMetaMap[entry.date]) {
        dayMetaMap[entry.date] = {
          color: entry.moodColor || "#B9A89A",
          count: 0,
        };
      }
      dayMetaMap[entry.date].count += 1;
    });
    return getMonthDays(year, month).map((day) => ({
      ...day,
      color: day.date && dayMetaMap[day.date] ? dayMetaMap[day.date].color : "",
      entryCount: day.date && dayMetaMap[day.date] ? dayMetaMap[day.date].count : 0,
      hasEntry: Boolean(day.date && dayMetaMap[day.date]),
      selected: day.date === this.data.selectedDate,
    }));
  },

  selectDate(event) {
    const date = event.currentTarget.dataset.date;
    if (!date) return;
    this.setData({ selectedDate: date }, () => {
      const filteredEntries = this.filterEntriesByActiveFilter(this.data.entries);
      this.setData({
        selectedDateLabel: formatShortDateLabel(date),
        selectedWeekdayLabel: formatSelectedWeekdayLabel(date),
        days: this.buildCalendar(filteredEntries),
        selectedEntries: this.filterEntriesForDate(filteredEntries, date),
      });
    });
  },

  changeFilter(event) {
    const key = event.currentTarget.dataset.filter || "all";
    const filteredEntries = this.filterEntriesByActiveFilter(this.data.entries, key);
    const monthEntries = this.filterEntriesForMonth(filteredEntries, this.data.month);
    this.setData({
      activeFilterKey: key,
      monthRecordCount: monthEntries.length,
      selectedEntries: this.filterEntriesForDate(filteredEntries, this.data.selectedDate),
      days: this.buildCalendar(filteredEntries),
    });
  },

  changeMonth(event) {
    const offset = Number(event.currentTarget.dataset.offset || 0);
    const current = parseMonth(this.data.month);
    const target = new Date(current.getFullYear(), current.getMonth() + offset, 1);
    this.applyMonth(target);
  },

  changeMonthByPicker(event) {
    const target = parseMonthPickerValue(event.detail.value);
    this.applyMonth(target);
  },

  applyMonth(target) {
    const selectedDate = formatDate(target);
    this.setData({
      month: formatMonth(target),
      monthDisplay: formatMonthLabel(target),
      monthPickerValue: formatMonthPickerValue(target),
      selectedDate,
      selectedDateLabel: formatShortDateLabel(selectedDate),
      selectedWeekdayLabel: formatSelectedWeekdayLabel(selectedDate),
      selectedEntries: [],
    }, () => this.loadEntries());
  },

  filterEntriesForDate(entries, date) {
    return (entries || []).filter((entry) => entry.date === date);
  },

  filterEntriesForMonth(entries, month) {
    return (entries || []).filter((entry) => String(entry.date || "").startsWith(month));
  },

  filterEntriesByActiveFilter(entries, filterKey) {
    const key = filterKey || this.data.activeFilterKey || "all";
    if (key === "text") return (entries || []).filter((entry) => Boolean(entry.plainText));
    if (key.startsWith("mood:")) {
      const moodKey = key.slice(5);
      return (entries || []).filter((entry) => entry.moodKey === moodKey);
    }
    if (key.startsWith("scene:")) {
      const sceneKey = key.slice(6);
      return (entries || []).filter((entry) => (entry.sceneKeys || []).indexOf(sceneKey) >= 0);
    }
    return entries || [];
  },

  deleteEntry(event) {
    const id = event.currentTarget.dataset.id;
    this.setData({ pendingDeleteId: id });
    showPageModal(this, "deleteEntry", {
      variant: "danger",
      title: "删除这条记录？",
      copy: "删除后这条记录不会再出现在日历和复盘中。",
      cancelText: "取消",
      confirmText: "确认删除",
      confirmType: "danger",
    });
  },

  editEntry(event) {
    const id = event.currentTarget.dataset.id;
    if (!id) return;
    wx.navigateTo({ url: `/pages/record-edit/index?id=${encodeURIComponent(id)}` });
  },

  goRecord() {
    wx.switchTab({ url: "/pages/record/index" });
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
    if (action === "deleteEntry") {
      const id = this.data.pendingDeleteId;
      hidePageModal(this);
      if (id) {
        await softDeleteEntry(id);
        this.setData({ pendingDeleteId: "" });
        this.loadEntries();
      }
      return;
    }
    if (action === "unlock") {
      if (unlockWithPasscode(this.data.modalInput)) {
        this.setData({ locked: false });
        resolveUnlockModal(this, true);
        hidePageModal(this);
        wx.showToast({ title: "已解锁", icon: "success" });
        this.loadEntries();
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
    hidePageModal(this);
  },

  clearSensitiveDataForLock() {
    this.setData({
      entries: [],
      selectedEntries: [],
      days: [],
      monthRecordCount: 0,
      pendingDeleteId: "",
    });
  },
});

function parseMonth(value) {
  const parts = String(value || formatMonth(new Date())).split("-").map(Number);
  const year = Number.isFinite(parts[0]) ? parts[0] : new Date().getFullYear();
  const month = Number.isFinite(parts[1]) ? parts[1] : new Date().getMonth() + 1;
  return new Date(year, month - 1, 1);
}

function formatMonthLabel(date) {
  return `${date.getFullYear()}年${date.getMonth() + 1}月`;
}

function formatMonthPickerValue(date) {
  return `${formatMonth(date)}-01`;
}

function formatShortDateLabel(value) {
  const parts = String(value || "").split("-").map(Number);
  if (parts.length < 3 || !Number.isFinite(parts[1]) || !Number.isFinite(parts[2])) {
    return "";
  }
  return `${parts[1]}月${parts[2]}日`;
}

function buildFilterOptions(entries, sceneCatalog) {
  const options = [
    { key: "all", label: "全部" },
    { key: "text", label: "有文字" },
  ];
  const moodSeen = {};
  const sceneSeen = {};
  (entries || []).forEach((entry) => {
    if (entry.moodKey && !moodSeen[entry.moodKey]) {
      moodSeen[entry.moodKey] = true;
      options.push({ key: `mood:${entry.moodKey}`, label: entry.moodLabel || entry.moodKey });
    }
    (entry.sceneKeys || []).forEach((sceneKey) => {
      if (sceneSeen[sceneKey]) return;
      sceneSeen[sceneKey] = true;
      const scene = (sceneCatalog || []).find((item) => item.key === sceneKey);
      options.push({ key: `scene:${sceneKey}`, label: scene ? scene.label : sceneKey });
    });
  });
  return options.slice(0, 12);
}

function formatSelectedWeekdayLabel(value) {
  const parts = String(value || "").split("-").map(Number);
  if (parts.length < 3 || !Number.isFinite(parts[0]) || !Number.isFinite(parts[1]) || !Number.isFinite(parts[2])) {
    return "";
  }
  return `${parts[0]}年 · ${["周日", "周一", "周二", "周三", "周四", "周五", "周六"][new Date(parts[0], parts[1] - 1, parts[2]).getDay()]}`;
}

function parseMonthPickerValue(value) {
  const parts = String(value || "").split("-").map(Number);
  const year = Number.isFinite(parts[0]) ? parts[0] : new Date().getFullYear();
  const month = Number.isFinite(parts[1]) ? parts[1] : new Date().getMonth() + 1;
  return new Date(year, month - 1, 1);
}

function decorateEntry(entry, sceneCatalog) {
  const sceneLabels = (entry.sceneKeys || [])
    .map((key) => sceneCatalog.find((scene) => scene.key === key))
    .filter(Boolean)
    .map((scene) => scene.label)
    .slice(0, 3);
  const moreSceneCount = Math.max((entry.sceneKeys || []).length - sceneLabels.length, 0);
  return {
    ...entry,
    displayTime: formatEntryTime(entry),
    sceneLabels,
    moreSceneCount,
  };
}
