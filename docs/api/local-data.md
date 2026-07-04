# 私叙本地数据接口文档

日期：2026-06-28

## 通用说明

- 调用范围：仅小程序端本地服务，入口为 `miniprogram/services/entries.js` 和 `miniprogram/services/local.js`。
- 存储方式：使用微信小程序本地缓存 `wx.setStorageSync`、`wx.getStorageSync`、`wx.removeStorageSync`。
- 登录要求：不需要登录认证，不依赖 `openid`，不调用 `wx.cloud`。
- 数据边界：记录只保存在当前设备的微信小程序缓存中，不上传云数据库或云存储，不跨设备同步。
- 隐私边界：记录日期、情绪、场景和正文会整体加密为 `encryptedPayload` 后按单条记录分片写入本地缓存；`sixu_entries` 仅作为记录索引，开启隐私锁后，正文密钥会被口令派生密钥包裹保存；导出长图会把明文绘制到系统相册。
- 本地数据包边界：隐私页可导出 `.suxx` 本地加密数据包，包含加密记录、口令包裹后的密钥材料、自定义标签和部分设置状态；数据包不包含明文正文，也不上传网络。
- 输入边界：私密正文只做本地长度和高危表达提示，不上传云端审核；自定义情绪和自定义场景属于结构化短标签，会在页面层和服务层同时做长度、字符、链接、联系方式和推广内容校验。
- 恢复限制：清空微信缓存、卸载小程序或更换设备后，历史记录和本地密钥可能无法恢复。
- 销毁边界：一键销毁只清理小程序本机缓存，不能删除已经保存到系统相册的导出图片。

## 本地缓存键

| 键名 | 用途 | 内容 |
| --- | --- | --- |
| `sixu_entries` | 本地记录索引 | 记录 manifest，格式为 `{ version: 2, ids: string[] }`；兼容读取旧版数组并自动迁移 |
| `sixu_entry_{id}` | 单条本地记录分片 | 仅包含 `_id` 和 `encryptedPayload` 的本机加密记录对象 |
| `sixu_local_secret` | 未开启隐私锁时的本地正文密钥 | 用户未设置本地口令时用于加密和解密本机记录；设置口令后会迁移到 `sixu_wrapped_secret` 并移除 |
| `sixu_wrapped_secret` | 开启隐私锁后的正文密钥包裹结果 | 使用口令派生密钥加密后的本地密钥，格式为 `v1:{salt}:{iterations}:{cipher}` |
| `sixu_privacy_accepted` | 本地隐私状态 | 记录页首次进入或保存时自动写入的版本号与时间 |
| `sixu_lock_hash` | 旧版隐私锁口令摘要 | 仅用于兼容旧数据；新设置口令后会移除该字段，改由 `sixu_wrapped_secret` 解包校验 |
| `sixu_lock_enabled` | 隐私锁开关 | 布尔值 |
| `sixu_locked` | 当前锁定状态 | 布尔值 |
| `sixu_biometric_enabled` | 指纹快捷解锁 | 布尔值 |
| `sixu_biometric_secret` | 指纹快捷解锁密钥材料 | 仅在本机保存，系统指纹验证通过后用于恢复当前会话正文密钥；不写入 `.suxx` 数据包 |
| `sixu_biometric_secret_token` | 指纹快捷解锁密钥材料令牌 | 仅在本机保存，用于解开 `sixu_biometric_secret`；关闭指纹、导入恢复或清空数据时会移除 |
| `sixu_custom_moods` | 自定义情绪 | 本机自定义标签数组 |
| `sixu_custom_scenes` | 自定义场景 | 本机自定义标签数组 |

## 隐私锁口令性能

- 新设置或重写的隐私锁口令默认使用 `10000` 次 PBKDF2 迭代，优先保证微信小程序端点击解锁速度。
- 新口令要求至少 6 位、最多 32 位，允许纯数字；是否设置由用户决定，记录页保存不再强制弹出口令设置。
- 解锁时如果存在 `sixu_wrapped_secret`，会直接尝试解包正文密钥，并用 64 位 hex 密钥格式校验结果；不再先校验 `sixu_lock_hash` 再解包，避免一次点击触发两次口令派生。
- 历史高迭代材料仍可解锁；首次成功解锁后会在后台把 `sixu_wrapped_secret` 重写为当前默认 `10000` 次材料，并移除旧版 `sixu_lock_hash`，避免后续每次解锁继续卡顿。
- 兼容旧数据：没有 `sixu_wrapped_secret` 的旧锁仍会通过 `sixu_lock_hash` 校验后恢复明文密钥路径。
- 忘记口令时不会找回或展示旧口令；如果已开启指纹快捷解锁，且系统指纹验证通过后能从本机指纹密钥材料恢复 `sessionSecret`，可直接重设新口令并重新写入 `sixu_wrapped_secret`。如果没有开启指纹快捷解锁，不会调起系统指纹认证，会直接告知未开启；如果没有可用密钥材料或指纹验证失败，只能清空本机记录和本地隐私数据后重新开始。
- 设置口令、创建正文密钥、包裹密钥和保存新记录都依赖安全随机数；微信小程序端会等待 `wx.getRandomValues({ length, success })` 或 `wx.getUserCryptoManager().getRandomValues` 回调返回 `randomValues: ArrayBuffer` 后再继续。因此调用 `setLockPasscode` 和 `addEntry` 时必须使用 `await`，不能按同步返回处理。
- `randomValues` 可能来自微信原生运行时，与当前页面脚本不一定共享同一个 `ArrayBuffer` 构造器；随机数归一化必须兼容跨 realm `ArrayBuffer`，不能只依赖 `instanceof ArrayBuffer`。

## 指纹快捷解锁边界

- 开启快捷解锁前必须先设置本地隐私锁口令；口令仍是恢复 `sixu_wrapped_secret` 的根凭据。
- 快捷解锁使用微信小程序 SOTER 生物认证能力，调用 `wx.checkIsSupportSoterAuthentication`、`wx.checkIsSoterEnrolledInDevice` 和 `wx.startSoterAuthentication` 检查并触发系统指纹验证。
- 用户打开快捷解锁开关时，会先用 `wx.startSoterAuthentication` 当场完成一次系统指纹验证；验证成功后才写入 `sixu_biometric_enabled`，并保存 `sixu_biometric_secret` / `sixu_biometric_secret_token` 作为本机快捷解锁材料。用户取消或验证失败时开关保持关闭。
- 旧版本可能只存在 `sixu_biometric_enabled` 而没有 `sixu_biometric_secret` / `sixu_biometric_secret_token`；这种状态下第一次指纹验证无法恢复正文密钥，用户用口令成功解锁一次后会自动补建快捷解锁材料，后续同一指纹即可打开。
- SOTER `success(res)` 只代表 API 调用返回成功；业务层会继续检查 `res.errCode`，只有缺失旧字段或 `errCode === 0` 时才视为系统指纹验证通过。
- 开启快捷解锁后，切后台会进入锁定态；真机返回小程序或小程序冷启动后，用户点击“使用指纹”会先触发系统指纹验证，验证通过后再恢复 `sessionSecret` 并解锁。
- 未开启快捷解锁时，锁屏页“使用指纹”和忘记口令弹窗“验证指纹”都不会调用 `wx.startSoterAuthentication`，而是直接提示还没有开启指纹快捷解锁，避免用户误以为是系统指纹验证失败。
- 清空缓存、卸载或换机后，本机指纹快捷解锁材料会丢失；导入 `.suxx` 数据包后固定关闭指纹快捷解锁，需要用户在新设备上重新开启。

## EntryLocalRecord

单条本地缓存分片中的记录结构：

```ts
interface EntryLocalRecord {
  _id: string;
  encryptedPayload: string;
}
```

`encryptedPayload` 解密后的结构：

```ts
interface EntryEncryptedPayload {
  date: string;
  moodKey: string;
  moodLabel: string;
  moodScore: number;
  moodColor: string;
  sceneKeys: string[];
  encryptedText: string;
  textDigest: string;
  hasText: boolean;
  clientCreatedAt: number;
  createdAt: number;
  updatedAt: number;
  deletedAt: number | null;
}
```

前端展示时会在读取后补充：

```ts
interface EntryViewModel extends EntryEncryptedPayload {
  _id: string;
  plainText: string;
}
```

## addEntry

用途：新增一条本机情绪记录。

权限要求：无需登录；记录默认加密保存在本机，记录页会自动写入本地隐私状态；本地口令为可选设置，允许 6-32 位纯数字或文本。

调用：

```js
await addEntry({
  date: "2026-06-27",
  mood: {
    key: "calm",
    label: "平静",
    score: 1,
    color: "#A9D7F5"
  },
  sceneKeys: ["daily"],
  text: "今天只写给自己"
});
```

请求参数：

| 字段 | 类型 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `date` | `string` | 否 | 当天日期 | 记录日期，格式为 `YYYY-MM-DD` |
| `mood` | `object` | 是 | 无 | 当前选中的情绪对象，需包含 `key`、`label`、`score` 和 `color` |
| `sceneKeys` | `string[]` | 否 | `[]` | 当前选中的场景 key 列表 |
| `text` | `string` | 否 | `""` | 私密正文，最多 1000 个字符；保存前会移除不可见控制字符 |

成功返回：

```ts
EntryViewModel
```

特殊行为：

- `date`、`mood`、`sceneKeys` 和 `text` 会整体加密为 `encryptedPayload` 后写入 `sixu_entry_{id}`，`sixu_entries` 只保存记录 id 索引。
- 新记录加密 IV 来自安全随机数；微信小程序端会异步等待 `wx.getRandomValues` / `UserCryptoManager.getRandomValues` 返回后再写入本地缓存。
- 本地缓存中不保存 `plainText`、`date`、`moodLabel` 或 `encryptedText` 顶层字段。
- 正文输入不做云端内容审核，避免破坏“纯本地私密记录”边界；页面层仅对自伤、轻生或强暴力表达给出暂停提示。
- 正文超过 1000 个字符时，页面层会提示删减；textarea 已设置同等 `maxlength`，服务层仍按规范化后的正文写入。
- `createdAt`、`updatedAt` 和 `clientCreatedAt` 均使用本机时间戳。

错误行为：

- `wx.setStorageSync` 属于同步 API；如果本机缓存容量不足或写入失败，会抛出“本机存储空间不足，请先导出备份或删除旧记录后再试。”或“本机存储写入失败，请稍后再试。”，页面层会展示保存失败提示。
- 加密模块缺失时会抛出“加密模块加载失败”。
- 如果尚未设置本地口令且没有旧版本地密钥，会自动创建 `sixu_local_secret` 并继续保存；用户之后开启隐私锁时，该密钥会被口令包裹迁移为 `sixu_wrapped_secret`。

## updateEntry

用途：编辑一条已有的本机情绪记录。

权限要求：无需登录；如果已开启隐私锁且当前处于锁定状态，必须先完成本机口令或指纹快捷解锁。

调用：

```js
const entry = await updateEntry("entry_1719560000000_abcd", {
  mood: {
    key: "calm",
    label: "平静",
    score: 1,
    color: "#A9D7F5"
  },
  sceneKeys: ["daily", "work"],
  text: "重新整理后的记录"
});
```

请求参数：

| 字段 | 类型 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `id` | `string` | 是 | 无 | 要编辑的记录 `_id` |
| `patch.mood` | `object` | 否 | 原记录情绪 | 新情绪对象，需包含 `key`、`label`、`score` 和 `color` |
| `patch.sceneKeys` | `string[]` | 否 | 原记录场景 | 新场景 key 列表 |
| `patch.text` | `string` | 否 | 原记录正文 | 新正文；页面层继续复用 1000 字符上限、本地归一化和高危表达提示 |

成功返回：

```ts
EntryViewModel
```

特殊行为：

- 只允许修改情绪、场景和正文，不修改 `date`、`clientCreatedAt`、`createdAt` 和记录 `_id`。
- 保存时会重新加密正文和整条 `encryptedPayload`，并刷新 `updatedAt`。
- 本地缓存顶层仍只写入 `{ _id, encryptedPayload }`，不会新增明文 `plainText`、`date`、`moodLabel` 或 `sceneKeys` 字段。
- 编辑页 `pages/record-edit/index` 从日历记录行进入，所有读取、保存和校验都在小程序本机完成。

错误行为：

- 找不到记录时抛出“没有找到这条记录。”。
- 锁定状态下读取旧记录或保存更新会按隐私锁规则失败，页面会提示先解锁。
- 本机缓存容量不足或写入失败时，错误提示与 `addEntry` 一致。

## addCustomMood

用途：新增本机自定义常用情绪标签。

权限要求：无需登录；调用入口位于“我的”页。

调用：

```js
const moods = addCustomMood("安稳");
```

成功返回：

```ts
interface CustomMood {
  key: string;
  label: string;
  score: number;
  color: string;
}

CustomMood[]
```

输入规则：

- `label` 必填，保存前会去除首尾空格并压缩连续普通空格。
- 最多 6 个字符。
- 仅支持中文、英文、数字、普通空格和短横线。
- 禁止链接、手机号、微信号、QQ、广告推广和导流类内容。
- 与已有自定义情绪同名时不重复新增，直接返回现有列表。

错误行为：

- 空标签抛出“写一个情绪名称”。
- 超长标签抛出“常用情绪最多 6 个字。”。
- 链接、联系方式或推广内容抛出“这里适合写简短的个人标签，不要填写链接、联系方式或推广内容。”。
- 非法字符抛出“标签只支持中文、英文、数字、空格和短横线。”。

## addCustomScene

用途：新增本机自定义常用场景标签。

权限要求：无需登录；调用入口位于“我的”页。

调用：

```js
const scenes = addCustomScene("通勤 路上");
```

成功返回：

```ts
interface CustomScene {
  key: string;
  label: string;
}

CustomScene[]
```

输入规则：

- `label` 必填，保存前会去除首尾空格并压缩连续普通空格。
- 最多 8 个字符。
- 仅支持中文、英文、数字、普通空格和短横线。
- 禁止链接、手机号、微信号、QQ、广告推广和导流类内容。
- 与已有自定义场景同名时不重复新增，直接返回现有列表。

错误行为：

- 空标签抛出“写一个场景名称”。
- 超长标签抛出“常用场景最多 8 个字。”。
- 链接、联系方式或推广内容抛出“这里适合写简短的个人标签，不要填写链接、联系方式或推广内容。”。
- 非法字符抛出“标签只支持中文、英文、数字、空格和短横线。”。

## listEntries

用途：读取本机未删除记录。

调用：

```js
const entries = await listEntries({
  date: "2026-06-27",
  limit: 100
});
```

参数：

| 字段 | 类型 | 必填 | 默认值 | 说明 |
| --- | --- | --- | --- | --- |
| `date` | `string` | 否 | 无 | 只读取指定日期记录 |
| `limit` | `number` | 否 | `100` | 最多返回条数 |

成功返回：

```ts
EntryViewModel[]
```

特殊行为：

- 读取时会先解密 `encryptedPayload`，再按日期过滤和排序。
- 按 `date desc`、`clientCreatedAt desc` 排序。
- 返回前会用本机密钥解密 `plainText`。
- 当已开启隐私锁且当前处于锁定状态时，读取会抛出“请先使用隐私锁口令解锁”。

## listAllEntries

用途：读取全部本机未删除记录，当前仅用于隐私页长图导出。

调用：

```js
const entries = await listAllEntries();
```

成功返回：

```ts
EntryViewModel[]
```

特殊行为：

- 不使用默认 `100` 条限制。
- 仍会解密本机记录并按时间倒序。
- 仍要求当前隐私锁已解锁。

## exportEncryptedEntries

用途：读取本机加密记录，用于生成 `.suxx` 本地数据包。

调用：

```js
const encryptedEntries = exportEncryptedEntries();
```

成功返回：

```ts
interface EncryptedEntryExport {
  _id: string;
  encryptedPayload: string;
}

EncryptedEntryExport[]
```

特殊行为：

- 只返回 `_id` 和 `encryptedPayload`。
- 不解密正文，不返回 `plainText`、`date`、`moodLabel` 或 `encryptedText` 顶层字段。
- 数据包导出仍需要用户主动确认，页面文案会提示只保存到自己的设备。
- 当本机已有记录但尚未设置本地口令时，隐私页会先要求设置口令，再导出可恢复的数据包。

## restoreEncryptedEntries

用途：将 `.suxx` 数据包中的加密记录恢复写入本机分片缓存。

调用：

```js
const restoredCount = restoreEncryptedEntries(dataPackage.entries);
```

成功返回：

```ts
number
```

特殊行为：

- 只接受 `{ _id, encryptedPayload }` 结构，忽略其他字段。
- 调用方必须先完成数据包解析和二次确认；隐私页导入流程会先解析完整数据包，通过后再覆盖当前本机数据。
- 隐私页读取用户选择的 `.suxx` 文本时限制为 2MB 以内，超过后提示用户保留有效的小体积备份，避免异常文件导致解析卡顿。
- 该函数只恢复记录内容，并写入 `sixu_entries` 索引和 `sixu_entry_{id}` 分片；本地隐私状态、口令包裹密钥和自定义标签由 `restoreLocalExportState` 恢复。

## getLocalExportState

用途：读取可以写入 `.suxx` 本地数据包的隐私与配置状态。

调用：

```js
const localState = getLocalExportState();
```

成功返回：

```ts
interface LocalExportState {
  privacyAccepted: null | {
    version: string;
    acceptedAt: number;
  };
  settings: {
    lockEnabled: boolean;
    locked: boolean;
    hasPasscode: boolean;
    biometricEnabled: boolean;
  };
  customMoods: CustomMood[];
  customScenes: CustomScene[];
  wrappedSecret: string;
  hasLegacyPlainSecret: boolean;
}
```

特殊行为：

- `wrappedSecret` 是口令包裹后的正文密钥材料，仍需要用户口令才可恢复记录正文。
- 不导出当前 JS 会话中的 `sessionSecret`。
- 如果检测到旧版本地明文密钥，只在 `hasLegacyPlainSecret` 中标记，不把旧明文密钥写入数据包。

## restoreLocalExportState

用途：将 `.suxx` 数据包中的本地隐私状态、设置状态、自定义标签和口令包裹密钥恢复写入本机。

调用：

```js
restoreLocalExportState(dataPackage);
```

请求参数：

```ts
interface LocalDataPackageRestoreState {
  privacyAccepted: LocalExportState["privacyAccepted"];
  settings: LocalExportState["settings"];
  customMoods: CustomMood[];
  customScenes: CustomScene[];
  wrappedSecret: string;
}
```

特殊行为：

- 会先清理旧的本地隐私状态、口令材料、隐私锁开关和自定义标签，再写入数据包内容。
- 如果数据包包含 `wrappedSecret`，恢复后会设置为锁定态，用户需要输入导出时使用的原本地口令才能读取记录正文。
- `biometricEnabled` 和 `sixu_biometric_secret` / `sixu_biometric_secret_token` 不跨设备恢复，导入后固定关闭；新手机需要重新通过系统指纹设置。
- 不恢复旧版 `sixu_local_secret` 明文密钥；缺少 `wrappedSecret` 且包含记录的数据包会被解析流程拒绝。

## 隐私页备份中心与导入预览

用途：把 `.suxx` 本地加密数据包从单个按钮能力升级为可理解、可检查的本机备份中心。

页面入口：

- `pages/privacy/index`
- 导出入口：`runExportDataPackage()`
- 导入入口：`importDataPackage()` -> `runImportDataPackage()`

页面状态：

```ts
interface LocalBackupCenterState {
  recentBackup: null | {
    fileName: string;
    createdAt: number;
    path: string;
  };
  backupAdviceText: string;
  localBackupFileCount: number;
  pendingImportSummary: null | {
    fileName: string;
    entryCount: number;
    exportedAtText: string;
  };
}
```

特殊行为：

- 备份中心只读取本机已登记的 `.suxx` 文件清单，不扫描用户聊天、网盘或系统目录。
- 导出成功后会刷新最近备份、备份数量和备份建议；页面仍会调起微信文件转存入口，由用户主动保存到自己的聊天或设备。
- 导入 `.suxx` 后会先解析数据包并生成预览摘要，确认弹窗展示文件名、记录数和导出时间；用户确认后才覆盖当前本机数据。
- 导入恢复仍只处理当前小程序本机缓存；不会上传云端，也不会和微信账号绑定同步。
- 导入完成后指纹快捷解锁固定关闭，需要用户在当前设备重新开启。

## softDeleteEntry

用途：删除一条本机记录。

调用：

```js
const result = await softDeleteEntry(entryId);
```

成功响应：

```ts
interface SoftDeleteResult {
  stats: {
    updated: number;
  };
}
```

特殊行为：

- 找到记录时会从 `sixu_entries` 索引中移除该 id，并删除对应 `sixu_entry_{id}` 分片，不保留本地墓碑。
- 找不到记录时返回 `stats.updated = 0`。

## clearAllEntries

用途：清空全部本机记录。

调用：

```js
clearAllEntries();
clearLocalPrivateData();
```

特殊行为：

- `clearAllEntries()` 会移除 `sixu_entries` 索引和当前索引内登记的 `sixu_entry_{id}` 分片。
- `clearLocalPrivateData()` 会移除本地隐私状态、旧版本地密钥、被口令包裹的密钥、指纹快捷解锁材料、隐私锁、自定义情绪和自定义场景。
- 隐私页“一键销毁全部数据”会同时调用这两个能力。
- 一键销毁不能删除已经保存到系统相册的导出图片，页面文案会明确提示该边界。

## 前端页面使用关系

- `pages/record/index`：调用 `addEntry` 保存记录；也可调用 `addCustomScene` 在记录页快捷新增自定义场景；会调用 `listEntries({ limit: 30 })` 从最近本机记录实时计算最多 4 个“最近常用”场景，不新增缓存键，不上传正文；保存成功后只提供“再记一条”和“查看今天”两个本机内动作。
- `pages/calendar/index`：调用 `listEntries` 展示日历和记录，支持月份切换、按全部/有文字/情绪/场景筛选，调用 `softDeleteEntry` 删除单条记录，并可跳转到 `pages/record-edit/index` 编辑记录。
- `pages/record-edit/index`：调用 `listEntries` 读取目标记录，调用 `updateEntry` 重写情绪、场景和正文。
- `pages/review/index`：调用 `listEntries` 后在本地聚合周/月/季度统计，并通过 `createCombinationInsights` 和 `createYearPixelGrid` 生成“情绪 + 场景”组合观察与年度情绪色块；这些统计结构不包含日记明文。
- `pages/profile/index`：调用 `listEntries` 计算总记录数、活跃天数和连续记录天数；读取 `sixu_local_data_package_files` 展示最近备份提示，只作为隐私入口状态，不扫描系统目录或聊天文件。
- `pages/privacy/index`：受本地隐私锁保护；调用 `exportEncryptedEntries` 和 `getLocalExportState` 生成 `.suxx` 本地加密数据包，写入 `wx.env.USER_DATA_PATH` 并登记本机备份清单，然后调用微信文件转存入口，引导用户保存到文件传输助手或自己的聊天，勿发送给他人；备份中心会基于 `exportEncryptedEntries().length` 展示本机记录数；导入时从聊天文件中选择 `.suxx`，先限制 2MB 文本体积，再展示导入预览摘要，用户确认后使用 `restoreEncryptedEntries` 和 `restoreLocalExportState` 覆盖恢复到当前设备；调用 `listAllEntries` 生成保存到系统相册的明文长图；调用 `clearAllEntries` 销毁本机记录。保存相册时会区分微信隐私授权失败和相册权限失败，分别给出确认隐私指引或打开设置的提示。

## 不再使用的云端能力

当前小程序运行时不再调用云函数，历史 `cloudfunctions/` 可部署目录、环境列表和上传脚本已经移除。云函数移除说明见 [云函数接口移除说明](cloud-functions.md)。
