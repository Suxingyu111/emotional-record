const { clearAllEntries } = require("../services/entries");
const {
  canResetPasscodeWithCurrentSecret,
  clearLocalPrivateData,
  getSettings,
  resetLockPasscodeWithCurrentSecret,
  verifyBiometricForPasscodeReset,
} = require("../services/local");
const { hidePageModal, showPageModal } = require("./sixuModal");

function showForgotPasscode(page) {
  showPageModal(page, "forgotPasscode", {
    variant: "review",
    title: "忘记口令？",
    copy: "如果当前会话仍可用指纹打开，可以验证后重设新口令；否则只能清空本机数据重新开始。",
    cancelText: "取消",
    confirmText: "验证指纹",
  });
}

async function handlePasscodeRecoveryConfirm(page, action) {
  if (action === "forgotPasscode") {
    if (!getSettings().biometricEnabled) {
      showRecoveryUnavailable(page, "还没有开启指纹快捷解锁。为了保护本机记录，无法通过指纹重设口令。");
      return true;
    }
    const verified = await verifyBiometricForPasscodeReset();
    if (verified && canResetPasscodeWithCurrentSecret()) {
      showPageModal(page, "resetForgottenPasscode", {
        variant: "safe",
        title: "设置新口令",
        copy: "指纹验证已通过。新口令会重新保护本机记录。",
        cancelText: "取消",
        confirmText: "保存新口令",
        showInput: true,
        inputPlaceholder: "至少 6 位，可用纯数字",
        inputType: "text",
        inputMode: "passcode",
        maxlength: 32,
        showPasscode: true,
      });
      return true;
    }
    showRecoveryUnavailable(page);
    return true;
  }

  if (action === "resetForgottenPasscode") {
    try {
      await resetLockPasscodeWithCurrentSecret(page.data.modalInput);
      page.setData({ locked: false });
      refreshAfterRecovery(page);
      hidePageModal(page);
      wx.showToast({ title: "口令已重设", icon: "success" });
    } catch (error) {
      showPageModal(page, "resetForgottenPasscode", {
        variant: "danger",
        title: "口令格式不正确",
        copy: error.message || "请设置至少 6 位的新口令。",
        cancelText: "取消",
        confirmText: "保存新口令",
        showInput: true,
        inputPlaceholder: "至少 6 位，可用纯数字",
        inputType: "text",
        inputMode: "passcode",
        maxlength: 32,
        showPasscode: true,
      });
    }
    return true;
  }

  if (action === "passcodeRecoveryUnavailable") {
    showPageModal(page, "forgotPasscodeDestroyConfirm", {
      variant: "danger",
      title: "清空本机数据？",
      copy: "这会删除本机记录、口令、指纹开关和自定义标签；已保存到系统相册的图片不会被删除。请输入“确认清空”。",
      cancelText: "取消",
      confirmText: "清空并重新开始",
      confirmType: "danger",
      showInput: true,
      inputPlaceholder: "输入 确认清空",
      inputType: "text",
      maxlength: 8,
    });
    return true;
  }

  if (action === "forgotPasscodeDestroyConfirm") {
    if (page.data.modalInput !== "确认清空") {
      wx.showToast({ title: "请输入确认清空", icon: "none" });
      return true;
    }
    clearAllEntries();
    clearLocalPrivateData();
    page.setData({ locked: false });
    refreshAfterRecovery(page);
    hidePageModal(page);
    wx.showToast({ title: "已清空本机数据", icon: "success" });
    return true;
  }

  return false;
}

function showRecoveryUnavailable(page, copy) {
  showPageModal(page, "passcodeRecoveryUnavailable", {
    variant: "danger",
    title: "无法重设口令",
    copy: copy || "指纹未通过，或当前会话没有可用密钥。为了保护记录，我们无法找回口令。",
    cancelText: "取消",
    confirmText: "清空数据",
    confirmType: "danger",
  });
}

function refreshAfterRecovery(page) {
  if (page && typeof page.refresh === "function") page.refresh();
  if (page && typeof page.loadEntries === "function") page.loadEntries();
  if (page && typeof page.loadReview === "function") page.loadReview();
  if (page && typeof page.loadProfile === "function") page.loadProfile();
  if (page && typeof page.refreshEntries === "function") page.refreshEntries();
  if (page && typeof page.refreshStats === "function") page.refreshStats();
}

module.exports = {
  showForgotPasscode,
  handlePasscodeRecoveryConfirm,
};
