const { listEntries } = require("../../services/entries");
const { promptUnlock, requestUnlock, requestBiometricUnlock, unlockWithPasscode } = require("../../services/local");
const { syncTabBar } = require("../../utils/tabBar");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");
const { aggregateEntries, createCombinationInsights, createYearPixelGrid } = require("../../utils/stats");
const { getMoodByKey, getSceneByKey } = require("../../utils/domain");
const { createDistributionRows, createDonutState, createTrendChartState, createTrendInsight } = require("../../utils/reviewCharts");
const { createReviewPeriodState, filterEntriesByRange, formatDeltaText, shiftReviewPeriod } = require("../../utils/reviewPeriod");

const initialPeriodState = createReviewPeriodState("month", new Date());

Page({
  data: {
    period: initialPeriodState.period,
    periodAnchor: initialPeriodState.periodAnchor,
    periodTitle: initialPeriodState.periodTitle,
    periodSubtitle: initialPeriodState.periodSubtitle,
    previousPeriodLabel: initialPeriodState.previousPeriodLabel,
    nextPeriodLabel: initialPeriodState.nextPeriodLabel,
    comparisonLabel: initialPeriodState.comparisonLabel,
    stats: {
      recordCount: 0,
      activeDays: 0,
      volatilityCount: 0,
      moodDistribution: {},
      sceneDistribution: {},
      moodLabels: {},
      sceneLabels: {},
      trend: [],
    },
    moodRows: [],
    sceneRows: [],
    trendPoints: [],
    trendSegments: [],
    trendChartWidthRpx: 620,
    trendAxis: {
      lowLabel: "0",
      midLabel: "5",
      highLabel: "10",
      lowY: 62,
      midY: 173,
      highY: 284,
    },
    metricDeltas: {
      recordCount: "0",
      activeDays: "0",
      volatilityCount: "0",
    },
    metricDeltaTones: {
      recordCount: "is-neutral",
      activeDays: "is-neutral",
      volatilityCount: "is-neutral",
    },
    trendInsight: "",
    comboInsights: [],
    yearPixels: [],
    currentYear: new Date().getFullYear(),
    donutGradient: "conic-gradient(#E6DED3 0deg 360deg)",
    donutTopLabel: "还没有",
    donutTopPercent: "0%",
    loading: false,
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
  },

  async onShow() {
    syncTabBar(this, 2);
    const unlocked = await promptUnlock(this);
    if (!unlocked) return;
    this.loadReview();
  },

  onHide() {
    this.clearSensitiveDataForLock();
  },

  switchPeriod(event) {
    const period = event.currentTarget.dataset.period;
    const anchor = this.data.periodAnchor || formatDate(new Date());
    const periodState = createReviewPeriodState(period, anchor);
    this.setData(periodState, () => this.loadReview());
  },

  shiftPeriod(event) {
    const offset = Number(event.currentTarget.dataset.offset || 0);
    const anchor = shiftReviewPeriod(this.data.period, this.data.periodAnchor || formatDate(new Date()), offset);
    const periodState = createReviewPeriodState(this.data.period, anchor);
    this.setData(periodState, () => this.loadReview());
  },

  async loadReview() {
    this.setData({ loading: true });
    try {
      const entries = await listEntries({ limit: 1000 });
      const periodState = createReviewPeriodState(this.data.period, this.data.periodAnchor || formatDate(new Date()));
      const stats = aggregateEntries(filterEntriesByRange(entries, periodState.range));
      const previousStats = aggregateEntries(filterEntriesByRange(entries, periodState.previousRange));
      this.applyStats(stats, previousStats, periodState, entries);
    } catch (error) {
      const periodState = createReviewPeriodState(this.data.period, this.data.periodAnchor || formatDate(new Date()));
      this.applyStats(aggregateEntries([]), aggregateEntries([]), periodState);
    } finally {
      this.setData({ loading: false });
    }
  },

  applyStats(stats, previousStats, periodState, entries) {
    const safeStats = stats || aggregateEntries([]);
    const safePreviousStats = previousStats || aggregateEntries([]);
    const safePeriodState = periodState || createReviewPeriodState(this.data.period, this.data.periodAnchor || formatDate(new Date()));
    const moodRows = createDistributionRows(safeStats.moodDistribution, resolveMoodLabels(safeStats.moodLabels, safeStats.moodDistribution), { maxRows: 5 });
    const sceneRows = createDistributionRows(safeStats.sceneDistribution, resolveSceneLabels(safeStats.sceneLabels, safeStats.sceneDistribution), { maxRows: 6, colorOffset: 1 });
    const donutState = createDonutState(moodRows);
    const trendChart = createTrendChartState(safeStats.trend);
    this.setData(Object.assign({}, safePeriodState, {
      stats: safeStats,
      moodRows,
      sceneRows,
      trendPoints: trendChart.points,
      trendSegments: trendChart.segments,
      trendChartWidthRpx: trendChart.widthRpx,
      trendAxis: trendChart.axis,
      metricDeltas: createMetricDeltas(safeStats, safePreviousStats),
      metricDeltaTones: createMetricDeltaTones(safeStats, safePreviousStats),
      trendInsight: createTrendInsight(safeStats.trend, safeStats.volatilityCount),
      comboInsights: createCombinationInsights(entries || [], { maxRows: 3 }),
      yearPixels: createYearPixelGrid(entries || [], new Date().getFullYear()),
      currentYear: new Date().getFullYear(),
      donutGradient: donutState.gradient,
      donutTopLabel: donutState.topLabel,
      donutTopPercent: donutState.topPercentText,
    }));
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
        this.loadReview();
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
    this.applyStats(aggregateEntries([]), aggregateEntries([]), null, []);
  },
});

function resolveMoodLabels(labels, distribution) {
  const result = {};
  Object.keys(distribution || labels || {}).forEach((key) => {
    const mood = getMoodByKey(key);
    result[key] = (mood && mood.label) || labels && labels[key] || key;
  });
  return result;
}

function resolveSceneLabels(labels, distribution) {
  const result = {};
  Object.keys(distribution || labels || {}).forEach((key) => {
    const scene = getSceneByKey(key);
    result[key] = scene ? scene.label : labels && labels[key] || key;
  });
  return result;
}

function createMetricDeltas(stats, previousStats) {
  return {
    recordCount: formatDeltaText(Number(stats.recordCount || 0) - Number(previousStats.recordCount || 0)),
    activeDays: formatDeltaText(Number(stats.activeDays || 0) - Number(previousStats.activeDays || 0)),
    volatilityCount: formatDeltaText(Number(stats.volatilityCount || 0) - Number(previousStats.volatilityCount || 0)),
  };
}

function createMetricDeltaTones(stats, previousStats) {
  return {
    recordCount: toDeltaTone(Number(stats.recordCount || 0) - Number(previousStats.recordCount || 0)),
    activeDays: toDeltaTone(Number(stats.activeDays || 0) - Number(previousStats.activeDays || 0)),
    volatilityCount: toDeltaTone(Number(stats.volatilityCount || 0) - Number(previousStats.volatilityCount || 0)),
  };
}

function toDeltaTone(value) {
  if (value > 0) return "is-positive";
  if (value < 0) return "is-negative";
  return "is-neutral";
}

function formatDate(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}
