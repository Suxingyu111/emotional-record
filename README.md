# 私叙心情本・纯私密情绪日志微信小程序

私叙心情本是一个微信原生小程序形态的本地情绪收纳本，对内保留“私叙”作为短品牌。它不做广场、评论、私信、好友关系或平台内分享，也不提供医疗诊断、心理咨询和疗效承诺；核心目标是让用户用很低成本记录当下感受，并清楚知道数据只留在自己的设备里。

当前实现日期：2026-06-30

## 当前项目状态

- 运行形态：微信原生小程序，根目录为 `miniprogram/`。
- 命名策略：对外小程序名称为“私叙心情本”，应用内品牌短名仍使用“私叙”，Slogan 为“只属于你的情绪小本本”。
- 数据模式：纯本地存储，不登录、不做微信账号绑定或跨设备同步、不初始化 `wx.cloud`。
- 核心能力：极速记录、情绪日历、本地复盘、隐私锁、指纹快捷解锁、本地数据包导出/导入恢复、长图导出、一键销毁、自定义情绪和自定义场景。
- 品牌体验：首次进入记录页会展示启动封面，所有隐私锁屏态复用同一张封面图。
- 加密边界：记录日期、情绪、场景和正文整体加密为 `encryptedPayload` 后写入本地缓存。
- 云端状态：历史 CloudBase 云函数已移除；当前运行时代码禁止 `wx.cloud`、云数据库、网络请求、上传、下载和 WebSocket。
- 验收状态：自动化测试、项目结构检查、JS 语法检查、whitespace 检查、微信开发者工具 CLI 预览和 DevTools automator 运行时冒烟已通过；指纹、相册保存、聊天文件选择和文件转存的微信 API 调用链已通过 DevTools runtime stub 验证，真实手机系统弹窗和授权体验仍需扫码复核。

更完整的阶段说明见 [docs/status/implementation-status.md](docs/status/implementation-status.md)。

## 技术栈与外部文档依据

| 范围 | 当前实现 |
| --- | --- |
| 小程序框架 | 微信原生小程序，`app.json` 启用 `style: "v2"`、`lazyCodeLoading: "requiredComponents"` 和自定义 tabBar |
| 页面与组件 | WXML / WXSS / CommonJS 模块，页面在 `miniprogram/pages/`，共享组件在 `miniprogram/components/` |
| 本地存储 | `wx.setStorageSync` / `wx.getStorageSync` / `wx.removeStorageSync` |
| 加密 | 内置 `miniprogram/vendor/crypto-js.js`，AES-CBC + HMAC-SHA256，口令使用 PBKDF2 派生 |
| 随机数 | 优先使用 Web Crypto，其次使用微信 `wx.getRandomValues` / `UserCryptoManager.getRandomValues`，Node 测试环境回退 `node:crypto` |
| 文件导入导出 | `wx.env.USER_DATA_PATH` 写入 `.suxx` 本机备份，记录本机备份清单，导入时直接用 `FileSystemManager.readFile` 读取最近备份恢复 |
| 生物认证 | 微信 SOTER 能力：`wx.checkIsSupportSoterAuthentication`、`wx.checkIsSoterEnrolledInDevice`、`wx.startSoterAuthentication` |
| 测试 | Node.js 内置 test runner，项目结构脚本 `scripts/check-project.js` |

本文档对照了当前源码、项目文档、Context7 查询到的微信小程序官方文档，以及联网访问确认的官方页面：

- [微信小程序自定义 tabBar](https://developers.weixin.qq.com/miniprogram/dev/framework/ability/custom-tabbar.html)
- [wx.getStorageSync](https://developers.weixin.qq.com/miniprogram/dev/api/storage/wx.getStorageSync.html)
- [wx.startSoterAuthentication](https://developers.weixin.qq.com/miniprogram/dev/api/open-api/soter/wx.startSoterAuthentication.html)
- [wx.getRandomValues](https://developers.weixin.qq.com/miniprogram/dev/api/device/crypto/wx.getRandomValues.html)
- [wx.env.USER_DATA_PATH](https://developers.weixin.qq.com/miniprogram/dev/api/base/wx.env.html)
- [FileSystemManager.saveFile](https://developers.weixin.qq.com/miniprogram/dev/api/file/FileSystemManager.saveFile.html)
- [wx.saveFileToDisk](https://developers.weixin.qq.com/miniprogram/dev/api/file/wx.saveFileToDisk.html)

## 快速开始

### 1. 安装依赖

```bash
npm install
```

当前小程序运行时不依赖 npm 构建产物，`crypto-js` 已作为 `miniprogram/vendor/crypto-js.js` 内置到小程序目录。`npm install` 主要用于锁定本地测试脚本环境。

### 2. 运行自动化检查

```bash
npm test
npm run check
```

建议提交前额外执行：

```bash
find miniprogram scripts tests -type f -name '*.js' -not -path 'miniprogram/vendor/*' -print0 | xargs -0 -n1 node --check
git diff --check
```

`npm run check` 会检查关键页面和服务是否存在、JSON 是否有效、是否误引入云端或网络 API，并确认 `project.config.json` 仍关闭上传 source map。

### 3. 使用微信开发者工具打开

1. 打开微信开发者工具。
2. 导入本仓库根目录。
3. 确认小程序根目录为 `miniprogram/`。
4. 公开仓库中的 `project.config.json` 默认使用 `touristappid` 占位；如需使用自己的小程序账号，在本机 `project.private.config.json` 或微信开发者工具项目设置中填写真实 `appid`。`project.private.config.json` 已被 `.gitignore` 忽略，不应提交。
5. 编译并预览，重点验证记录保存、日历查看、复盘图表、隐私锁、指纹快捷解锁、本地数据包导出/导入、导出相册和一键销毁。

## 产品功能

| 页面 | 路径 | 能力 |
| --- | --- | --- |
| 记录 | `pages/record/index` | 选择情绪、选择场景、输入或零文字保存，默认加密保存在本机，可稍后选择设置本地口令 |
| 日历 | `pages/calendar/index` | 月度情绪色块、日期时间轴、单条记录查看和删除 |
| 复盘 | `pages/review/index` | 周/月/季度聚合，展示趋势、情绪分布、高频场景和温和规则小结 |
| 我的 | `pages/profile/index` | 记录成就、隐私与数据入口、自定义情绪、自定义场景 |
| 隐私与数据 | `pages/privacy/index` | 本地隐私状态、本地隐私锁、指纹快捷解锁、本地数据包导出/导入恢复、长图导出、一键销毁 |

底部自定义导航只包含“记录、日历、复盘、我的”。“隐私与数据”是普通页面，从“我的”页进入，不出现在 `tabBar.list`。

## 数据与隐私边界

```mermaid
flowchart TD
  A["用户在记录页选择情绪、场景并输入正文"] --> B["页面层做长度、字符和高危表达提示"]
  B --> C["services/local 获取或恢复本机会话密钥"]
  C --> D["utils/privacyCrypto 加密正文和完整记录 payload"]
  D --> E["services/entries 写入 wx 本地缓存索引与记录分片"]
  E --> F["日历和复盘读取本机缓存并解密展示"]
  F --> G["导出长图时明文绘制到系统相册"]
  E --> H["导出 .suxx 加密数据包为本机备份"]
  H --> I["从最近本机备份覆盖恢复本机缓存"]
  E --> J["一键销毁清理小程序本机缓存"]
```

关键边界：

- 记录只保存在当前设备的微信小程序本地缓存中。
- 本地缓存索引只保存记录 id；单条记录分片只保存 `_id` 和 `encryptedPayload`，不会明文保存 `date`、`moodLabel`、`plainText`。
- 本地口令由用户自行选择是否设置；未设置时记录仍会用本机 `sixu_local_secret` 加密保存，设置 6-32 位口令后会迁移为 `sixu_wrapped_secret` 包裹密钥。
- 纯数字口令允许，但仍建议用户设置更难猜的内容；口令默认 PBKDF2 迭代数为 `10000`。
- 开启指纹快捷解锁后，后台返回可在当前小程序进程内复用会话密钥；冷启动、微信回收进程、清空缓存、卸载或换机后仍需口令恢复。
- 忘记口令时不会找回旧口令；如果当前会话仍可用指纹验证，可重设新口令，否则只能清空本机数据重新开始。
- `.suxx` 本地数据包包含加密记录、自定义标签、隐私状态和口令包裹后的正文密钥，不包含明文正文；有记录但尚未设置本地口令时，导出前会要求先设置口令，导入新设备后使用原口令解锁。
- 微信手机端没有官方通用 API 可以把任意 `.suxx` 文件静默保存到系统下载目录；当前导出会先写入小程序文件空间，再调起微信文件转存入口，用户需主动保存到文件传输助手或自己的聊天；新手机导入时从聊天文件选择 `.suxx`，并限制 2MB 文本体积。
- 导出长图会把明文保存到系统相册；一键销毁只能清理小程序本机缓存，不能删除已经保存到相册里的图片。
- 本机缓存容量不足或写入失败时，页面会提示先导出备份或删除旧记录；用户清缓存、卸载或换机仍可能导致没有备份的数据无法恢复。
- 小程序不上传正文，不做云端内容审核；本地只对自伤、轻生和强暴力表达给出温和暂停提示。

本地数据契约见 [docs/api/local-data.md](docs/api/local-data.md)。历史云函数移除说明见 [docs/api/cloud-functions.md](docs/api/cloud-functions.md)。

## 源码阅读路线

```mermaid
flowchart LR
  A["miniprogram/app.json"] --> B["页面注册、窗口样式、自定义 tabBar"]
  B --> C["miniprogram/pages/*"]
  C --> D["miniprogram/services/entries.js"]
  C --> E["miniprogram/services/local.js"]
  D --> F["miniprogram/utils/privacyCrypto.js"]
  D --> G["miniprogram/utils/stats.js"]
  C --> H["miniprogram/components/sixu-modal"]
  B --> I["miniprogram/custom-tab-bar"]
  F --> J["tests/*.test.js"]
  G --> J
```

建议按这个顺序读：

1. `miniprogram/app.json`：确认页面列表、四个底部 tab、自定义 tabBar 和懒加载配置。
2. `miniprogram/app.js`：理解启动和切后台时的隐私锁处理，以及 `privacyVersion`。
3. `miniprogram/pages/record/index.js`：看主流程怎样写入本地隐私状态、口令设置、记录保存和本地提示。
4. `miniprogram/services/entries.js`：看 `sixu_entries` 索引、`sixu_entry_{id}` 分片、整体加密、排序、删除和旧格式兼容。
5. `miniprogram/services/local.js`：看本地口令、正文密钥包裹、锁定态、SOTER 生物认证和自定义标签。
6. `miniprogram/utils/privacyCrypto.js`：看 AES-CBC、HMAC、PBKDF2、安全随机数和旧密文兼容。
7. `miniprogram/utils/stats.js` / `miniprogram/utils/reviewCharts.js`：看复盘数据聚合和图表数据转换。
8. `tests/*.test.js`：从测试反推当前业务边界，尤其是隐私、导出、导航、输入治理和 UI token。

## 目录结构

```text
.
├── README.md
├── package.json
├── project.config.json
├── scripts/
│   ├── check-project.js
│   └── generate-sixu-assets.js
├── tests/
├── docs/
│   ├── api/
│   ├── design/
│   └── status/
└── miniprogram/
    ├── app.js
    ├── app.json
    ├── app.wxss
    ├── custom-tab-bar/
    ├── components/
    ├── pages/
    ├── services/
    ├── utils/
    ├── images/sixu/
    └── vendor/crypto-js.js
```

## 设计与素材

当前 UI 方向是“明亮晨光 + 柔软私密 + 轻快记录”。设计规范和素材说明分别在：

- [docs/design/sixu-design-system.md](docs/design/sixu-design-system.md)
- [docs/design/sixu-private-emotion-journal-design.md](docs/design/sixu-private-emotion-journal-design.md)
- [docs/design/sixu-ui-mockups.html](docs/design/sixu-ui-mockups.html)
- [miniprogram/images/sixu/README.md](miniprogram/images/sixu/README.md)

如需重生成图标和背景素材：

```bash
node scripts/generate-sixu-assets.js
```

注意：微信小程序 WXSS 不能直接通过本地 `/images/...` 路径引用背景图。当前页面背景、纸笺纹理和光感效果已改为 WXSS 渐变与重复线条；功能图标继续通过 WXML `<image/>` 引用本地 PNG。

## 常见开发任务

### 新增或调整页面

- 先更新 `miniprogram/app.json` 的 `pages` 或 `tabBar.list`。
- 为页面补齐 `.js`、`.json`、`.wxml`、`.wxss`。
- 如果是 tab 页，需要接入 `miniprogram/utils/tabBar.js` 同步选中态。
- 同步测试、状态文档和必要的设计说明。

### 调整本地数据字段

- 修改 `miniprogram/services/entries.js` 和相关工具函数。
- 兼容旧本地缓存格式，避免用户已有记录无法读取。
- 同步 [docs/api/local-data.md](docs/api/local-data.md)。
- 补充或更新 `tests/local-entries.test.js`、`tests/crypto.test.js`、`tests/stats.test.js` 等相关测试。

### 重新引入云端能力

当前默认不能直接恢复旧 CloudBase 方案。重新引入云端能力前，必须重新设计：

- 登录态与用户身份。
- 记录、导出、复盘、销毁等接口契约。
- 权限、数据隔离、软删除、审计日志和隐私说明。
- 端到端测试、接口文档和状态文档。

## 验证清单

本地可执行：

```bash
npm test
npm run check
find miniprogram scripts tests -type f -name '*.js' -not -path 'miniprogram/vendor/*' -print0 | xargs -0 -n1 node --check
git diff --check
```

完整自动化验收可执行：

```bash
npm run verify:acceptance
```

该命令会依次运行自动化测试、项目结构检查、设计方案覆盖校验、JS 语法检查、隐私边界扫描、`project.config.json` guard、`git diff --check`、上传包同步和 DevTools runtime 验收。微信开发者工具需要已开启服务端口和 automator；只跑本地与上传包检查时可执行：

```bash
npm run verify:acceptance -- --skip-devtools
```

`npm run verify:design-plan` 会静态检查下一阶段设计方案五个实施阶段对应的页面、服务方法、测试、文档、隐私边界和验收入口是否齐备，作为 `verify:acceptance` 的前置门禁。

`npm run verify:devtools` 会连接 `ws://127.0.0.1:9420`，在 DevTools 运行时验证记录保存、日历筛选/删除、记录编辑、复盘切换、`.suxx` 导出、导入预览、长图保存调用链、一键销毁、后台锁定和指纹/文件/相册相关 API 调用链；同时覆盖指纹取消、文件转存失败、聊天文件选择取消、错误扩展名、破损 `.suxx`、相册授权拒绝和打开相册设置等失败/恢复分支，并补充页面关键模块、四入口自定义 tabBar 和记录页保存按钮安全区的几何验收。脚本会先快照本地 storage，结束后恢复，不保留临时记录。

真机或微信开发者工具需要人工确认：

- 首次进入记录页不再弹出隐私确认，记录默认加密保存在本机。
- 设置 6-32 位本地口令后保存记录。
- 切后台后记录、日历、复盘、我的、隐私页是否锁定。
- 开启指纹后，后台返回是否可快捷解锁。
- 冷启动或微信回收进程后，是否需要口令恢复正文密钥。
- 日历查看、删除记录和复盘图表是否符合预期。
- 导出 `.suxx` 后是否打开微信文件转存入口，并能从聊天文件选择 `.suxx` 导入恢复。
- 导出长图是否完整分页保存到相册，且授权提示清晰。
- 一键销毁是否只清理小程序本机缓存，并保留“不会删除相册图片”的提示。

## 当前限制与下一步

- 已通过微信开发者工具 CLI 预览和 automator 运行时冒烟；尚未完成扫码真机实操。
- 保存相册授权、SOTER 生物认证、聊天文件选择和文件转存的页面调用链已在 DevTools runtime stub 中验证；真实系统弹窗、用户取消/拒绝和微信聊天文件面板体验仍需真机复核。后台锁定已完成 DevTools 运行时模拟，仍建议真机复核。
- 当前隐私锁是本地口令 + 同会话指纹快捷解锁，尚未实现 3x3 手势图案锁。
- 当前复盘只做本机聚合统计，不提供 AI 小结，也不会上传日记正文。
- 本地缓存不是云备份；清空微信缓存、卸载小程序或换机后，历史记录和本地密钥可能无法恢复。

## 文档索引

- [本地数据接口文档](docs/api/local-data.md)
- [云函数接口移除说明](docs/api/cloud-functions.md)
- [实现状态文档](docs/status/implementation-status.md)
- [Design System 规范](docs/design/sixu-design-system.md)
- [产品设计方案](docs/design/sixu-private-emotion-journal-design.md)
- [UI 设计板](docs/design/sixu-ui-mockups.html)
- [UI 素材说明](miniprogram/images/sixu/README.md)
