# 私叙 UI 图片素材

本目录由 `scripts/generate-sixu-assets.js` 生成，风格对应 `docs/design/sixu-design-system.md` 和 `docs/design/sixu-ui-mockups.html`。

- `icons/*.png`：96x96 透明背景 PNG 图标，每个图标单独一个文件。
- `icons/svg/*.svg`：对应 SVG 源文件，便于后续改色或重导出。
- `backgrounds/svg/*.svg`：背景源文件；对应 PNG 不放入小程序运行包，避免图片资源总量超过微信开发者工具 200KB 代码质量线。
- `brand/sixu-moodbook-cover-720.jpg`：私叙心情本启动封面和锁屏封面运行图，高清设计源保存在 `docs/design/brand/`。
- `manifest.json`：素材清单。

如需调整色值或尺寸，请修改生成脚本后重新运行。

对外头像/应用图标候选位于 `docs/design/brand/`，不放入 `miniprogramRoot`，避免真机调试包体积超过 2MB。
