const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const uploadRoot = path.resolve(root, "..", `${path.basename(root)}-upload`);
const expectedParent = path.dirname(root);
const expectedName = `${path.basename(root)}-upload`;

if (path.dirname(uploadRoot) !== expectedParent || path.basename(uploadRoot) !== expectedName) {
  console.error(`Refusing to sync unexpected upload directory: ${uploadRoot}`);
  process.exit(1);
}

runCheck();

fs.rmSync(uploadRoot, { recursive: true, force: true });
fs.mkdirSync(uploadRoot, { recursive: true });

copyRequiredFile("project.config.json");
copyOptionalFile("project.private.config.json");
copyDirectory("miniprogram");

const copiedFiles = listFiles(uploadRoot);
const forbiddenPatterns = [
  ".git/",
  "node_modules/",
  "cloudTipModal",
  "cloud-tip-modal",
  "images/cloud_dev.png",
  "images/create_env.png",
  "images/ai_example",
  "pages/example",
];

const forbiddenHits = copiedFiles.filter((file) => {
  const normalized = file.split(path.sep).join("/");
  return forbiddenPatterns.some((pattern) => normalized.includes(pattern));
});

if (forbiddenHits.length) {
  console.error(`Upload package contains forbidden files:\n${forbiddenHits.join("\n")}`);
  process.exit(1);
}

const sizeKB = Math.ceil(getDirectorySize(path.join(uploadRoot, "miniprogram")) / 1024);
console.log(`Upload package synced: ${uploadRoot}`);
console.log(`Mini program package size: ${sizeKB}KB`);

function runCheck() {
  const result = spawnSync(process.execPath, [path.join(root, "scripts/check-project.js")], {
    cwd: root,
    stdio: "inherit",
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function copyRequiredFile(relativePath) {
  const source = path.join(root, relativePath);
  if (!fs.existsSync(source)) {
    console.error(`Missing required upload file: ${relativePath}`);
    process.exit(1);
  }
  fs.copyFileSync(source, path.join(uploadRoot, relativePath));
}

function copyOptionalFile(relativePath) {
  const source = path.join(root, relativePath);
  if (fs.existsSync(source)) {
    fs.copyFileSync(source, path.join(uploadRoot, relativePath));
  }
}

function copyDirectory(relativePath) {
  fs.cpSync(path.join(root, relativePath), path.join(uploadRoot, relativePath), {
    recursive: true,
    force: true,
  });
}

function listFiles(dir) {
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      result.push(...listFiles(fullPath));
    } else {
      result.push(path.relative(uploadRoot, fullPath));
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
