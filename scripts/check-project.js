const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const requiredFiles = [
  "miniprogram/app.js",
  "miniprogram/app.json",
  "miniprogram/pages/record/index.js",
  "miniprogram/pages/calendar/index.js",
  "miniprogram/pages/review/index.js",
  "miniprogram/pages/privacy/index.js",
  "miniprogram/pages/profile/index.js",
  "miniprogram/services/files.js",
  "miniprogram/services/entries.js",
  "miniprogram/services/local.js",
  "miniprogram/vendor/crypto-js.js",
];

const missing = requiredFiles.filter((file) => !fs.existsSync(path.join(root, file)));

if (missing.length) {
  console.error(`Missing required files:\n${missing.join("\n")}`);
  process.exit(1);
}

const appConfig = readJson("miniprogram/app.json");
const pages = appConfig.pages || [];
for (const page of pages) {
  if (page.startsWith("pages/example") || page.startsWith("pages/index")) continue;
  for (const ext of [".js", ".json", ".wxml", ".wxss"]) {
    const pageFile = `miniprogram/${page}${ext}`;
    if (!fs.existsSync(path.join(root, pageFile))) {
      console.error(`Missing page companion file: ${pageFile}`);
      process.exit(1);
    }
  }
}

for (const file of findFiles(path.join(root, "miniprogram"), ".json")) {
  JSON.parse(fs.readFileSync(file, "utf8"));
}

const forbiddenImageUploadPatterns = [
  ["单张", "图片"],
  ["选择", "一张", "照片"],
  ["choose", "Image"],
  ["wx.", "choose", "Media"],
  ["image", "-", "uploader"],
  ["image", "Temp", "Path"],
  ["image", "File", "Ids"],
  ["image", "Files"],
  ["upload", "Entry", "Image"],
  ["upload", "File"],
].map((parts) => parts.join(""));

const checkedSourceDirs = [
  path.join(root, "miniprogram"),
];

const forbiddenHits = [];
for (const dir of checkedSourceDirs) {
  for (const file of findFilesByExts(dir, [".js", ".json", ".wxml", ".wxss"])) {
    const content = fs.readFileSync(file, "utf8");
    for (const pattern of forbiddenImageUploadPatterns) {
      if (content.includes(pattern)) {
        forbiddenHits.push(`${path.relative(root, file)} includes ${pattern}`);
      }
    }
  }
}

if (forbiddenHits.length) {
  console.error(`Forbidden image upload remnants found:\n${forbiddenHits.join("\n")}`);
  process.exit(1);
}

const cloudHits = [];
const networkHits = [];
for (const file of findFilesByExts(path.join(root, "miniprogram"), [".js"])) {
  const content = fs.readFileSync(file, "utf8");
  if (/wx\.cloud|callFunction|cloud\.database|database\(\)/.test(content)) {
    cloudHits.push(path.relative(root, file));
  }
  if (/wx\.(request|uploadFile|downloadFile|connectSocket)|WebSocket|fetch\(/.test(content)) {
    networkHits.push(path.relative(root, file));
  }
}

if (cloudHits.length) {
  console.error(`Mini program runtime must stay local-only. Cloud API references found:\n${cloudHits.join("\n")}`);
  process.exit(1);
}

if (networkHits.length) {
  console.error(`Mini program runtime must not upload or fetch user data. Network API references found:\n${networkHits.join("\n")}`);
  process.exit(1);
}

const projectConfig = readJson("project.config.json");
if (projectConfig.setting && projectConfig.setting.uploadWithSourceMap !== false) {
  console.error("project.config.json must keep setting.uploadWithSourceMap=false.");
  process.exit(1);
}

if (/^wx[0-9a-f]+$/i.test(String(projectConfig.appid || ""))) {
  console.error("project.config.json must use a public placeholder appid. Put real appid in ignored project.private.config.json.");
  process.exit(1);
}

const legacyPublicFiles = [
  "skills-lock.json",
  "miniprogram/components/cloudTipModal",
  "miniprogram/images/cloud_dev.png",
  "miniprogram/images/create_env.png",
  "miniprogram/images/database.png",
  "miniprogram/images/database_add.png",
  "miniprogram/images/function_deploy.png",
  "miniprogram/images/scf-enter.png",
  "miniprogram/images/icons",
];

const existingLegacyFiles = legacyPublicFiles.filter((file) => fs.existsSync(path.join(root, file)));
if (existingLegacyFiles.length) {
  console.error(`Public repository cleanup required. Legacy quickstart files found:\n${existingLegacyFiles.join("\n")}`);
  process.exit(1);
}

const miniprogramRoot = path.join(root, projectConfig.miniprogramRoot || "miniprogram/");
const maxQualityMainPackageBytes = 1.5 * 1024 * 1024;
const maxPreviewSourceBytes = 2 * 1024 * 1024;
const miniprogramSourceBytes = getDirectorySize(miniprogramRoot);
if (miniprogramSourceBytes > maxQualityMainPackageBytes) {
  console.error(
    [
      `Mini program source size is ${(miniprogramSourceBytes / 1024).toFixed(1)}KB, exceeding the 1536KB code quality target.`,
      "Remove unused upload assets or move non-runtime files outside miniprogramRoot.",
    ].join("\n")
  );
  process.exit(1);
}

if (miniprogramSourceBytes > maxPreviewSourceBytes) {
  console.error(
    [
      `Mini program source size is ${(miniprogramSourceBytes / 1024).toFixed(1)}KB, exceeding the 2048KB real-device debug limit.`,
      "Move design-only files, source images, and upload-only brand assets outside miniprogramRoot.",
    ].join("\n")
  );
  process.exit(1);
}

const maxQualityMediaBytes = 200 * 1024;
const mediaFiles = findFilesByExts(miniprogramRoot, [".png", ".jpg", ".jpeg", ".gif", ".webp", ".mp3", ".wav", ".aac", ".m4a"])
  .map((file) => ({ file, size: fs.statSync(file).size }));
const oversizedMediaFiles = mediaFiles.filter((item) => item.size > maxQualityMediaBytes);
const mediaTotalBytes = mediaFiles.reduce((total, item) => total + item.size, 0);

if (oversizedMediaFiles.length) {
  console.error(
    [
      "Mini program media files must stay within the 200KB code quality target:",
      ...oversizedMediaFiles.map((item) => `${path.relative(root, item.file)} ${(item.size / 1024).toFixed(1)}KB`),
    ].join("\n")
  );
  process.exit(1);
}

if (mediaTotalBytes > maxQualityMediaBytes) {
  console.error(
    [
      `Mini program image/audio resources total ${(mediaTotalBytes / 1024).toFixed(1)}KB, exceeding the 200KB code quality target.`,
      "Remove unused runtime media, compress assets, or move design-only files outside miniprogramRoot.",
      ...mediaFiles
        .sort((a, b) => b.size - a.size)
        .slice(0, 10)
        .map((item) => `${path.relative(root, item.file)} ${(item.size / 1024).toFixed(1)}KB`),
    ].join("\n")
  );
  process.exit(1);
}

console.log("Project structure check passed.");

function readJson(relativePath) {
  return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8"));
}

function findFiles(dir, ext) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...findFiles(fullPath, ext));
    } else if (entry.name.endsWith(ext)) {
      result.push(fullPath);
    }
  }
  return result;
}

function findFilesByExts(dir, exts) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...findFilesByExts(fullPath, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      result.push(fullPath);
    }
  }
  return result;
}

function getDirectorySize(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      total += getDirectorySize(fullPath);
    } else {
      total += fs.statSync(fullPath).size;
    }
  }
  return total;
}
