const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const root = path.resolve(__dirname, "..");
const outRoot = path.join(root, "miniprogram/images/sixu");
const iconDir = path.join(outRoot, "icons");
const iconSvgDir = path.join(iconDir, "svg");
const bgDir = path.join(outRoot, "backgrounds");
const bgSvgDir = path.join(bgDir, "svg");

const palette = {
  brand: "#FF8A65",
  brandStrong: "#F26F5E",
  warmAccent: "#FFB35C",
  safe: "#6FB184",
  safeSoft: "#8FCAA0",
  safeLight: "#EAF7EC",
  review: "#6F93C4",
  reviewSoft: "#91B5DF",
  reviewLight: "#EEF6FF",
  danger: "#9C4F45",
  dangerSoft: "#BE6657",
  dangerLight: "#F8EDEA",
  text: "#2F2925",
  muted: "#8A7A70",
  surfacePeach: "#FFF7EF",
  surfaceWarm: "#FFFCF7",
  paper: "#FFFDF8",
  paperPeach: "#FFF4E8",
  paperMint: "#F5FBF3",
  moodHappy: "#FFD66B",
  moodRelaxed: "#A7DEB1",
  moodCalm: "#A9D7F5",
  moodTired: "#CDBAF0",
  moodAnxious: "#FFB36B",
};

const icons = [
  {
    name: "tab-record",
    color: palette.muted,
    svg: iconRecord,
  },
  {
    name: "tab-record-active",
    color: palette.brandStrong,
    svg: iconRecord,
  },
  {
    name: "tab-calendar",
    color: palette.muted,
    svg: iconCalendar,
  },
  {
    name: "tab-calendar-active",
    color: palette.brandStrong,
    svg: iconCalendar,
  },
  {
    name: "tab-review",
    color: palette.muted,
    svg: iconReview,
  },
  {
    name: "tab-review-active",
    color: palette.brandStrong,
    svg: iconReview,
  },
  {
    name: "tab-profile",
    color: palette.muted,
    svg: iconProfile,
  },
  {
    name: "tab-profile-active",
    color: palette.brandStrong,
    svg: iconProfile,
  },
  {
    name: "privacy-lock",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconLock,
  },
  {
    name: "unlock",
    color: palette.brandStrong,
    bg: palette.surfacePeach,
    svg: iconUnlock,
  },
  {
    name: "shield",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconShield,
  },
  {
    name: "export",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconExport,
  },
  {
    name: "destroy",
    color: palette.danger,
    bg: palette.dangerLight,
    svg: iconDestroy,
  },
  {
    name: "feedback",
    color: palette.review,
    bg: palette.reviewLight,
    svg: iconFeedback,
  },
  {
    name: "custom-mood",
    color: palette.brandStrong,
    bg: palette.surfacePeach,
    svg: iconCustomMood,
  },
  {
    name: "custom-scene",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconCustomScene,
  },
  {
    name: "empty-record",
    color: palette.reviewSoft,
    bg: palette.reviewLight,
    svg: iconEmptyRecord,
  },
  {
    name: "mood",
    color: palette.brandStrong,
    bg: palette.surfacePeach,
    svg: iconMood,
  },
  {
    name: "scene",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconScene,
  },
  {
    name: "trend",
    color: palette.review,
    bg: palette.reviewLight,
    svg: iconTrend,
  },
  {
    name: "distribution",
    color: palette.review,
    bg: palette.reviewLight,
    svg: iconDistribution,
  },
  {
    name: "data",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconData,
  },
  {
    name: "passcode",
    color: palette.brandStrong,
    bg: palette.surfacePeach,
    svg: iconPasscode,
  },
  {
    name: "biometric",
    color: palette.brandStrong,
    bg: palette.surfacePeach,
    svg: iconBiometric,
  },
  {
    name: "success",
    color: palette.safe,
    bg: palette.safeLight,
    svg: iconSuccess,
  },
  {
    name: "warning",
    color: palette.danger,
    bg: palette.dangerLight,
    svg: iconWarning,
  },
  {
    name: "close",
    color: palette.danger,
    bg: palette.dangerLight,
    svg: iconClose,
  },
  {
    name: "arrow-right",
    color: palette.brandStrong,
    svg: iconArrowRight,
  },
];

const backgrounds = [
  {
    name: "page-morning",
    width: 750,
    height: 1624,
    svg: backgroundPageMorning,
  },
  {
    name: "header-ribbon",
    width: 686,
    height: 292,
    svg: backgroundHeaderRibbon,
  },
  {
    name: "empty-state",
    width: 560,
    height: 360,
    svg: backgroundEmptyState,
  },
  {
    name: "modal-soft",
    width: 640,
    height: 420,
    svg: backgroundModalSoft,
  },
  {
    name: "journal-paper",
    width: 686,
    height: 380,
    svg: backgroundJournalPaper,
  },
];

const brandAssets = [
  {
    name: "sixu-moodbook-app-icon",
    source: "docs/design/brand/sixu-moodbook-app-icon-source.png",
    png: "docs/design/brand/sixu-moodbook-app-icon-1024.png",
    preview: "docs/design/brand/sixu-moodbook-app-icon-256.png",
    size: "1024x1024",
    prompt: "私叙心情本小程序图标：珊瑚色私密心情本、心形页、薄荷隐私锁和晨光情绪彩带，无文字。",
  },
  {
    name: "sixu-moodbook-cover",
    source: "docs/design/brand/sixu-moodbook-cover-source.png",
    preview: "docs/design/brand/sixu-moodbook-cover-preview.png",
    runtime: "miniprogram/images/sixu/brand/sixu-moodbook-cover-720.jpg",
    size: "941x1672",
    prompt: "私叙心情本启动封面和锁屏封面：晨光纸面、珊瑚色私密心情本、心形页、薄荷隐私锁和柔和情绪彩带，无文字。",
  },
];

function ensureDirs() {
  [outRoot, iconDir, iconSvgDir, bgDir, bgSvgDir].forEach((dir) => {
    fs.mkdirSync(dir, { recursive: true });
  });
}

function baseIcon({ color, bg, content }) {
  const plate = bg
    ? `<rect x="12" y="12" width="72" height="72" rx="26" fill="${bg}"/>`
    : "";
  return svgWrap(96, 96, `${plate}<g fill="none" stroke="${color}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round">${content}</g>`);
}

function tabIcon({ color, content }) {
  return svgWrap(96, 96, `<g fill="none" stroke="${color}" stroke-width="4.6" stroke-linecap="round" stroke-linejoin="round">${content}</g>`);
}

function svgWrap(width, height, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${content}</svg>`;
}

async function writePng(svg, outPath, size) {
  await sharp(Buffer.from(svg)).resize(size, size, { fit: "contain" }).png().toFile(outPath);
}

async function writeBackgroundPng(svg, outPath, width, height) {
  await sharp(Buffer.from(svg)).resize(width, height, { fit: "cover" }).png().toFile(outPath);
}

function iconRecord(color, bg) {
  if (!bg) {
    return tabIcon({
      color,
      content: '<path d="M28 20h35c4.2 0 7.5 3.3 7.5 7.5v41c0 4.2-3.3 7.5-7.5 7.5H28z"/><path d="M37 20v56"/><path d="M44 29h18"/><path d="M44 67h19"/><path d="M70.5 40h5.5v17h-5.5"/>',
    });
  }
  return baseIcon({
    color,
    bg,
    content: '<path d="M28 20h35c4.2 0 7.5 3.3 7.5 7.5v41c0 4.2-3.3 7.5-7.5 7.5H28z"/><path d="M37 20v56"/><path d="M44 29h18"/><path d="M44 67h19"/><path d="M70.5 40h5.5v17h-5.5"/>',
  });
}

function iconCalendar(color, bg) {
  if (!bg) {
    return tabIcon({
      color,
      content: '<rect x="25" y="30" width="46" height="43" rx="7"/><path d="M25 43h46"/><path d="M36 22v15M60 22v15"/><path d="M36 29h24"/><path d="M37 53h.1M48 53h.1M59 53h.1M37 64h.1M48 64h.1M59 64h.1"/>',
    });
  }
  return baseIcon({
    color,
    bg,
    content: '<rect x="25" y="30" width="46" height="43" rx="7"/><path d="M25 43h46"/><path d="M36 22v15M60 22v15"/><path d="M36 29h24"/><path d="M37 53h.1M48 53h.1M59 53h.1M37 64h.1M48 64h.1M59 64h.1"/>',
  });
}

function iconReview(color, bg) {
  if (!bg) {
    return tabIcon({
      color,
      content: '<path d="M26 45l16-15 13 12 17-20"/><path d="M31 70V51h10v19"/><path d="M47 70V45h10v25"/><path d="M63 70V54h10v16"/><path d="M27 70h50"/>',
    });
  }
  return baseIcon({
    color,
    bg,
    content: '<path d="M26 45l16-15 13 12 17-20"/><path d="M31 70V51h10v19"/><path d="M47 70V45h10v25"/><path d="M63 70V54h10v16"/><path d="M27 70h50"/>',
  });
}

function iconProfile(color, bg) {
  if (!bg) {
    return tabIcon({
      color,
      content: '<circle cx="48" cy="29" r="12"/><path d="M24 75c4.2-16.5 16-26 24-26s19.8 9.5 24 26"/><path d="M28 75h40"/>',
    });
  }
  return baseIcon({
    color,
    bg,
    content: '<circle cx="48" cy="29" r="12"/><path d="M24 75c4.2-16.5 16-26 24-26s19.8 9.5 24 26"/><path d="M28 75h40"/>',
  });
}

function iconLock(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<rect x="30" y="43" width="36" height="27" rx="11"/><path d="M37 43v-8c0-8 5-14 11-14s11 6 11 14v8"/><path d="M48 54v7"/>',
  });
}

function iconUnlock(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<rect x="30" y="43" width="36" height="27" rx="11"/><path d="M37 43v-8c0-8 5-14 11-14 5 0 9 3 10 8"/><path d="M48 54v7"/>',
  });
}

function iconShield(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M48 22l24 9v15c0 17-10 27-24 32-14-5-24-15-24-32V31l24-9z"/><path d="M37 50l7 7 16-18"/>',
  });
}

function iconExport(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M48 23v31"/><path d="M36 42l12 12 12-12"/><path d="M28 63v8h40v-8"/><path d="M32 31h10M54 31h10"/>',
  });
}

function iconDestroy(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M31 34h34"/><path d="M40 34v-8h16v8"/><path d="M36 43l3 30h18l3-30"/><path d="M44 49v16M52 49v16"/>',
  });
}

function iconFeedback(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M28 29h40v29H45L34 70V58h-6z"/><path d="M38 41h20M38 50h13"/>',
  });
}

function iconCustomMood(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<circle cx="48" cy="48" r="25"/><path d="M38 44h.1M58 44h.1"/><path d="M38 56c6 6 14 6 20 0"/><path d="M69 26v14M62 33h14"/>',
  });
}

function iconCustomScene(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M25 64l14-22 13 15 8-10 11 17z"/><circle cx="60" cy="33" r="7"/><path d="M69 24v13M62 30.5h14"/>',
  });
}

function iconEmptyRecord(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M32 26h28l8 8v36H32z"/><path d="M60 26v10h8"/><path d="M39 45h18M39 55h13"/>',
  });
}

function iconMood(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M48 72s-22-13-22-31c0-9 6-15 14-15 5 0 8 2 8 2s3-2 8-2c8 0 14 6 14 15 0 18-22 31-22 31z"/>',
  });
}

function iconScene(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M28 66c5-14 14-21 20-21s15 7 20 21"/><path d="M36 49c2-12 7-20 12-20s10 8 12 20"/><path d="M26 66h44"/>',
  });
}

function iconTrend(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M25 64h46"/><path d="M29 55l12-14 12 9 15-22"/><circle cx="29" cy="55" r="4" fill="' + color + '" stroke="none"/><circle cx="41" cy="41" r="4" fill="' + color + '" stroke="none"/><circle cx="53" cy="50" r="4" fill="' + color + '" stroke="none"/><circle cx="68" cy="28" r="4" fill="' + color + '" stroke="none"/>',
  });
}

function iconDistribution(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M48 24a24 24 0 1 1-20 37"/><path d="M48 24v24h24"/><path d="M48 48L31 65"/>',
  });
}

function iconData(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<ellipse cx="48" cy="31" rx="22" ry="8"/><path d="M26 31v28c0 5 10 9 22 9s22-4 22-9V31"/><path d="M26 45c0 5 10 9 22 9s22-4 22-9"/>',
  });
}

function iconPasscode(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<circle cx="32" cy="34" r="5" fill="' + color + '" stroke="none"/><circle cx="48" cy="34" r="5" fill="' + color + '" stroke="none"/><circle cx="64" cy="34" r="5" fill="' + color + '" stroke="none"/><circle cx="32" cy="50" r="5" fill="' + color + '" stroke="none"/><circle cx="48" cy="50" r="5" fill="' + color + '" stroke="none"/><circle cx="64" cy="50" r="5" fill="' + color + '" stroke="none"/><circle cx="32" cy="66" r="5" fill="' + color + '" stroke="none"/><circle cx="48" cy="66" r="5" fill="' + color + '" stroke="none"/><circle cx="64" cy="66" r="5" fill="' + color + '" stroke="none"/>',
  });
}

function iconBiometric(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M35 62c-4-7-5-18 1-26 7-9 20-9 27 0 5 7 5 17 0 25"/><path d="M43 66c-6-11-5-24 5-27 6-2 13 2 14 9 1 7-3 12-5 18"/><path d="M51 69c5-9 7-16 5-22"/><path d="M29 42c2-9 10-18 22-18"/>',
  });
}

function iconSuccess(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<circle cx="48" cy="48" r="26"/><path d="M36 49l8 8 17-19"/>',
  });
}

function iconWarning(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M48 22l28 50H20z"/><path d="M48 39v14"/><path d="M48 63h.1"/>',
  });
}

function iconClose(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M35 35l26 26M61 35L35 61"/>',
  });
}

function iconArrowRight(color, bg) {
  return baseIcon({
    color,
    bg,
    content: '<path d="M39 28l18 20-18 20"/>',
  });
}

function backgroundPageMorning() {
  return svgWrap(
    750,
    1624,
    `<defs>
      <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stop-color="${palette.paperPeach}"/>
        <stop offset="0.48" stop-color="${palette.paper}"/>
        <stop offset="1" stop-color="${palette.paperMint}"/>
      </linearGradient>
      <radialGradient id="sun" cx="0.12" cy="0.04" r="0.36">
        <stop offset="0" stop-color="#FFD3A1" stop-opacity="0.46"/>
        <stop offset="1" stop-color="#FFD3A1" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="mint" cx="0.92" cy="0.08" r="0.38">
        <stop offset="0" stop-color="${palette.safeSoft}" stop-opacity="0.28"/>
        <stop offset="1" stop-color="${palette.safeSoft}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="750" height="1624" fill="url(#g)"/>
    <rect width="750" height="1624" fill="url(#sun)"/>
    <rect width="750" height="1624" fill="url(#mint)"/>`
  );
}

function backgroundHeaderRibbon() {
  return svgWrap(
    686,
    292,
    `<defs>
      <linearGradient id="card" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.92"/>
        <stop offset="1" stop-color="${palette.surfacePeach}" stop-opacity="0.92"/>
      </linearGradient>
      <linearGradient id="ribbon" x1="0" x2="1">
        <stop offset="0" stop-color="${palette.warmAccent}" stop-opacity="0.24"/>
        <stop offset="1" stop-color="${palette.safeSoft}" stop-opacity="0.22"/>
      </linearGradient>
    </defs>
    <rect width="686" height="292" rx="52" fill="url(#card)"/>
    <path d="M415 185c84-24 180-54 271-82v105c-102 31-197 59-278 82-43 12-77-25-65-68 8-27 35-31 72-37z" fill="url(#ribbon)"/>
    <circle cx="84" cy="78" r="26" fill="${palette.safeLight}"/>
    <circle cx="602" cy="72" r="38" fill="${palette.paperMint}" opacity="0.72"/>`
  );
}

function backgroundEmptyState() {
  return svgWrap(
    560,
    360,
    `<defs>
      <linearGradient id="empty" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stop-color="#FFFFFF"/>
        <stop offset="1" stop-color="${palette.surfaceBlue}"/>
      </linearGradient>
    </defs>
    <rect x="1" y="1" width="558" height="358" rx="46" fill="url(#empty)" stroke="${palette.border || "#F8DCD3"}" stroke-dasharray="8 8"/>
    <circle cx="280" cy="132" r="42" fill="${palette.reviewLight}"/>
    <path d="M244 226h72M260 254h40" stroke="${palette.reviewSoft}" stroke-width="8" stroke-linecap="round"/>
    <path d="M280 92v80" stroke="${palette.reviewSoft}" stroke-opacity="0.25" stroke-width="8" stroke-linecap="round"/>`
  );
}

function backgroundModalSoft() {
  return svgWrap(
    640,
    420,
    `<defs>
      <linearGradient id="modal" x1="0" x2="1" y1="0" y2="1">
        <stop offset="0" stop-color="${palette.paperPeach}"/>
        <stop offset="1" stop-color="${palette.paperMint}"/>
      </linearGradient>
    </defs>
    <rect width="640" height="420" rx="52" fill="url(#modal)"/>
    <circle cx="88" cy="78" r="48" fill="${palette.safeLight}" opacity="0.62"/>
    <circle cx="550" cy="82" r="64" fill="${palette.surfacePeach}" opacity="0.8"/>
    <path d="M380 280c74-22 154-46 260-80v96c-94 29-177 52-251 74-46 13-82-34-62-72 9-15 24-13 53-18z" fill="${palette.warmAccent}" opacity="0.16"/>`
  );
}

function backgroundJournalPaper() {
  const lines = Array.from({ length: 8 }, (_, index) => {
    const y = 78 + index * 36;
    return `<path d="M48 ${y}h590" stroke="${palette.brand}" stroke-opacity="0.08" stroke-width="2"/>`;
  }).join("");
  return svgWrap(
    686,
    380,
    `<rect width="686" height="380" rx="38" fill="${palette.surfaceWarm}"/>
    <rect width="686" height="380" rx="38" fill="${palette.paperPeach}" opacity="0.24"/>
    ${lines}
    <path d="M44 44h6v292h-6z" fill="${palette.safeSoft}" opacity="0.76"/>`
  );
}

async function main() {
  ensureDirs();

  const iconManifest = [];
  for (const icon of icons) {
    const svg = icon.svg(icon.color, icon.bg);
    const svgPath = path.join(iconSvgDir, `${icon.name}.svg`);
    const pngPath = path.join(iconDir, `${icon.name}.png`);
    fs.writeFileSync(svgPath, `${svg}\n`);
    await writePng(svg, pngPath, 96);
    iconManifest.push({
      name: icon.name,
      png: path.relative(root, pngPath),
      svg: path.relative(root, svgPath),
      size: "96x96",
      transparent: true,
    });
  }

  const backgroundManifest = [];
  for (const background of backgrounds) {
    const svg = background.svg();
    const svgPath = path.join(bgSvgDir, `${background.name}.svg`);
    const pngPath = path.join(bgDir, `${background.name}.png`);
    fs.writeFileSync(svgPath, `${svg}\n`);
    await writeBackgroundPng(svg, pngPath, background.width, background.height);
    backgroundManifest.push({
      name: background.name,
      png: path.relative(root, pngPath),
      svg: path.relative(root, svgPath),
      size: `${background.width}x${background.height}`,
      transparent: false,
    });
  }

  const manifest = {
    generatedAt: "2026-06-27",
    designDirection: "明亮晨光 + 柔软私密 + 轻快记录",
    brandAssets,
    icons: iconManifest,
    backgrounds: backgroundManifest,
  };
  fs.writeFileSync(path.join(outRoot, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
  fs.writeFileSync(
    path.join(outRoot, "README.md"),
    [
      "# 私叙 UI 图片素材",
      "",
      "本目录由 `scripts/generate-sixu-assets.js` 生成，风格对应 `docs/design/sixu-design-system.md` 和 `docs/design/sixu-ui-mockups.html`。",
      "",
      "- `icons/*.png`：96x96 透明背景 PNG 图标，每个图标单独一个文件。",
      "- `icons/svg/*.svg`：对应 SVG 源文件，便于后续改色或重导出。",
      "- `backgrounds/*.png`：页面背景、头图、空状态、弹窗、纸笺输入区等背景图。",
      "- `backgrounds/svg/*.svg`：对应背景 SVG 源文件。",
      "- `brand/sixu-moodbook-cover-720.jpg`：私叙心情本启动封面和锁屏封面运行图，高清设计源保存在 `docs/design/brand/`。",
      "- `manifest.json`：素材清单。",
      "",
      "对外头像/应用图标候选位于 `docs/design/brand/`，不放入 `miniprogramRoot`，避免真机调试包体积超过 2MB。",
      "",
      "如需调整色值或尺寸，请修改生成脚本后重新运行。",
      "",
    ].join("\n")
  );
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
