const fs = require("node:fs");
const path = require("node:path");
const { spawnSync } = require("node:child_process");

const root = path.resolve(__dirname, "..");
const skipDevtools = process.argv.includes("--skip-devtools");

const runtimeForbiddenPatterns = [
  /wx\.cloud/,
  /callFunction/,
  /database\(/,
  /wx\.request/,
  /wx\.uploadFile/,
  /wx\.downloadFile/,
  /connectSocket/,
  /WebSocket/,
];

main();

function main() {
  runStep("npm test", "npm", ["test"]);
  runStep("npm run check", "npm", ["run", "check"]);
  runStep("npm run verify:design-plan", "npm", ["run", "verify:design-plan"]);
  runStep("JS syntax check", process.execPath, ["--check", ...listJavaScriptFiles()]);
  runStep("project config guard", process.execPath, ["-e", projectConfigGuardSource()]);
  scanRuntimeBoundaries();
  runStep("git diff --check", "git", ["diff", "--check"]);
  runStep("npm run sync:upload", "npm", ["run", "sync:upload"]);
  if (!skipDevtools) {
    runStep("npm run verify:devtools", "npm", ["run", "verify:devtools"]);
  } else {
    console.log("[skip] npm run verify:devtools");
  }
  console.log("Acceptance verification passed.");
}

function runStep(label, command, args) {
  console.log(`\n[verify] ${label}`);
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
  });
  if (result.status !== 0) {
    process.exit(result.status || 1);
  }
}

function listJavaScriptFiles() {
  const targets = ["miniprogram", "scripts", "tests"];
  const files = [];
  targets.forEach((target) => {
    walk(path.join(root, target), (file) => {
      if (!file.endsWith(".js")) return;
      if (file.split(path.sep).includes("vendor")) return;
      files.push(path.relative(root, file));
    });
  });
  return files.sort();
}

function scanRuntimeBoundaries() {
  console.log("\n[verify] runtime privacy boundary scan");
  const hits = [];
  walk(path.join(root, "miniprogram"), (file) => {
    if (!/\.(js|wxml|json|wxss)$/.test(file)) return;
    if (file.split(path.sep).includes("vendor")) return;
    const content = fs.readFileSync(file, "utf8");
    runtimeForbiddenPatterns.forEach((pattern) => {
      if (pattern.test(content)) {
        hits.push(`${path.relative(root, file)}: ${pattern}`);
      }
    });
  });
  if (hits.length) {
    console.error("Runtime boundary scan failed:");
    console.error(hits.join("\n"));
    process.exit(1);
  }
  console.log("Runtime boundary scan passed.");
}

function walk(dir, visitor) {
  if (!fs.existsSync(dir)) return;
  fs.readdirSync(dir, { withFileTypes: true }).forEach((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(fullPath, visitor);
      return;
    }
    visitor(fullPath);
  });
}

function projectConfigGuardSource() {
  return `
const fs = require("node:fs");
const config = JSON.parse(fs.readFileSync("project.config.json", "utf8"));
if (config.appid !== "touristappid") {
  throw new Error("project.config.json must keep touristappid");
}
if (config.setting && config.setting.uploadWithSourceMap !== false) {
  throw new Error("uploadWithSourceMap must be false");
}
console.log(JSON.stringify({
  appid: config.appid,
  uploadWithSourceMap: config.setting && config.setting.uploadWithSourceMap
}));
`;
}
