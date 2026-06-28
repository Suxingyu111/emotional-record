# 私叙云函数接口移除说明

日期：2026-06-27

当前状态：已移除可部署云函数代码。

私叙当前产品形态是纯本地微信小程序：不做登录认证，不初始化 `wx.cloud`，不上传云数据库或云存储，也不通过云函数处理记录、导出、复盘或销毁。

历史 CloudBase 方案中的以下函数已经从项目可部署路径删除：

- `getUserState`
- `aggregateStats`
- `generateSummary`
- `checkContentSafety`
- `destroyAllData`
- `submitFeedback`
- `exportEntries`

当前前端联调和后续开发以 [本地数据接口文档](local-data.md) 为准。若后续重新引入云端能力，需要重新完成接口设计、权限规则、隐私说明、自动化测试和状态文档更新，不能复用旧方案作为默认实现。
