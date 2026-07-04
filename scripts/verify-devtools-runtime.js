const path = require("node:path");

const DEFAULT_WS_ENDPOINT = "ws://127.0.0.1:9420";
const AUTOMATOR_FALLBACK_MODULE_DIR = "/tmp/sixu-automator/node_modules";

const wsEndpoint = process.env.SIXU_AUTOMATOR_WS || DEFAULT_WS_ENDPOINT;

main().catch((error) => {
  console.error(error && error.stack ? error.stack : error);
  process.exit(1);
});

async function main() {
  const automator = loadAutomator();
  const miniProgram = await automator.connect({ wsEndpoint });
  try {
    console.log("[devtools] core acceptance");
    const coreResult = await withTimeout(
      withStorageSnapshot(miniProgram, runCoreAcceptance),
      120000,
      "core acceptance timed out"
    );
    console.log("[devtools] mobile API stub acceptance");
    const mobileApiResult = await withTimeout(
      withStorageSnapshot(miniProgram, runMobileApiStubAcceptance),
      120000,
      "mobile API stub acceptance timed out"
    );
    console.log("[devtools] mobile API failure acceptance");
    const mobileApiFailureResult = await withTimeout(
      withStorageSnapshot(miniProgram, runMobileApiFailureAcceptance),
      120000,
      "mobile API failure acceptance timed out"
    );
    console.log("[devtools] visual acceptance");
    const visualResult = await withTimeout(
      withStorageSnapshot(miniProgram, runVisualAcceptance),
      90000,
      "visual acceptance timed out"
    );
    const finalState = await readStorageSummary(miniProgram);
    console.log(JSON.stringify({
      ok: true,
      wsEndpoint,
      core: coreResult,
      mobileApi: mobileApiResult,
      mobileApiFailure: mobileApiFailureResult,
      visual: visualResult,
      finalState,
    }, null, 2));
  } finally {
    await miniProgram.disconnect();
  }
}

function loadAutomator() {
  try {
    return require("miniprogram-automator");
  } catch (error) {
    try {
      return require(path.join(AUTOMATOR_FALLBACK_MODULE_DIR, "miniprogram-automator"));
    } catch (fallbackError) {
      throw new Error(
        "Cannot load miniprogram-automator. Install it locally or run: " +
        "npm install --prefix /tmp/sixu-automator miniprogram-automator@0.12.1"
      );
    }
  }
}

async function withStorageSnapshot(miniProgram, task) {
  const snapshot = await snapshotStorage(miniProgram);
  try {
    return await task(miniProgram);
  } finally {
    await restoreStorage(miniProgram, snapshot);
  }
}

function snapshotStorage(miniProgram) {
  return miniProgram.evaluate(() => {
    const info = wx.getStorageInfoSync();
    const values = {};
    (info.keys || []).forEach((key) => {
      values[key] = wx.getStorageSync(key);
    });
    return { keys: info.keys || [], values };
  });
}

function restoreStorage(miniProgram, snapshot) {
  return miniProgram.evaluate((snap) => {
    const current = wx.getStorageInfoSync();
    (current.keys || []).forEach((key) => wx.removeStorageSync(key));
    (snap.keys || []).forEach((key) => wx.setStorageSync(key, snap.values[key]));
    const manifest = wx.getStorageSync("sixu_entries") || { ids: [] };
    return {
      restoredEntryCount: Array.isArray(manifest.ids) ? manifest.ids.length : 0,
      backupFiles: wx.getStorageSync("sixu_local_data_package_files"),
      biometricEnabled: wx.getStorageSync("sixu_biometric_enabled"),
    };
  }, snapshot);
}

function readStorageSummary(miniProgram) {
  return miniProgram.evaluate(() => {
    const manifest = wx.getStorageSync("sixu_entries") || { ids: [] };
    const ids = Array.isArray(manifest.ids) ? manifest.ids : [];
    return {
      entryCount: ids.length,
      tempIds: ids.filter((id) => /VERIFY_DEVTOOLS_RUNTIME|1782756/.test(String(id))),
      backupFiles: wx.getStorageSync("sixu_local_data_package_files"),
      biometricEnabled: wx.getStorageSync("sixu_biometric_enabled"),
    };
  });
}

async function runCoreAcceptance(miniProgram) {
  const marker = `VERIFY_DEVTOOLS_RUNTIME_${Date.now()}`;
  await miniProgram.reLaunch("/pages/record/index");
  await wait(900);

  const saveZero = await miniProgram.evaluate(async () => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const before = wx.getStorageSync("sixu_entries") || { ids: [] };
    const beforeIds = Array.isArray(before.ids) ? before.ids.slice() : [];
    page.setData({
      selectedMoodKey: "calm",
      selectedSceneKeys: ["daily"],
      text: "",
      textLength: 0,
      privacyAccepted: true,
      locked: false,
      showLaunchCover: false,
    });
    await page.saveEntry();
    await new Promise((resolve) => setTimeout(resolve, 700));
    const after = wx.getStorageSync("sixu_entries") || { ids: [] };
    const afterIds = Array.isArray(after.ids) ? after.ids.slice() : [];
    return {
      beforeCount: beforeIds.length,
      afterCount: afterIds.length,
      added: afterIds.filter((id) => beforeIds.indexOf(id) < 0),
      showSaveActions: page.data.showSaveActions,
      textLength: page.data.textLength,
    };
  });
  assert(saveZero.added.length === 1, "Zero-text save should add one entry");
  assert(saveZero.afterCount === saveZero.beforeCount + 1, "Zero-text save count mismatch");
  assert(saveZero.showSaveActions === true && saveZero.textLength === 0, "Zero-text post-save state mismatch");
  const zeroId = saveZero.added[0];

  const saveText = await miniProgram.evaluate(async (payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const before = wx.getStorageSync("sixu_entries") || { ids: [] };
    const beforeIds = Array.isArray(before.ids) ? before.ids.slice() : [];
    const text = `Acceptance text entry ${payload.marker}`;
    page.startAnotherEntry();
    page.setData({
      selectedMoodKey: "happy",
      selectedSceneKeys: ["work"],
      text,
      textLength: text.length,
      privacyAccepted: true,
      locked: false,
      showLaunchCover: false,
    });
    await page.saveEntry();
    await new Promise((resolve) => setTimeout(resolve, 700));
    const after = wx.getStorageSync("sixu_entries") || { ids: [] };
    const afterIds = Array.isArray(after.ids) ? after.ids.slice() : [];
    return {
      beforeCount: beforeIds.length,
      afterCount: afterIds.length,
      added: afterIds.filter((id) => beforeIds.indexOf(id) < 0),
      text,
    };
  }, { marker });
  assert(saveText.added.length === 1, "Text save should add one entry");
  assert(saveText.afterCount === saveText.beforeCount + 1, "Text save count mismatch");
  const textId = saveText.added[0];

  await miniProgram.switchTab("/pages/calendar/index");
  await wait(1100);
  const calendarFilter = await miniProgram.evaluate((payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    page.changeFilter({ currentTarget: { dataset: { filter: "text" } } });
    const textSelected = (page.data.selectedEntries || []).map((entry) => ({
      id: entry._id,
      hasText: entry.hasText,
      text: entry.plainText,
    }));
    const hasTextRecord = textSelected.some((entry) => entry.id === payload.textId && entry.text === payload.text);
    const hasZeroRecord = textSelected.some((entry) => entry.id === payload.zeroId);
    page.changeFilter({ currentTarget: { dataset: { filter: "all" } } });
    page.deleteEntry({ currentTarget: { dataset: { id: payload.zeroId } } });
    return {
      route: page.route,
      hasTextRecord,
      hasZeroRecord,
      pendingDeleteId: page.data.pendingDeleteId,
      modalAction: page.data.modalAction,
    };
  }, { zeroId, textId, text: saveText.text });
  assert(calendarFilter.route === "pages/calendar/index", "Calendar route mismatch");
  assert(calendarFilter.hasTextRecord === true, "Text filter should include text entry");
  assert(calendarFilter.hasZeroRecord === false, "Text filter should exclude zero-text entry");
  assert(calendarFilter.pendingDeleteId === zeroId && calendarFilter.modalAction === "deleteEntry", "Delete modal state mismatch");

  const deleteResult = await miniProgram.evaluate(async (id) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    await page.onModalConfirm();
    await new Promise((resolve) => setTimeout(resolve, 700));
    return {
      stillVisible: (page.data.entries || []).some((entry) => entry._id === id),
      pendingDeleteId: page.data.pendingDeleteId,
    };
  }, zeroId);
  assert(deleteResult.stillVisible === false && deleteResult.pendingDeleteId === "", "Delete flow did not hide entry");

  const editResult = await miniProgram.evaluate((id) => new Promise((resolve) => {
    wx.reLaunch({
      url: `/pages/record-edit/index?id=${encodeURIComponent(id)}`,
      success: () => resolve({ ok: true }),
      fail: (error) => resolve({ ok: false, error: error && (error.errMsg || JSON.stringify(error)) }),
    });
  }), textId);
  assert(editResult.ok === true, `Record-edit relaunch failed: ${editResult.error || ""}`);
  await wait(1000);
  const editSave = await miniProgram.evaluate(async (payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const updatedText = `Edited acceptance entry ${payload.marker}`;
    page.setData({
      selectedMoodKey: "calm",
      selectedSceneKeys: ["rest"],
      text: updatedText,
      textLength: updatedText.length,
    });
    await page.saveEntry();
    await new Promise((resolve) => setTimeout(resolve, 800));
    return { route: page.route, updatedText };
  }, { marker });
  assert(editSave.route === "pages/record-edit/index", "Edit page route mismatch");

  await miniProgram.switchTab("/pages/calendar/index");
  await wait(1000);
  const calendarEdited = await miniProgram.evaluate((payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const entry = (page.data.entries || []).find((item) => item._id === payload.textId);
    return {
      found: !!entry,
      text: entry && entry.plainText,
      moodKey: entry && entry.moodKey,
      sceneKeys: entry && entry.sceneKeys,
    };
  }, { textId });
  assert(calendarEdited.found === true, "Edited entry should be visible in calendar");
  assert(calendarEdited.text === editSave.updatedText, "Edited text mismatch");
  assert(calendarEdited.moodKey === "calm", "Edited mood mismatch");

  await miniProgram.switchTab("/pages/review/index");
  await wait(1000);
  const reviewPeriod = await miniProgram.evaluate(() => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    page.switchPeriod({ currentTarget: { dataset: { period: "week" } } });
    const weekPeriod = page.data.period;
    page.switchPeriod({ currentTarget: { dataset: { period: "quarter" } } });
    const quarterPeriod = page.data.period;
    const quarterTitle = page.data.periodTitle;
    page.shiftPeriod({ currentTarget: { dataset: { offset: -1 } } });
    const shiftedTitle = page.data.periodTitle;
    const liveRecordCount = page.data.stats && page.data.stats.recordCount;
    const liveNonEmptyYearPixels = (page.data.yearPixels || []).filter((item) => item && item.hasEntry).length;
    const syntheticStats = {
      recordCount: 3,
      activeDays: 3,
      moodDistribution: { calm: 1, happy: 2 },
      moodLabels: { calm: "平静", happy: "开心" },
      sceneDistribution: { daily: 1, work: 2 },
      sceneLabels: { daily: "日常", work: "工作" },
      trend: [
        { date: "2026-06-28", score: 0 },
        { date: "2026-06-29", score: 3 },
        { date: "2026-06-30", score: 5 },
      ],
      volatilityCount: 1,
    };
    page.applyStats(syntheticStats, syntheticStats, null, []);
    const trendPoints = page.data.trendPoints || [];
    const trendSegments = page.data.trendSegments || [];
    return {
      route: page.route,
      weekPeriod,
      quarterPeriod,
      quarterTitle,
      shiftedTitle,
      recordCount: liveRecordCount,
      nonEmptyYearPixels: liveNonEmptyYearPixels,
      trendAxisMax: page.data.trendAxis && page.data.trendAxis.max,
      trendPointCount: trendPoints.length,
      trendSegmentCount: trendSegments.length,
      trendFirstSegmentStartsAtPoint: trendSegments[0] &&
        trendSegments[0].left === trendPoints[0].x &&
        trendSegments[0].bottom === trendPoints[0].y,
    };
  });
  assert(reviewPeriod.route === "pages/review/index", "Review route mismatch");
  assert(reviewPeriod.weekPeriod === "week" && reviewPeriod.quarterPeriod === "quarter", "Review period switch mismatch");
  assert(reviewPeriod.quarterTitle !== reviewPeriod.shiftedTitle, "Review period shift did not update title");
  assert(Number(reviewPeriod.recordCount || 0) >= 1, "Review should count local entries");
  assert(Number(reviewPeriod.nonEmptyYearPixels || 0) >= 1, "Review year pixels should include local entries");
  assert(Number(reviewPeriod.trendAxisMax || 0) > 10, "Review trend axis should expand for high values");
  assert(reviewPeriod.trendPointCount === 3 && reviewPeriod.trendSegmentCount === 2, "Review trend geometry count mismatch");
  assert(reviewPeriod.trendFirstSegmentStartsAtPoint === true, "Review trend segment should start at point coordinates");

  await miniProgram.reLaunch("/pages/privacy/index");
  await waitForRoute(miniProgram, "pages/privacy/index");
  await wait(1000);
  const privacy = await miniProgram.evaluate(async (payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    page.setPasscode({});
    page.setData({ modalInput: "123456", "modal.inputValue": "123456" });
    await page.onModalConfirm();
    await new Promise((resolve) => setTimeout(resolve, 700));

    wx.setStorageSync("sixu_locked", false);
    await new Promise((resolve) => wx.switchTab({ url: "/pages/record/index", complete: resolve }));
    await new Promise((resolve) => setTimeout(resolve, 700));
    const recordPage = getCurrentPages()[getCurrentPages().length - 1];
    recordPage.setData({
      text: "Sensitive draft",
      textLength: "Sensitive draft".length,
      selectedSceneKeys: ["daily"],
      locked: false,
      showLaunchCover: false,
    });
    getApp().onHide();
    const afterHide = {
      lockedStorage: wx.getStorageSync("sixu_locked"),
      text: recordPage.data.text,
      textLength: recordPage.data.textLength,
      selectedSceneKeys: recordPage.data.selectedSceneKeys,
    };
    recordPage.openUnlockModal();
    recordPage.setData({ modalInput: "123456", "modal.inputValue": "123456" });
    await recordPage.onModalConfirm();
    await new Promise((resolve) => setTimeout(resolve, 500));
    const unlockState = {
      lockedStorage: wx.getStorageSync("sixu_locked"),
      pageLocked: recordPage.data.locked,
    };

    await new Promise((resolve) => wx.reLaunch({ url: "/pages/privacy/index", complete: resolve }));
    await new Promise((resolve) => setTimeout(resolve, 700));
    const privacyPage = getCurrentPages()[getCurrentPages().length - 1];
    const packageResult = await privacyPage.exportEncryptedDataPackage();
    privacyPage.refresh();
    const backupState = {
      backupCount: privacyPage.data.localBackupFileCount,
      recordCount: privacyPage.data.localRecordCount,
      fileName: privacyPage.data.recentBackup && privacyPage.data.recentBackup.fileName,
    };
    const content = wx.getFileSystemManager().readFileSync(packageResult.filePath, "utf8");
    const plainTextLeaked = content.indexOf(payload.marker) >= 0 || content.indexOf("Acceptance text entry") >= 0;

    privacyPage.destroyAll();
    privacyPage.setData({ modalInput: "确认销毁", "modal.inputValue": "确认销毁" });
    await privacyPage.onModalConfirm();
    await new Promise((resolve) => setTimeout(resolve, 500));
    const manifestAfterDestroy = wx.getStorageSync("sixu_entries") || { ids: [] };
    return {
      afterHide,
      unlockState,
      packageFileName: packageResult.fileName,
      backupState,
      plainTextLeaked,
      idsAfterDestroyCount: Array.isArray(manifestAfterDestroy.ids) ? manifestAfterDestroy.ids.length : 0,
      modalTitleAfterDestroy: privacyPage.data.modal && privacyPage.data.modal.title,
    };
  }, { marker });
  assert(privacy.afterHide.lockedStorage === true, "Background hide should lock");
  assert(privacy.afterHide.text === "" && privacy.afterHide.textLength === 0, "Background hide should clear draft");
  assert(privacy.unlockState.lockedStorage === false && privacy.unlockState.pageLocked === false, "Passcode unlock mismatch");
  assert(/\.suxx$/.test(privacy.packageFileName), "Package export should produce .suxx");
  assert(privacy.backupState.backupCount >= 1 && privacy.backupState.recordCount >= 1, "Backup state should refresh");
  assert(privacy.plainTextLeaked === false, "Package should not leak plaintext");
  assert(privacy.idsAfterDestroyCount === 0 && privacy.modalTitleAfterDestroy === "已销毁", "Destroy flow mismatch");

  return {
    marker,
    zeroId,
    textId,
    editedText: editSave.updatedText,
    reviewRecordCount: reviewPeriod.recordCount,
    backupFileName: privacy.packageFileName,
  };
}

async function runMobileApiStubAcceptance(miniProgram) {
  const marker = `VERIFY_DEVTOOLS_MOBILE_API_${Date.now()}`;
  await miniProgram.reLaunch("/pages/record/index");
  await wait(900);
  const seeded = await miniProgram.evaluate(async (payload) => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const before = wx.getStorageSync("sixu_entries") || { ids: [] };
    const beforeIds = Array.isArray(before.ids) ? before.ids.slice() : [];
    const text = `Mobile API stub seed ${payload.marker}`;
    page.setData({
      selectedMoodKey: "happy",
      selectedSceneKeys: ["daily"],
      text,
      textLength: text.length,
      privacyAccepted: true,
      locked: false,
      showLaunchCover: false,
    });
    await page.saveEntry();
    await new Promise((resolve) => setTimeout(resolve, 700));
    const after = wx.getStorageSync("sixu_entries") || { ids: [] };
    const afterIds = Array.isArray(after.ids) ? after.ids.slice() : [];
    return {
      added: afterIds.filter((id) => beforeIds.indexOf(id) < 0),
      afterCount: afterIds.length,
    };
  }, { marker });
  assert(seeded.added.length === 1, "Mobile API stub seed entry should be saved");

  await miniProgram.reLaunch("/pages/privacy/index");
  await waitForRoute(miniProgram, "pages/privacy/index");
  await wait(900);
  const result = await miniProgram.evaluate(async () => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const calls = [];
    const originalApis = {
      checkIsSupportSoterAuthentication: wx.checkIsSupportSoterAuthentication,
      checkIsSoterEnrolledInDevice: wx.checkIsSoterEnrolledInDevice,
      startSoterAuthentication: wx.startSoterAuthentication,
      shareFileMessage: wx.shareFileMessage,
      chooseMessageFile: wx.chooseMessageFile,
      canvasToTempFilePath: wx.canvasToTempFilePath,
      saveImageToPhotosAlbum: wx.saveImageToPhotosAlbum,
      createCanvasContext: wx.createCanvasContext,
      openSetting: wx.openSetting,
      showToast: wx.showToast,
    };
    try {
      wx.showToast = (options) => {
        calls.push({ api: "showToast", title: options && options.title });
        if (options && options.success) options.success({});
      };
      wx.checkIsSupportSoterAuthentication = (options) => {
        calls.push({ api: "checkIsSupportSoterAuthentication" });
        options.success({ supportMode: ["fingerPrint"] });
      };
      wx.checkIsSoterEnrolledInDevice = (options) => {
        calls.push({ api: "checkIsSoterEnrolledInDevice", checkAuthMode: options.checkAuthMode });
        options.success({ isEnrolled: true });
      };
      wx.startSoterAuthentication = (options) => {
        calls.push({ api: "startSoterAuthentication", requestAuthModes: options.requestAuthModes, challenge: options.challenge });
        options.success({ errCode: 0, authMode: "fingerPrint" });
      };
      wx.shareFileMessage = (options) => {
        calls.push({ api: "shareFileMessage", fileName: options.fileName, filePath: options.filePath });
        options.success({});
      };
      wx.createCanvasContext = () => {
        calls.push({ api: "createCanvasContext" });
        return {
          setFillStyle() {},
          fillRect() {},
          setFontSize() {},
          fillText() {},
          draw(_reserve, callback) {
            calls.push({ api: "canvas.draw" });
            if (callback) callback();
          },
        };
      };
      wx.canvasToTempFilePath = (options) => {
        calls.push({ api: "canvasToTempFilePath", canvasId: options.canvasId, width: options.width, height: options.height });
        options.success({ tempFilePath: `${wx.env && wx.env.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ""}/mock-export.png` });
      };
      wx.saveImageToPhotosAlbum = (options) => {
        calls.push({ api: "saveImageToPhotosAlbum", filePath: options.filePath });
        options.success({});
      };

      page.setPasscode({});
      page.setData({ modalInput: "123456", "modal.inputValue": "123456" });
      await page.onModalConfirm();
      await new Promise((resolve) => setTimeout(resolve, 500));
      page.refresh();

      await page.toggleBiometric({ detail: { value: true } });
      await new Promise((resolve) => setTimeout(resolve, 500));
      const biometricState = {
        enabled: page.data.settings.biometricEnabled,
        pending: page.data.biometricSwitchPending,
      };

      const packageResult = await page.exportEncryptedDataPackage();
      await page.runExportDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const packageModal = {
        action: page.data.modalAction,
        title: page.data.modal.title,
        backupCount: page.data.localBackupFileCount,
      };

      const packageContent = wx.getFileSystemManager().readFileSync(packageResult.filePath, "utf8");
      const importFilePath = `${wx.env && wx.env.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ""}/mock-import.suxx`;
      wx.getFileSystemManager().writeFileSync(importFilePath, packageContent, "utf8");
      wx.chooseMessageFile = (options) => {
        calls.push({ api: "chooseMessageFile", count: options.count, type: options.type, extension: options.extension });
        options.success({ tempFiles: [{ name: "mock-import.suxx", path: importFilePath, size: packageContent.length }] });
        if (options.complete) options.complete({});
      };
      await page.importDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const importPreview = {
        action: page.data.modalAction,
        fileName: page.data.pendingImportSummary && page.data.pendingImportSummary.fileName,
        recordCount: page.data.pendingImportSummary && page.data.pendingImportSummary.recordCount,
        hasPackage: !!page.pendingImportPackage,
      };
      page.onModalCancel();

      await page.runExportData();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const longImageModal = {
        action: page.data.modalAction,
        title: page.data.modal.title,
      };

      const result = {
        seededRecordCount: packageResult.recordCount,
        biometricState,
        packageResult: {
          fileName: packageResult.fileName,
          recordCount: packageResult.recordCount,
        },
        packageModal,
        importPreview,
        longImageModal,
        calls,
      };
      assertInMiniProgram(result.biometricState.enabled === true, "Biometric stub should enable quick unlock");
      assertInMiniProgram(result.biometricState.pending === false, "Biometric pending flag should reset");
      assertInMiniProgram(result.packageResult.recordCount >= 1, "Package export should include seeded entry");
      assertInMiniProgram(calls.some((item) => item.api === "checkIsSupportSoterAuthentication"), "Missing SOTER support call");
      assertInMiniProgram(calls.some((item) => item.api === "checkIsSoterEnrolledInDevice"), "Missing SOTER enrolled call");
      assertInMiniProgram(calls.some((item) => item.api === "startSoterAuthentication"), "Missing SOTER auth call");
      assertInMiniProgram(calls.some((item) => item.api === "shareFileMessage" && /\.suxx$/.test(item.fileName)), "Missing .suxx transfer call");
      assertInMiniProgram(calls.some((item) => item.api === "chooseMessageFile" && item.extension && item.extension.indexOf("suxx") >= 0), "Missing .suxx choose-message call");
      assertInMiniProgram(result.importPreview.action === "packageImportConfirm", "Import preview action mismatch");
      assertInMiniProgram(result.importPreview.fileName === "mock-import.suxx", "Import preview filename mismatch");
      assertInMiniProgram(calls.some((item) => item.api === "canvasToTempFilePath"), "Missing canvas export call");
      assertInMiniProgram(calls.some((item) => item.api === "saveImageToPhotosAlbum"), "Missing album save call");
      assertInMiniProgram(result.longImageModal.title === "导出完成", "Long image done modal mismatch");
      return result;
    } finally {
      Object.keys(originalApis).forEach((key) => {
        wx[key] = originalApis[key];
      });
    }

    function assertInMiniProgram(condition, message) {
      if (!condition) throw new Error(message);
    }
  });
  return Object.assign({ marker, seedId: seeded.added[0] }, result);
}

async function runMobileApiFailureAcceptance(miniProgram) {
  await miniProgram.reLaunch("/pages/privacy/index");
  await waitForRoute(miniProgram, "pages/privacy/index");
  await wait(900);
  return miniProgram.evaluate(async () => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    const calls = [];
    const originalApis = {
      checkIsSupportSoterAuthentication: wx.checkIsSupportSoterAuthentication,
      checkIsSoterEnrolledInDevice: wx.checkIsSoterEnrolledInDevice,
      startSoterAuthentication: wx.startSoterAuthentication,
      shareFileMessage: wx.shareFileMessage,
      chooseMessageFile: wx.chooseMessageFile,
      canvasToTempFilePath: wx.canvasToTempFilePath,
      saveImageToPhotosAlbum: wx.saveImageToPhotosAlbum,
      createCanvasContext: wx.createCanvasContext,
      showToast: wx.showToast,
    };
    try {
      wx.showToast = (options) => {
        calls.push({ api: "showToast", title: options && options.title });
        if (options && options.success) options.success({});
      };
      wx.checkIsSupportSoterAuthentication = (options) => {
        calls.push({ api: "checkIsSupportSoterAuthentication" });
        options.success({ supportMode: ["fingerPrint"] });
      };
      wx.checkIsSoterEnrolledInDevice = (options) => {
        calls.push({ api: "checkIsSoterEnrolledInDevice", checkAuthMode: options.checkAuthMode });
        options.success({ isEnrolled: true });
      };

      page.setPasscode({});
      page.setData({ modalInput: "123456", "modal.inputValue": "123456" });
      await page.onModalConfirm();
      await new Promise((resolve) => setTimeout(resolve, 500));
      page.refresh();

      wx.startSoterAuthentication = (options) => {
        calls.push({ api: "startSoterAuthentication", outcome: "user-cancel" });
        options.success({ errCode: 90011, authMode: "fingerPrint" });
      };
      await page.toggleBiometric({ detail: { value: true } });
      await new Promise((resolve) => setTimeout(resolve, 500));
      const biometricFailure = {
        enabled: page.data.settings.biometricEnabled,
        pending: page.data.biometricSwitchPending,
        toastTitle: lastCallTitle(calls),
      };

      wx.shareFileMessage = (options) => {
        calls.push({ api: "shareFileMessage", outcome: "fail", fileName: options.fileName });
        options.fail({ errMsg: "shareFileMessage:fail cancel" });
      };
      await page.runExportDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const transferFailure = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        exporting: page.data.packageExporting,
        backupCount: page.data.localBackupFileCount,
      };

      wx.chooseMessageFile = (options) => {
        calls.push({ api: "chooseMessageFile", outcome: "fail", extension: options.extension });
        options.fail({ errMsg: "chooseMessageFile:fail cancel" });
        if (options.complete) options.complete({});
      };
      await page.importDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const chooseFailure = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        hasPendingPackage: !!page.pendingImportPackage,
        pendingImportSummary: page.data.pendingImportSummary,
      };

      wx.chooseMessageFile = (options) => {
        const badFilePath = `${wx.env && wx.env.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ""}/mock-wrong-extension.txt`;
        wx.getFileSystemManager().writeFileSync(badFilePath, "not a package", "utf8");
        calls.push({ api: "chooseMessageFile", outcome: "wrong-extension", extension: options.extension });
        options.success({ tempFiles: [{ name: "mock-wrong-extension.txt", path: badFilePath, size: 13 }] });
        if (options.complete) options.complete({});
      };
      await page.importDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const wrongExtensionFailure = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        hasPendingPackage: !!page.pendingImportPackage,
        pendingImportSummary: page.data.pendingImportSummary,
      };

      wx.chooseMessageFile = (options) => {
        const invalidPackagePath = `${wx.env && wx.env.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ""}/mock-invalid.suxx`;
        wx.getFileSystemManager().writeFileSync(invalidPackagePath, "not a restorable package", "utf8");
        calls.push({ api: "chooseMessageFile", outcome: "invalid-package", extension: options.extension });
        options.success({ tempFiles: [{ name: "mock-invalid.suxx", path: invalidPackagePath, size: 24 }] });
        if (options.complete) options.complete({});
      };
      await page.importDataPackage();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const invalidPackageFailure = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        hasPendingPackage: !!page.pendingImportPackage,
        pendingImportSummary: page.data.pendingImportSummary,
      };

      wx.createCanvasContext = () => {
        calls.push({ api: "createCanvasContext" });
        return {
          setFillStyle() {},
          fillRect() {},
          setFontSize() {},
          fillText() {},
          draw(_reserve, callback) {
            calls.push({ api: "canvas.draw" });
            if (callback) callback();
          },
        };
      };
      wx.canvasToTempFilePath = (options) => {
        calls.push({ api: "canvasToTempFilePath", canvasId: options.canvasId });
        options.success({ tempFilePath: `${wx.env && wx.env.USER_DATA_PATH ? wx.env.USER_DATA_PATH : ""}/mock-denied-export.png` });
      };
      wx.saveImageToPhotosAlbum = (options) => {
        calls.push({ api: "saveImageToPhotosAlbum", outcome: "auth-deny", filePath: options.filePath });
        options.fail({ errMsg: "saveImageToPhotosAlbum:fail auth deny" });
      };
      await page.runExportData();
      await new Promise((resolve) => setTimeout(resolve, 500));
      const albumFailure = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        exporting: page.data.exporting,
      };
      wx.openSetting = (options) => {
        calls.push({ api: "openSetting" });
        if (options && options.success) options.success({ authSetting: {} });
      };
      await page.onModalConfirm();
      await new Promise((resolve) => setTimeout(resolve, 300));
      const albumSettingsAction = {
        action: page.data.modalAction,
        title: page.data.modal && page.data.modal.title,
        openedSetting: calls.some((item) => item.api === "openSetting"),
      };

      const result = {
        biometricFailure,
        transferFailure,
        chooseFailure,
        wrongExtensionFailure,
        invalidPackageFailure,
        albumFailure,
        albumSettingsAction,
        calls,
      };
      assertInMiniProgram(result.biometricFailure.enabled === false, "Failed biometric auth should keep quick unlock disabled");
      assertInMiniProgram(result.biometricFailure.pending === false, "Failed biometric auth should reset pending flag");
      assertInMiniProgram(result.transferFailure.title === "数据包已生成，尚未转存", "Transfer failure should show not-transferred state");
      assertInMiniProgram(result.transferFailure.exporting === false, "Transfer failure should reset exporting flag");
      assertInMiniProgram(result.chooseFailure.title === "导入失败", "Choose-message cancel should show import failure");
      assertInMiniProgram(result.chooseFailure.hasPendingPackage === false, "Choose-message cancel should not keep pending package");
      assertInMiniProgram(result.chooseFailure.pendingImportSummary === null, "Choose-message cancel should not keep pending summary");
      assertInMiniProgram(result.wrongExtensionFailure.title === "导入失败", "Wrong extension should show import failure");
      assertInMiniProgram(result.wrongExtensionFailure.hasPendingPackage === false, "Wrong extension should not keep pending package");
      assertInMiniProgram(result.invalidPackageFailure.title === "导入失败", "Invalid .suxx content should show import failure");
      assertInMiniProgram(result.invalidPackageFailure.hasPendingPackage === false, "Invalid .suxx content should not keep pending package");
      assertInMiniProgram(result.albumFailure.action === "albumAuthFailed", "Album auth failure should expose settings action");
      assertInMiniProgram(result.albumFailure.title === "需要相册权限", "Album auth failure title mismatch");
      assertInMiniProgram(result.albumFailure.exporting === false, "Album failure should reset exporting flag");
      assertInMiniProgram(result.albumSettingsAction.openedSetting === true, "Album settings action should call wx.openSetting");
      return result;
    } finally {
      Object.keys(originalApis).forEach((key) => {
        wx[key] = originalApis[key];
      });
    }

    function lastCallTitle(items) {
      const titles = items.filter((item) => item.api === "showToast" && item.title).map((item) => item.title);
      return titles[titles.length - 1] || "";
    }

    function assertInMiniProgram(condition, message) {
      if (!condition) throw new Error(message);
    }
  });
}

async function runVisualAcceptance(miniProgram) {
  const pages = [
    { name: "record", route: "pages/record/index", tab: true, selectors: [".record-page", ".record-top", ".mood-section", ".scene-section"] },
    { name: "calendar", route: "pages/calendar/index", tab: true, selectors: [".calendar-page", ".page-title", ".filter-chip-row", ".calendar-panel"] },
    { name: "review", route: "pages/review/index", tab: true, selectors: [".review-page", ".period-tabs", ".review-period-card"] },
    { name: "profile", route: "pages/profile/index", tab: true, selectors: [".profile-page", ".privacy-panel"] },
    { name: "privacy", route: "pages/privacy/index", tab: false, selectors: [".privacy-page", ".backup-status-card", ".danger-panel"] },
  ];
  const pageChecks = [];

  await miniProgram.reLaunch("/pages/record/index");
  await wait(900);
  const recordInitial = await miniProgram.evaluate(() => {
    const page = getCurrentPages()[getCurrentPages().length - 1];
    page.setData({
      privacyAccepted: true,
      locked: false,
      showLaunchCover: false,
    });
    return queryLayout([".record-page", ".record-top", ".mood-section", ".scene-section"]);

    function queryLayout(selectors) {
      return new Promise((resolve) => {
        const system = wx.getSystemInfoSync();
        const query = wx.createSelectorQuery();
        selectors.forEach((selector) => query.select(selector).boundingClientRect());
        query.exec((rects) => {
          resolve({
            route: getCurrentPages()[getCurrentPages().length - 1].route,
            system,
            rects: selectors.reduce((result, selector, index) => {
              result[selector] = rects[index] || null;
              return result;
            }, {}),
          });
        });
      });
    }
  });
  assert(recordInitial.route === "pages/record/index", "Record first-entry route mismatch");
  assertRect(recordInitial.rects[".record-page"], "Record page should render");
  assertRect(recordInitial.rects[".record-top"], "Record header should render");
  assertRect(recordInitial.rects[".mood-section"], "Mood section should render");
  assertRect(recordInitial.rects[".scene-section"], "Scene section should render");
  assert(recordInitial.rects[".record-page"].width <= recordInitial.system.windowWidth + 1, "Record page should not overflow viewport width");

  const recordBottom = await miniProgram.evaluate(() => new Promise((resolve) => {
    wx.pageScrollTo({ scrollTop: 9999, duration: 0 });
    setTimeout(() => {
      const system = wx.getSystemInfoSync();
      const selectors = [".save-bar", ".save-button", ".record-bottom-spacer"];
      const query = wx.createSelectorQuery();
      selectors.forEach((selector) => query.select(selector).boundingClientRect());
      query.exec((rects) => {
        resolve({
          system,
          rects: selectors.reduce((result, selector, index) => {
            result[selector] = rects[index] || null;
            return result;
          }, {}),
        });
      });
    }, 450);
  }));
  const saveButton = recordBottom.rects[".save-button"];
  const bottomSpacer = recordBottom.rects[".record-bottom-spacer"];
  assertRect(recordBottom.rects[".save-bar"], "Save bar should render near record bottom");
  assertRect(saveButton, "Save button should render near record bottom");
  assertRect(bottomSpacer, "Record bottom spacer should render");
  assert(saveButton.bottom <= recordBottom.system.safeArea.bottom - 48, "Save button should stay above the safe area/tab bar region");
  assert(bottomSpacer.height >= 60, "Record bottom spacer should protect the tab bar area");

  for (const item of pages) {
    if (item.tab) {
      await miniProgram.switchTab(`/${item.route}`);
    } else {
      await miniProgram.reLaunch(`/${item.route}`);
    }
    await wait(900);
    const pageInfo = await miniProgram.evaluate((payload) => {
      const page = getCurrentPages()[getCurrentPages().length - 1];
      if (page && page.setData) {
        page.setData({
          locked: false,
          showLaunchCover: false,
        });
      }
      return new Promise((resolve) => {
        const system = wx.getSystemInfoSync();
        const query = wx.createSelectorQuery();
        payload.selectors.forEach((selector) => query.select(selector).boundingClientRect());
        query.exec((rects) => {
          const tabBar = page && page.getTabBar && page.getTabBar();
          resolve({
            route: page && page.route,
            system,
            tabBar: tabBar ? {
              selected: tabBar.data && tabBar.data.selected,
              listLength: tabBar.data && tabBar.data.list && tabBar.data.list.length,
            } : null,
            rects: payload.selectors.reduce((result, selector, index) => {
              result[selector] = rects[index] || null;
              return result;
            }, {}),
          });
        });
      });
    }, { route: item.route, selectors: item.selectors });
    assert(pageInfo.route === item.route, `${item.name} route mismatch`);
    assert(pageInfo.system.windowWidth > 0 && pageInfo.system.windowHeight > 0, `${item.name} viewport unavailable`);
    item.selectors.forEach((selector) => {
      assertRect(pageInfo.rects[selector], `${item.name} selector ${selector} should render`);
    });
    if (item.tab) {
      assert(pageInfo.tabBar && pageInfo.tabBar.listLength === 4, `${item.name} custom tabBar should render four items`);
    }
    pageChecks.push({
      page: item.name,
      route: item.route,
      tabBar: pageInfo.tabBar,
      selectors: Object.keys(pageInfo.rects).map((selector) => ({
        selector,
        width: pageInfo.rects[selector].width,
        height: pageInfo.rects[selector].height,
      })),
    });
  }

  return {
    pageChecks,
    recordInitial: {
      windowWidth: recordInitial.system.windowWidth,
      windowHeight: recordInitial.system.windowHeight,
      pageWidth: recordInitial.rects[".record-page"].width,
    },
    recordBottom: {
      safeAreaBottom: recordBottom.system.safeArea.bottom,
      saveButtonBottom: saveButton.bottom,
      bottomSpacerHeight: bottomSpacer.height,
    },
  };
}

function assertRect(rect, message) {
  assert(rect && rect.width > 0 && rect.height > 0, message);
}

function withTimeout(promise, timeoutMs, message) {
  let timeoutId;
  const timeout = new Promise((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });
  return Promise.race([promise, timeout]).finally(() => {
    clearTimeout(timeoutId);
  });
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function waitForRoute(miniProgram, route, timeoutMs = 5000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const currentRoute = await miniProgram.evaluate(() => {
      const pages = getCurrentPages();
      const page = pages[pages.length - 1];
      return page && page.route;
    }).catch(() => "");
    if (currentRoute === route) return;
    await wait(100);
  }
  throw new Error(`Timed out waiting for route ${route}`);
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
