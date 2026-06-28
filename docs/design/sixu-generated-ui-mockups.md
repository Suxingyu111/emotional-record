# 私叙 UI 页面设计图交付说明

日期：2026-06-28

## 设计依据

本次设计图基于当前微信原生小程序代码和设计文档生成，覆盖 `miniprogram/app.json` 中登记的五个页面：

- `pages/record/index`：记录页
- `pages/calendar/index`：日历页
- `pages/review/index`：复盘页
- `pages/profile/index`：我的页
- `pages/privacy/index`：隐私与数据页

视觉方向沿用当前项目已落地的“明亮晨光 + 柔软私密 + 轻快记录”体系：奶白和浅桃作为页面底色，珊瑚色作为主行动色，清新绿用于安全和确认状态，明亮浅蓝用于复盘观察，红棕仅用于危险操作。

## 设计图

### 全页面 UI 设计板

文件：[`mockups/sixu-all-pages-ui-board.png`](mockups/sixu-all-pages-ui-board.png)

覆盖范围：

- 记录页：日期、隐私标识、情绪选择、场景标签、私密文字、固定保存按钮。
- 日历页：月度情绪点阵、选中日期、当天记录列表、删除入口。
- 复盘页：周期切换、核心指标、趋势图、情绪分布、场景分布。
- 我的页：记录统计、隐私入口、本地锁状态、自定义情绪、自定义场景。
- 隐私与数据页：隐私确认、数据边界、隐私锁开关、导出、保存到相册、销毁。

### 关键状态 UI 设计板

文件：[`mockups/sixu-key-states-ui-board.png`](mockups/sixu-key-states-ui-board.png)

覆盖范围：

- 本地锁定态。
- 首次使用隐私确认弹窗。
- 保存成功与输入状态。
- 导出记录确认。
- 销毁全部数据确认。

## 注意事项

这些设计图由内置 `image_gen` 生成，适合用于视觉方向评审、页面层级对齐和后续 UI 迭代参考。图片中的少量小字可能存在生成式图片常见的字形或文案误差，最终落地时应以当前 WXML、WXSS、`docs/design/sixu-design-system.md` 和 `docs/design/sixu-private-emotion-journal-design.md` 为准。
