const { getPrivacyAccepted, acceptPrivacy, getSettings, updateSetting, clearLocalPrivateData, setLockPasscode, unlockWithPasscode, getUsableBiometricModes, verifyBiometricForEnable, promptUnlock, requestUnlock, requestBiometricUnlock, getLocalExportState, restoreLocalExportState, pauseAutoLock, resumeAutoLock } = require("../../services/local");
const { clearAllEntries, exportEncryptedEntries, listAllEntries, restoreEncryptedEntries } = require("../../services/entries");
const { hiddenModal, showPageModal, hidePageModal, updatePageModalInput, showUnlockModal, resolveUnlockModal } = require("../../utils/sixuModal");
const { showForgotPasscode, handlePasscodeRecoveryConfirm } = require("../../utils/passcodeRecovery");
const { buildExportRows } = require("../../utils/exportRows");
const { buildLocalDataPackage, createLocalDataPackageFileName, parseLocalDataPackage, serializeLocalDataPackage } = require("../../utils/exportPackage");

const EXPORT_CANVAS_WIDTH = 680;
const EXPORT_PAGE_MIN_HEIGHT = 720;
const EXPORT_PAGE_MAX_HEIGHT = 3600;
const EXPORT_HEADER_HEIGHT = 210;
const EXPORT_ROW_BASE_HEIGHT = 72;
const EXPORT_LINE_HEIGHT = 30;
const LOCAL_DATA_PACKAGE_FILES_KEY = "sixu_local_data_package_files";
const MAX_LOCAL_DATA_PACKAGE_BYTES = 2 * 1024 * 1024;

Page({
  data: {
    privacyAccepted: false,
    settings: {},
    destroying: false,
    exporting: false,
    packageExporting: false,
    exportCanvasReady: true,
    exportCanvasWidth: EXPORT_CANVAS_WIDTH,
    exportCanvasHeight: 720,
    locked: false,
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
    biometricSwitchPending: false,
    recentBackup: null,
    backupAdviceText: "还没有本地备份",
    localBackupFileCount: 0,
    localRecordCount: 0,
    pendingImportSummary: null,
  },

  async onShow() {
    const unlocked = await promptUnlock(this);
    if (!unlocked) return;
    this.refresh();
  },

  refresh() {
    const privacyState = getPrivacyAccepted() || acceptPrivacy(getApp().globalData.privacyVersion);
    this.setData({
      privacyAccepted: Boolean(privacyState),
      settings: getSettings(),
      ...createLocalBackupState(),
    });
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail() {
        wx.switchTab({ url: "/pages/profile/index" });
      },
    });
  },

  toggleLock(event) {
    if (event.detail.value && !this.data.settings.hasPasscode) {
      this.refresh();
      this.setData({ "settings.lockEnabled": false });
      this.setPasscode();
      return;
    }
    updateSetting("lockEnabled", event.detail.value);
    this.refresh();
  },

  async toggleBiometric(event) {
    const nextEnabled = Boolean(event && event.detail && event.detail.value);
    if (this.data.biometricSwitchPending) return;
    if (!nextEnabled) {
      updateSetting("biometricEnabled", false);
      this.refresh();
      return;
    }
    this.setData({
      "settings.biometricEnabled": true,
      biometricSwitchPending: true,
    });
    try {
      if (!this.data.settings.hasPasscode) {
        wx.showToast({ title: "请先设置隐私锁口令", icon: "none" });
        return;
      }
      const modes = await getUsableBiometricModes();
      if (!modes.length) {
        wx.showToast({ title: "当前设备未启用指纹", icon: "none" });
        return;
      }
      const verified = await verifyBiometricForEnable(modes);
      if (!verified) {
        updateSetting("biometricEnabled", false);
        wx.showToast({ title: "验证未通过，已保持关闭", icon: "none" });
        return;
      }
      updateSetting("biometricEnabled", true);
      updateSetting("lockEnabled", true);
      wx.showToast({ title: "已开启快捷解锁", icon: "success" });
    } catch (error) {
      updateSetting("biometricEnabled", false);
      wx.showToast({ title: "验证未通过，已保持关闭", icon: "none" });
    } finally {
      this.setData({ biometricSwitchPending: false });
      this.refresh();
    }
  },

  setPasscode(options) {
    const modalOptions = options || {};
    showPageModal(this, "setPasscode", {
      variant: modalOptions.variant || "",
      title: modalOptions.title || "设置本地口令",
      copy: modalOptions.copy || "口令只保存在本机。",
      cancelText: "取消",
      confirmText: modalOptions.confirmText || "完成设置",
      showInput: true,
      inputPlaceholder: "至少 6 位，可用纯数字",
      inputType: "text",
      inputMode: "passcode",
      maxlength: 32,
      showPasscode: true,
    });
  },

  unlockNow() {
    showPageModal(this, "unlockTest", {
      variant: "safe",
      title: "测试解锁",
      copy: "输入本地口令。",
      confirmText: "解锁",
      cancelText: "取消",
      showInput: true,
      inputPlaceholder: "输入隐私锁口令",
      inputType: "text",
      inputMode: "passcode",
      maxlength: 32,
      showPasscode: true,
    });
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

  async exportDataPackage() {
    if (!this.data.settings.hasPasscode && exportEncryptedEntries().length) {
      showPageModal(this, "setPasscodeForExport", {
        variant: "review",
        title: "先设置备份口令",
        copy: "数据包需要用本地口令包裹正文密钥，恢复到新手机时会用这个口令解锁。",
        cancelText: "取消",
        confirmText: "设置并导出",
        showInput: true,
        inputPlaceholder: "至少 6 位，可用纯数字",
        inputType: "text",
        inputMode: "passcode",
        maxlength: 32,
        showPasscode: true,
      });
      return;
    }
    showPageModal(this, "packageExportConfirm", {
      variant: "review",
      title: "导出本地数据包",
      copy: "将生成 .suxx 加密备份文件，并打开微信文件转存入口。请选择文件传输助手或自己的聊天保存，勿发送给他人。",
      cancelText: "取消",
      confirmText: "生成并转存",
    });
  },

  async runExportDataPackage() {
    this.setData({ packageExporting: true });
    try {
      const result = await this.exportEncryptedDataPackage();
      const transferResult = await saveTransferableDataPackageFile(result).catch((error) => ({
        ok: false,
        error,
      }));
      showPageModal(this, "packageExportDone", {
        variant: transferResult.ok ? "safe" : "review",
        title: transferResult.ok ? "数据包已生成" : "数据包已生成，尚未转存",
        copy: transferResult.ok
          ? `已生成 ${result.fileName}。请确认已保存到文件传输助手或自己的聊天，换机后从聊天文件选择这个 .suxx 导入恢复。`
          : `已生成 ${result.fileName} 到小程序本机备份，但当前微信版本未完成文件转存。请升级微信后重新导出，或在旧手机上继续使用本机备份。`,
        single: true,
        confirmText: "知道了",
      });
    } catch (error) {
      showPageModal(this, "notice", {
        variant: "danger",
        title: "导出失败",
        copy: error.message || "请稍后再试。",
        single: true,
        confirmText: "知道了",
      });
    } finally {
      this.setData({ packageExporting: false });
      this.refresh();
    }
  },

  async exportEncryptedDataPackage() {
    const entries = exportEncryptedEntries();
    const localState = getLocalExportState();
    if (entries.length && !localState.wrappedSecret) {
      throw new Error("请先设置本地口令，再导出可恢复的数据包。");
    }
    const dataPackage = buildLocalDataPackage({
      entries,
      localState,
    });
    const fileName = createLocalDataPackageFileName(new Date());
    const userDataPath = wx.env && wx.env.USER_DATA_PATH;
    if (!userDataPath) {
      throw new Error("当前微信版本不支持本地文件导出。");
    }
    const filePath = `${userDataPath}/${fileName}`;
    wx.getFileSystemManager().writeFileSync(filePath, serializeLocalDataPackage(dataPackage), "utf8");
    rememberLocalDataPackageFile({
      fileName,
      filePath,
      recordCount: dataPackage.recordCount,
      exportedAt: dataPackage.exportedAt,
    });
    return {
      fileName,
      filePath,
      recordCount: dataPackage.recordCount,
    };
  },

  async importDataPackage() {
    try {
      const file = await chooseTransferableDataPackageFile();
      const content = await readLocalFileAsText(file.filePath);
      const dataPackage = parseLocalDataPackage(content);
      const importSummary = createImportPackageSummary(dataPackage, file.fileName || "本地数据包");
      this.pendingImportPackage = dataPackage;
      this.pendingImportFileName = file.fileName || "本地数据包";
      this.setData({ pendingImportSummary: importSummary });
      showPageModal(this, "packageImportConfirm", {
        variant: "danger",
        title: "导入本地数据包",
        copy: `将用 ${importSummary.fileName} 覆盖当前本机数据。记录数：${importSummary.recordCount} 条；导出时间：${importSummary.exportedAtText}。导入后需用原本地口令解锁。`,
        cancelText: "取消",
        confirmText: "确认导入",
        confirmType: "danger",
      });
    } catch (error) {
      showPageModal(this, "notice", {
        variant: "danger",
        title: "导入失败",
        copy: error.message || "请从聊天文件中选择有效的 .suxx 数据包。",
        single: true,
        confirmText: "知道了",
      });
    }
  },

  runImportDataPackage() {
    const dataPackage = this.pendingImportPackage;
    if (!dataPackage) {
      showPageModal(this, "notice", {
        variant: "danger",
        title: "导入失败",
        copy: "没有可恢复的数据包，请重新选择文件。",
        single: true,
        confirmText: "知道了",
      });
      return;
    }
    clearAllEntries();
    clearLocalPrivateData();
    const restoredCount = restoreEncryptedEntries(dataPackage.entries);
    restoreLocalExportState(dataPackage);
    this.pendingImportPackage = null;
    this.pendingImportFileName = "";
    this.setData({ pendingImportSummary: null });
    this.refresh();
    showPageModal(this, "notice", {
      variant: "safe",
      title: "导入完成",
      copy: `已恢复 ${restoredCount} 条本机记录。请使用原本地口令解锁后查看。`,
      single: true,
      confirmText: "知道了",
    });
  },

  async exportData() {
    showPageModal(this, "exportConfirm", {
      variant: "danger",
      title: "保存明文长图到相册",
      copy: "长图会写入系统相册并包含明文正文，内容不上传；请确认这台设备由你本人保管。",
      cancelText: "取消",
      confirmText: "继续保存",
      confirmType: "danger",
    });
  },

  async runExportData() {
    this.setData({ exporting: true });
    showPageModal(this, "exportProgress", {
      variant: "review",
      title: "正在准备导出",
      copy: "长图含明文，请仅保存到自己的设备。",
      single: true,
      confirmText: "稍后查看",
      showProgress: true,
    });
    try {
      const result = await this.exportLongImage();
      showPageModal(this, "exportDone", {
        variant: "review",
        title: "导出完成",
        copy: `已整理 ${result.recordCount || 0} 条记录，生成 ${result.imageCount || 0} 张长图。`,
        single: true,
        confirmText: "知道了",
      });
    } catch (error) {
      if (isPrivacyAuthorizationError(error)) {
        showPageModal(this, "notice", {
          variant: "danger",
          title: "需要微信隐私授权",
          copy: "请先确认小程序隐私保护指引，再重新保存长图。",
          single: true,
          confirmText: "知道了",
        });
      } else if (isAlbumAuthorizationError(error)) {
        showPageModal(this, "albumAuthFailed", {
          variant: "danger",
          title: "需要相册权限",
          copy: "请在系统设置中允许保存到相册，然后重新导出长图。",
          cancelText: "稍后再说",
          confirmText: "打开设置",
        });
      } else {
        showPageModal(this, "notice", {
          variant: "danger",
          title: "导出失败",
          copy: "请稍后再试。",
          single: true,
          confirmText: "知道了",
        });
      }
    } finally {
      this.setData({ exporting: false });
    }
  },

  async exportLongImage() {
    const entries = await listAllEntries();
    const rows = buildExportRows(entries, { maxCharsPerLine: 24 });
    const pages = splitExportPages(rows);
    for (let index = 0; index < pages.length; index += 1) {
      await this.drawAndSaveExportPage(pages[index], {
        pageIndex: index + 1,
        pageCount: pages.length,
        recordCount: rows.length,
      });
    }
    return { recordCount: rows.length, imageCount: pages.length };
  },

  drawAndSaveExportPage(rows, pageInfo) {
    const width = EXPORT_CANVAS_WIDTH;
    const rowHeights = rows.map(getExportRowHeight);
    const height = Math.max(EXPORT_PAGE_MIN_HEIGHT, EXPORT_HEADER_HEIGHT + rowHeights.reduce((sum, value) => sum + value, 0));
    return new Promise((resolve, reject) => {
      this.setData({ exportCanvasWidth: width, exportCanvasHeight: height }, () => {
        const ctx = wx.createCanvasContext("exportCanvas", this);
        ctx.setFillStyle("#FFFDF8");
        ctx.fillRect(0, 0, width, height);
        ctx.setFillStyle("#241F1C");
        ctx.setFontSize(28);
        ctx.fillText("私叙心情本・纯私密情绪日志", 40, 64);
        ctx.setFillStyle("#75685F");
        ctx.setFontSize(18);
        ctx.fillText(`导出记录 ${pageInfo.recordCount} 条，第 ${pageInfo.pageIndex}/${pageInfo.pageCount} 张`, 40, 100);
        let y = 154;
        rows.forEach((row, index) => {
          ctx.setFillStyle(row.moodColor);
          ctx.fillRect(40, y - 24, 18, 18);
          ctx.setFillStyle("#2F2925");
          ctx.setFontSize(20);
          ctx.fillText(`${row.date}  ${row.moodLabel}`, 72, y - 8);
          ctx.setFillStyle("#75685F");
          ctx.setFontSize(16);
          row.textLines.forEach((line, lineIndex) => {
            ctx.fillText(line, 72, y + 24 + lineIndex * EXPORT_LINE_HEIGHT);
          });
          y += rowHeights[index];
        });
        ctx.draw(false, () => {
          wx.canvasToTempFilePath({
            canvasId: "exportCanvas",
            width,
            height,
            destWidth: width,
            destHeight: height,
            success: (res) => {
              const tempFilePath = res.tempFilePath;
              wx.saveImageToPhotosAlbum({
                filePath: tempFilePath,
                success: () => {
                  cleanupTempExportFile(tempFilePath);
                  resolve();
                },
                fail: (error) => {
                  cleanupTempExportFile(tempFilePath);
                  reject(error);
                },
              });
            },
            fail: reject,
          }, this);
        });
      });
    });
  },

  destroyAll() {
    showPageModal(this, "destroyAll", {
      variant: "danger",
      title: "确认销毁全部数据",
      copy: "会清空本机记录、隐私设置和本地密钥；不会删除已保存到系统相册的导出图片。请输入“确认销毁”。",
      cancelText: "取消",
      confirmText: "立即销毁",
      confirmType: "danger",
      showInput: true,
      inputPlaceholder: "输入 确认销毁",
      inputValue: "",
      maxlength: 8,
    });
  },

  onModalInput(event) {
    updatePageModalInput(this, event.detail.value);
  },

  onModalCancel() {
    if (this.data.modalAction === "setPasscode" || this.data.modalAction === "setPasscodeForExport") {
      this.refresh();
    }
    if (this.data.modalAction === "packageImportConfirm") {
      this.pendingImportPackage = null;
      this.pendingImportFileName = "";
      this.setData({ pendingImportSummary: null });
    }
    if (this.data.modalAction === "unlock") {
      resolveUnlockModal(this, false);
    }
    hidePageModal(this);
  },

  async onModalConfirm() {
    const action = this.data.modalAction;
    if (await handlePasscodeRecoveryConfirm(this, action)) return;
    if (action === "setPasscode" || action === "setPasscodeForExport") {
      try {
        await setLockPasscode(this.data.modalInput);
        this.refresh();
        if (action === "setPasscodeForExport") {
          hidePageModal(this);
          this.runExportDataPackage();
          return;
        }
        showPageModal(this, "notice", {
          variant: "safe",
          title: "已开启隐私锁",
          copy: "切后台后会自动锁定。",
          single: true,
          confirmText: "知道了",
        });
      } catch (error) {
        this.refresh();
        if (action === "setPasscodeForExport") {
          showPageModal(this, "setPasscodeForExport", {
            variant: "danger",
            title: "口令格式不正确",
            copy: error.message,
            cancelText: "取消",
            confirmText: "设置并导出",
            showInput: true,
            inputPlaceholder: "至少 6 位，可用纯数字",
            inputType: "text",
            inputMode: "passcode",
            maxlength: 32,
            showPasscode: true,
          });
        } else {
          this.setPasscode({
            variant: "danger",
            title: "口令格式不正确",
            copy: error.message,
          });
        }
      }
      return;
    }
    if (action === "unlock") {
      if (unlockWithPasscode(this.data.modalInput)) {
        this.setData({ locked: false });
        resolveUnlockModal(this, true);
        hidePageModal(this);
        this.refresh();
        wx.showToast({ title: "已解锁", icon: "success" });
        return;
      }
      showPageModal(this, "unlock", {
        variant: "danger",
        title: "口令不正确",
        copy: "请重新输入。",
        cancelText: "取消",
        confirmText: "重新输入",
        showInput: true,
        inputPlaceholder: "输入隐私锁口令",
        inputType: "text",
        inputMode: "passcode",
        maxlength: 32,
        showPasscode: true,
      });
      return;
    }
    if (action === "unlockTest") {
      if (unlockWithPasscode(this.data.modalInput)) {
        this.refresh();
        showPageModal(this, "notice", {
          variant: "safe",
          title: "已解锁",
          copy: "当前口令可用。",
          single: true,
          confirmText: "知道了",
        });
      } else {
        showPageModal(this, "unlockFailed", {
          variant: "danger",
          title: "口令不正确",
          copy: "再试一次，或使用系统指纹快捷解锁。",
          cancelText: "取消",
          confirmText: "重新输入",
        });
      }
      return;
    }
    if (action === "unlockFailed") {
      this.unlockNow();
      return;
    }
    if (action === "exportConfirm") {
      hidePageModal(this);
      this.runExportData();
      return;
    }
    if (action === "albumAuthFailed") {
      hidePageModal(this);
      openAlbumSettings();
      return;
    }
    if (action === "packageExportConfirm") {
      hidePageModal(this);
      this.runExportDataPackage();
      return;
    }
    if (action === "packageImportConfirm") {
      hidePageModal(this);
      this.runImportDataPackage();
      return;
    }
    if (action === "destroyAll") {
      if (this.data.modalInput !== "确认销毁") {
        wx.showToast({ title: "请输入确认销毁", icon: "none" });
        return;
      }
      hidePageModal(this);
      this.setData({ destroying: true });
      clearAllEntries();
      clearLocalPrivateData();
      this.refresh();
      this.setData({ destroying: false });
      showPageModal(this, "notice", {
        variant: "safe",
        title: "已销毁",
        copy: "本机记录、隐私设置和本地密钥已清理。",
        single: true,
        confirmText: "知道了",
      });
      return;
    }
    hidePageModal(this);
  },
});

function splitExportPages(rows) {
  const pages = [[]];
  let currentHeight = EXPORT_HEADER_HEIGHT;
  (rows || []).forEach((row) => {
    const rowHeight = getExportRowHeight(row);
    if (pages[pages.length - 1].length && currentHeight + rowHeight > EXPORT_PAGE_MAX_HEIGHT) {
      pages.push([]);
      currentHeight = EXPORT_HEADER_HEIGHT;
    }
    pages[pages.length - 1].push(row);
    currentHeight += rowHeight;
  });
  return pages;
}

function getExportRowHeight(row) {
  return EXPORT_ROW_BASE_HEIGHT + (row.textLines || []).length * EXPORT_LINE_HEIGHT;
}

function cleanupTempExportFile(filePath) {
  if (!filePath || typeof wx === "undefined" || !wx.getFileSystemManager) return;
  try {
    wx.getFileSystemManager().unlink({
      filePath,
      fail: () => {},
    });
  } catch (error) {
    // 临时导出文件清理失败不影响用户已保存的本地相册图片。
  }
}

function isAlbumAuthorizationError(error) {
  const message = String((error && (error.errMsg || error.message)) || "");
  return /auth deny|permission|scope\.writePhotosAlbum|saveImageToPhotosAlbum:fail/i.test(message);
}

function isPrivacyAuthorizationError(error) {
  const message = String((error && (error.errMsg || error.message)) || "");
  return /privacy|隐私|agreePrivacy|privacy authorization|用户未同意|隐私保护指引/i.test(message);
}

function openAlbumSettings() {
  if (typeof wx === "undefined" || typeof wx.openSetting !== "function") return;
  wx.openSetting({ fail: () => {} });
}

function readLocalFileAsText(filePath) {
  if (!wx.getFileSystemManager) {
    return Promise.reject(new Error("当前微信版本不支持读取本地数据包。"));
  }
  return new Promise((resolve, reject) => {
    wx.getFileSystemManager().readFile({
      filePath,
      encoding: "utf8",
      success: (res) => {
        const content = String(res.data || "");
        if (calculateTextByteLength(content) > MAX_LOCAL_DATA_PACKAGE_BYTES) {
          reject(new Error("数据包过大，请保留 2MB 以内的 .suxx 备份文件。"));
          return;
        }
        resolve(content);
      },
      fail: () => reject(new Error("读取数据包失败。")),
    });
  });
}

function saveTransferableDataPackageFile(file) {
  if (typeof wx === "undefined") {
    return Promise.reject(new Error("当前环境不支持保存数据包。"));
  }
  if (typeof wx.shareFileMessage === "function") {
    return new Promise((resolve, reject) => {
      pauseAutoLock();
      try {
        wx.shareFileMessage({
          filePath: file.filePath,
          fileName: file.fileName,
          success: () => {
            resumeAutoLock();
            resolve({ ok: true, method: "shareFileMessage" });
          },
          fail: (error) => {
            resumeAutoLock();
            reject(error);
          },
        });
      } catch (error) {
        resumeAutoLock();
        reject(error);
      }
    });
  }
  if (typeof wx.saveFileToDisk === "function") {
    return new Promise((resolve, reject) => {
      pauseAutoLock();
      try {
        wx.saveFileToDisk({
          filePath: file.filePath,
          success: () => {
            resumeAutoLock();
            resolve({ ok: true, method: "saveFileToDisk" });
          },
          fail: (error) => {
            resumeAutoLock();
            reject(error);
          },
        });
      } catch (error) {
        resumeAutoLock();
        reject(error);
      }
    });
  }
  return Promise.reject(new Error("当前微信版本不支持保存备份文件。"));
}

function chooseTransferableDataPackageFile() {
  if (typeof wx === "undefined" || typeof wx.chooseMessageFile !== "function") {
    return Promise.reject(new Error("当前微信版本不支持选择数据包，请升级微信后再试。"));
  }
  return new Promise((resolve, reject) => {
    pauseAutoLock();
    try {
      wx.chooseMessageFile({
        count: 1,
        type: "file",
        extension: ["suxx"],
        success: (res) => {
          const file = res && res.tempFiles && res.tempFiles[0];
          if (!file || !file.path) {
            reject(new Error("没有选择可恢复的数据包。"));
            return;
          }
          if (file.name && !/\.suxx$/i.test(file.name)) {
            reject(new Error("请选择 .suxx 数据包。"));
            return;
          }
          resolve({
            fileName: file.name || "本地数据包.suxx",
            filePath: file.path,
            size: file.size || 0,
          });
        },
        fail: reject,
        complete: () => {
          resumeAutoLock();
        },
      });
    } catch (error) {
      reject(error);
      resumeAutoLock();
    }
  });
}

function createLocalBackupState() {
  const files = getLocalDataPackageFiles();
  const localRecordCount = exportEncryptedEntries().length;
  const recentBackup = files[0] ? {
    ...files[0],
    exportedAtText: formatBackupTime(files[0].exportedAt),
  } : null;
  return {
    recentBackup,
    localBackupFileCount: files.length,
    localRecordCount,
    backupAdviceText: recentBackup
      ? `最近备份 ${recentBackup.exportedAtText}，共 ${recentBackup.recordCount || 0} 条记录`
      : localRecordCount
        ? "还没有本地备份，建议先导出 .suxx"
        : "还没有记录，之后可在这里导出 .suxx",
  };
}

function createImportPackageSummary(dataPackage, fileName) {
  return {
    fileName,
    recordCount: Number(dataPackage && dataPackage.recordCount) || 0,
    exportedAt: dataPackage && dataPackage.exportedAt || "",
    exportedAtText: formatBackupTime(dataPackage && dataPackage.exportedAt),
    version: dataPackage && dataPackage.version || "",
  };
}

function formatBackupTime(value) {
  if (!value) return "未知时间";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "未知时间";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

function calculateTextByteLength(text) {
  const value = String(text || "");
  if (typeof TextEncoder !== "undefined") {
    return new TextEncoder().encode(value).length;
  }
  return encodeURIComponent(value).replace(/%[0-9A-F]{2}/g, "x").length;
}

function rememberLocalDataPackageFile(file) {
  const files = getLocalDataPackageFiles()
    .filter((item) => item && item.filePath !== file.filePath)
    .slice(0, 9);
  files.unshift({
    fileName: file.fileName,
    filePath: file.filePath,
    recordCount: Number(file.recordCount) || 0,
    exportedAt: file.exportedAt || new Date().toISOString(),
  });
  wx.setStorageSync(LOCAL_DATA_PACKAGE_FILES_KEY, files);
}

function getLocalDataPackageFiles() {
  const files = wx.getStorageSync(LOCAL_DATA_PACKAGE_FILES_KEY);
  return Array.isArray(files) ? files.filter((item) => item && item.filePath) : [];
}
