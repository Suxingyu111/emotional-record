const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const assert = require("node:assert/strict");

const root = path.resolve(__dirname, "..");

function read(relativePath) {
  return fs.readFileSync(path.join(root, relativePath), "utf8");
}

test("applies bright Sixu design tokens and generated assets to mini program UI", () => {
  const appWxss = read("miniprogram/app.wxss");
  const appJson = read("miniprogram/app.json");
  const recordWxss = read("miniprogram/pages/record/index.wxss");
  const profileWxss = read("miniprogram/pages/profile/index.wxss");
  const tabWxml = read("miniprogram/custom-tab-bar/index.wxml");
  const tabJs = read("miniprogram/custom-tab-bar/index.js");
  const tabWxss = read("miniprogram/custom-tab-bar/index.wxss");
  const pageJsonFiles = [
    "miniprogram/pages/record/index.json",
    "miniprogram/pages/calendar/index.json",
    "miniprogram/pages/review/index.json",
    "miniprogram/pages/profile/index.json",
    "miniprogram/pages/privacy/index.json",
  ];
  const privacyWxml = read("miniprogram/pages/privacy/index.wxml");
  const privacyWxss = read("miniprogram/pages/privacy/index.wxss");
  const profileWxml = read("miniprogram/pages/profile/index.wxml");
  const recordWxml = read("miniprogram/pages/record/index.wxml");
  const calendarWxml = read("miniprogram/pages/calendar/index.wxml");
  const reviewWxml = read("miniprogram/pages/review/index.wxml");
  const modalWxml = read("miniprogram/components/sixu-modal/index.wxml");
  const modalWxss = read("miniprogram/components/sixu-modal/index.wxss");

  assert.match(appWxss, /#fffdf8/i);
  assert.match(appWxss, /#ff8a65/i);
  assert.match(appWxss, /#6fb184/i);
  assert.match(appWxss, /#6f93c4/i);
  assert.match(appJson, /"navigationStyle":\s*"custom"/);
  assert.doesNotMatch(appWxss, /#7b4b2d/i);
  assert.doesNotMatch(appWxss, /#54637b/i);
  assert.doesNotMatch(appWxss, /url\(["']?\/images\//);
  assert.doesNotMatch(recordWxss, /url\(["']?\/images\//);
  pageJsonFiles.forEach((relativePath) => {
    const pageJson = read(relativePath);
    assert.match(pageJson, /\.\.\/\.\.\/components\/sixu-modal\/index/);
    assert.doesNotMatch(pageJson, /sixuModal/);
  });

  assert.match(tabWxml, /<image[^>]+class="tab-icon"/);
  assert.match(tabWxml, /aria-label="\{\{item\.text\}\}"/);
  assert.match(tabWxml, /role="button"/);
  assert.doesNotMatch(tabWxml, /tab-text/);
  assert.match(tabJs, /tab-record\.png/);
  assert.match(tabJs, /tab-record-active\.png/);
  assert.match(tabJs, /tab-calendar\.png/);
  assert.match(tabJs, /tab-review-active\.png/);
  assert.match(tabJs, /tab-profile-active\.png/);
  assert.match(tabWxss, /\.tab-item\.is-active\s*\{[^}]*#f26f5e/s);
  assert.doesNotMatch(tabWxss, /\.tab-item\.is-active\s*\{[^}]*background:/s);
  assert.doesNotMatch(tabWxss, /\.tab-item\.is-active::after/);
  assert.doesNotMatch(tabWxss, /\.tab-text/);
  assert.match(tabWxss, /backdrop-filter:\s*blur\(24rpx\)/);
  assert.match(tabWxss, /\.tab-bar\s*\{[^}]*min-height:\s*124rpx/s);
  assert.match(tabWxss, /\.tab-item\s*\{[^}]*min-height:\s*104rpx/s);
  assert.match(tabWxss, /\.tab-icon\s*\{[^}]*width:\s*76rpx/s);
  assert.match(tabWxss, /\.tab-item\.is-active \.tab-icon\s*\{[^}]*opacity:\s*1/s);
  assert.doesNotMatch(read("miniprogram/images/sixu/icons/svg/tab-record-active.svg"), /<rect x="12"/);
  assert.match(read("miniprogram/images/sixu/icons/svg/tab-record-active.svg"), /stroke="#F26F5E"/);
  assert.match(read("miniprogram/images/sixu/icons/svg/tab-record.svg"), /<path d="M28 20h35/);
  assert.match(read("miniprogram/images/sixu/icons/svg/tab-calendar.svg"), /<rect x="25" y="30" width="46" height="43" rx="7"/);
  assert.match(read("miniprogram/images/sixu/icons/svg/tab-review.svg"), /<path d="M26 45l16-15/);
  assert.match(read("miniprogram/images/sixu/icons/svg/tab-profile.svg"), /<circle cx="48" cy="29" r="12"/);

  assert.match(privacyWxml, /shield\.png/);
  assert.match(privacyWxml, /export\.png/);
  assert.match(privacyWxml, /destroy\.png/);
  assert.match(profileWxml, /privacy-lock\.png/);
  assert.doesNotMatch(profileWxml, /用户反馈|提交反馈|feedback\.png|feedback-panel|feedback-input/);
  assert.doesNotMatch(read("miniprogram/pages/profile/index.js"), /submitFeedback|sendFeedback|onFeedbackInput|feedbackSuccess|submitting|feedback:/);
  assert.doesNotMatch(profileWxss, /feedback-panel|feedback-input|feedback-button|feedback-mark/);

  [recordWxml, calendarWxml, reviewWxml, privacyWxml, profileWxml].forEach((wxml) => {
    assert.match(wxml, /<sixu-modal/);
  });
  assert.match(modalWxml, /sixu-modal-mask/);
  assert.doesNotMatch(modalWxml, /showPasscode|sixu-passcode-dots/);
  assert.match(modalWxml, /showProgress/);
  assert.match(modalWxss, /#fff7ef/i);
  assert.match(modalWxss, /#eaf7ec/i);
  assert.match(modalWxss, /#eef6ff/i);
  assert.match(modalWxml, /sixu-modal \{\{modal\.variant \|\| ''\}\}/);
  assert.match(modalWxss, /\.sixu-modal-mask\s*\{[^}]*background:\s*rgba\(27,\s*24,\s*22,\s*0\.48\)/s);
  assert.match(modalWxss, /\.sixu-modal-actions\s*\{[^}]*flex-direction:\s*column-reverse/s);
  assert.match(modalWxss, /\.sixu-modal-button\s*\{[^}]*width:\s*100%/s);
  assert.match(modalWxss, /\.sixu-modal-button\s*\{[^}]*min-width:\s*0/s);
  assert.match(modalWxss, /\.sixu-modal-button\s*\{[^}]*padding:\s*0/s);
  assert.match(recordWxml, /record-toast/);
  assert.match(recordWxml, /record-bottom-spacer/);
  assert.match(recordWxml, /record-top/);
  assert.match(recordWxml, /badge-lock/);
  assert.match(recordWxml, /leaf-sprig/);
  assert.match(recordWxml, /mood-swiper/);
  assert.match(recordWxml, /onMoodPageChange/);
  assert.match(recordWxml, /turnMoodPage/);
  assert.match(recordWxml, /goMoodPage/);
  assert.match(recordWxml, /mood-orb/);
  assert.match(recordWxml, /mood-wave/);
  assert.doesNotMatch(recordWxml, /mood-face/);
  assert.doesNotMatch(recordWxml, /mood-scroll/);
  assert.doesNotMatch(recordWxml, /record-hero/);
  assert.doesNotMatch(recordWxml, /mood-color-wash/);
  assert.doesNotMatch(recordWxml, /section-kicker/);
  assert.match(recordWxml, /openCustomSceneModal/);
  assert.match(recordWxml, /\+ 自定义场景/);
  assert.match(recordWxml, /scene-chip \{\{item\.toneClass\}\}/);
  assert.match(read("miniprogram/pages/record/index.js"), /addCustomScene/);
  assert.match(read("miniprogram/pages/record/index.js"), /assignSceneToneClasses/);
  assert.match(read("miniprogram/pages/record/index.js"), /保存好了/);
  assert.match(recordWxml, /maxlength="\{\{textMaxLength\}\}"/);
  assert.match(recordWxml, /journal-counter/);
  assert.match(recordWxml, /mood-pager/);
  assert.match(recordWxml, /mood-page-dots/);
  assert.match(read("miniprogram/pages/record/index.js"), /buildMoodPages/);
  assert.match(read("miniprogram/pages/record/index.js"), /prepareMoodCards/);
  assert.match(read("miniprogram/pages/record/index.js"), /turnMoodPage/);
  assert.match(read("miniprogram/pages/record/index.js"), /goMoodPage/);
  assert.match(recordWxss, /\.mood-swiper\s*\{[^}]*height:\s*344rpx/s);
  assert.match(recordWxss, /\.mood-page-grid\s*\{[^}]*grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/s);
  assert.match(recordWxss, /\.mood-card\s*\{[^}]*min-height:\s*154rpx/s);
  assert.match(recordWxss, /\.mood-page-button\s*\{[^}]*width:\s*52rpx/s);
  assert.match(recordWxss, /\.phrase-card\s*\{[^}]*border:\s*1rpx solid rgba\(229,\s*178,\s*106,\s*0\.62\)/s);
  for (let index = 0; index < 12; index += 1) {
    assert.match(recordWxss, new RegExp(`\\.scene-tone-${index}\\s*\\{`));
  }
  assert.match(recordWxss, /\.scene-chip\.is-selected\s*\{[^}]*border-width:\s*3rpx/s);
  assert.match(recordWxss, /\.scene-chip\.is-selected\s*\{[^}]*box-shadow:\s*0 8rpx 18rpx/s);
  assert.match(recordWxss, /\.scene-chip\.is-selected::before\s*\{[^}]*content:\s*""/s);
  assert.doesNotMatch(recordWxss, /min-height:\s*322rpx/);
  assert.doesNotMatch(recordWxss, /\.mood-face/);
  assert.doesNotMatch(recordWxss, /\.face-eye/);
  assert.doesNotMatch(recordWxss, /flex:\s*0 0 154rpx/);
  assert.match(recordWxss, /\.record-bottom-spacer\s*\{[^}]*height:\s*154rpx/s);
  assert.match(recordWxss, /\.save-button\s*\{[^}]*width:\s*100%/s);
  assert.match(recordWxss, /\.save-bar\s*\{[^}]*margin-top:\s*28rpx/s);
  assert.doesNotMatch(recordWxss, /\.save-bar\s*\{[^}]*position:\s*fixed/s);
  assert.match(calendarWxml, /去记录一次/);
  assert.match(calendarWxml, /changeMonth/);
  assert.match(calendarWxml, /mode="date"/);
  assert.match(calendarWxml, /fields="month"/);
  assert.match(calendarWxml, /changeMonthByPicker/);
  assert.match(calendarWxml, /monthDisplay/);
  assert.match(calendarWxml, /selectedDateLabel/);
  assert.match(calendarWxml, /selectedWeekdayLabel/);
  assert.match(calendarWxml, /timeline-date-card/);
  assert.match(calendarWxml, /entry-time-pill/);
  assert.match(calendarWxml, /day-signal/);
  assert.match(calendarWxml, /entry-swatch/);
  assert.match(calendarWxml, /entry-scenes/);
  assert.match(calendarWxml, /delete-text-button/);
  assert.doesNotMatch(calendarWxml, new RegExp(["mood-" + "face-dot", "mini-" + "eye", "mini-" + "mouth"].join("|")));
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.month-picker\s*\{[^}]*min-width:\s*164rpx/s);
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.day-cell\s*\{[^}]*min-height:\s*90rpx/s);
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.day-signal\s*\{[^}]*height:\s*8rpx/s);
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.entry-swatch\s*\{[^}]*border-radius:\s*10rpx/s);
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.entry-scenes\s*\{[^}]*flex-wrap:\s*wrap/s);
  assert.match(read("miniprogram/pages/calendar/index.wxss"), /\.day-cell\.is-selected \.day-number\s*\{[^}]*background:\s*#6fb184/s);
  assert.match(read("miniprogram/pages/calendar/index.js"), /monthRecordCount/);
  assert.match(read("miniprogram/pages/calendar/index.js"), /monthPickerValue/);
  assert.match(read("miniprogram/pages/calendar/index.js"), /parseMonthPickerValue/);
  assert.match(read("miniprogram/pages/calendar/index.js"), /formatShortDateLabel/);
  assert.match(read("miniprogram/pages/calendar/index.js"), /decorateEntry/);
  assert.match(reviewWxml, /温柔回顾，理解自己，继续前行。/);
  assert.match(reviewWxml, /情绪起伏趋势（0-10 分）/);
  assert.match(reviewWxml, /review-period-card/);
  assert.match(reviewWxml, /bindtap="shiftPeriod"/);
  assert.match(reviewWxml, /periodTitle/);
  assert.match(reviewWxml, /metricDeltas/);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.review-period-card\s*\{[^}]*overflow:\s*hidden/s);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.review-period-arrow\s*\{[^}]*display:\s*flex/s);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.review-period-arrow\s*\{[^}]*min-width:\s*72rpx/s);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.review-period-arrow\s*\{[^}]*max-width:\s*72rpx/s);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.review-period-arrow\s*\{[^}]*padding:\s*0/s);
  assert.match(reviewWxml, /review-lower-grid/);
  assert.match(reviewWxml, /metric-unit/);
  assert.match(reviewWxml, /trendSegments/);
  assert.match(reviewWxml, /trend-segment/);
  assert.match(reviewWxml, /axisLabel/);
  assert.match(reviewWxml, /is-featured/);
  assert.match(reviewWxml, /percentText/);
  assert.doesNotMatch(reviewWxml, /chart-kicker|Mood Mix|Trend/);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.period-tab\.active\s*\{[^}]*#6fb184/s);
  assert.match(read("miniprogram/pages/review/index.wxss"), /\.trend-score\s*\{[^}]*background:\s*#6f9ec6/s);
  assert.match(profileWxml, /本地隐私锁/);
  assert.match(profileWxml, /profile-subtitle/);
  assert.match(profileWxml, /achievement-unit/);
  assert.match(profileWxml, /privacy-panel/);
  assert.doesNotMatch(profileWxml, /lock-setting-row/);
  assert.doesNotMatch(profileWxml, /管理 ›|manage-link/);
  assert.match(profileWxml, /custom-add-tile/);
  assert.match(profileWxml, /bindtap="openMoodModal"/);
  assert.match(profileWxml, /bindtap="openSceneModal"/);
  assert.match(profileWxml, /displayMoodTags/);
  assert.match(profileWxml, /displaySceneTags/);
  assert.match(profileWxml, /about-vase/);
  assert.doesNotMatch(profileWxml, /custom-tile-input|tile-add-button/);
  assert.match(read("miniprogram/pages/profile/index.js"), /openMoodModal/);
  assert.match(read("miniprogram/pages/profile/index.js"), /openSceneModal/);
  assert.match(read("miniprogram/pages/profile/index.js"), /maxlength:\s*6/);
  assert.match(read("miniprogram/pages/profile/index.js"), /maxlength:\s*8/);
  assert.match(profileWxml, /bindtap="deleteMood"/);
  assert.match(profileWxml, /bindtap="deleteScene"/);
  assert.doesNotMatch(profileWxml, /还没有自定义情绪|还没有自定义场景/);
  assert.match(profileWxml, /close\.png/);
  assert.doesNotMatch(profileWxml, /<button class="tag-delete"/);
  assert.match(read("miniprogram/pages/profile/index.js"), /mergeCustomMoods\(customMoods\)\.map/);
  assert.match(read("miniprogram/pages/profile/index.js"), /mergeCustomScenes\(customScenes\)\.map/);
  assert.match(profileWxss, /\.achievement-grid\s*\{[^}]*display:\s*flex/s);
  assert.match(profileWxss, /\.achievement\s*\{[^}]*flex:\s*1 1 0/s);
  assert.match(profileWxss, /\.privacy-panel\s*\{[^}]*display:\s*flex/s);
  assert.match(profileWxss, /\.custom-body\s*\{[^}]*display:\s*flex/s);
  assert.match(profileWxss, /\.custom-add-tile\s*\{[^}]*flex:\s*0 0 126rpx/s);
  assert.match(profileWxss, /\.tag-row\s*\{[^}]*flex:\s*1 1 0/s);
  assert.match(profileWxss, /\.tag-delete\s*\{[^}]*width:\s*34rpx/s);
  assert.match(profileWxss, /\.tag-delete\s*\{[^}]*flex:\s*0 0 34rpx/s);
  assert.match(profileWxss, /\.tag-delete-icon\s*\{[^}]*width:\s*30rpx/s);
  assert.match(privacyWxml, /保存到相册/);
  assert.match(privacyWxml, /导出本地数据包/);
  assert.match(privacyWxml, /privacy-title-row/);
  assert.match(privacyWxml, /data-action-panel/);
  assert.match(privacyWxml, /destroy-small-button/);
  assert.match(privacyWxml, /bindtap="goBack"/);
  assert.match(privacyWxml, /exportDataPackage/);
  assert.match(read("miniprogram/pages/privacy/index.js"), /goBack/);
  assert.match(read("miniprogram/pages/privacy/index.js"), /packageExportConfirm/);
  assert.match(read("miniprogram/pages/privacy/index.js"), /buildLocalDataPackage/);
  assert.match(read("miniprogram/pages/privacy/index.js"), /rememberLocalDataPackageFile/);
  assert.match(privacyWxss, /\.setting-actions\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s*minmax\(0,\s*1fr\)/s);
  assert.match(privacyWxss, /\.setting-actions \.secondary-button\s*\{[^}]*width:\s*100%/s);
  assert.match(privacyWxss, /\.setting-actions \.secondary-button\s*\{[^}]*min-width:\s*0/s);
  assert.match(privacyWxss, /\.setting-actions \.secondary-button\s*\{[^}]*padding:\s*0/s);

  [
    "miniprogram/pages/record/index.js",
    "miniprogram/pages/calendar/index.js",
    "miniprogram/pages/privacy/index.js",
    "miniprogram/pages/profile/index.js",
  ].forEach((relativePath) => {
    assert.doesNotMatch(read(relativePath), /wx\.showModal/);
  });
});
