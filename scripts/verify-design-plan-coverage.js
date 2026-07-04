const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");

const checks = [
  {
    stage: "P0 稳定基线",
    items: [
      fileExists("miniprogram/pages/privacy/index.js"),
      fileContains("docs/design/sixu-next-stage-product-ui-design-plan.md", "6.1 P0：恢复可运行基线"),
      fileContains("scripts/verify-acceptance.js", "JS syntax check"),
      fileContains("scripts/verify-acceptance.js", "git diff --check"),
      fileContains("scripts/verify-acceptance.js", "runtime privacy boundary scan"),
      packageScript("check", "node scripts/check-project.js"),
    ],
  },
  {
    stage: "P1 备份中心",
    items: [
      fileContains("miniprogram/pages/privacy/index.wxml", "backup-status-card"),
      fileContains("miniprogram/pages/privacy/index.js", "pendingImportSummary"),
      fileContains("miniprogram/pages/privacy/index.js", "createLocalBackupState"),
      fileContains("miniprogram/pages/privacy/index.js", "exportEncryptedDataPackage"),
      fileContains("miniprogram/pages/privacy/index.js", "importDataPackage"),
      fileContains("docs/api/local-data.md", ".suxx"),
      fileContains("tests/review-fixes.test.js", "backup center"),
    ],
  },
  {
    stage: "P1 记录编辑",
    items: [
      appPage("pages/record-edit/index"),
      fileExists("miniprogram/pages/record-edit/index.js"),
      fileExists("miniprogram/pages/record-edit/index.wxml"),
      fileExists("miniprogram/pages/record-edit/index.wxss"),
      fileExists("miniprogram/pages/record-edit/index.json"),
      fileContains("miniprogram/services/entries.js", "async function updateEntry"),
      fileContains("miniprogram/services/entries.js", "updateEntry,"),
      fileContains("miniprogram/pages/calendar/index.wxml", "editEntry"),
      fileContains("tests/local-entries.test.js", "updates a local diary entry"),
      fileContains("docs/api/local-data.md", "## updateEntry"),
    ],
  },
  {
    stage: "P1 回看与复盘增强",
    items: [
      fileContains("miniprogram/pages/calendar/index.wxml", "filter-chip-row"),
      fileContains("miniprogram/pages/calendar/index.js", "changeFilter"),
      fileContains("miniprogram/pages/review/index.js", "comboInsights"),
      fileContains("miniprogram/pages/review/index.js", "yearPixels"),
      fileContains("miniprogram/pages/review/index.wxml", "常出现的组合"),
      fileContains("miniprogram/pages/review/index.wxml", "年情绪色块"),
      fileContains("miniprogram/utils/stats.js", "createCombinationInsights"),
      fileContains("miniprogram/utils/stats.js", "createYearPixelGrid"),
      fileContains("tests/stats.test.js", "combination insights"),
      fileContains("tests/stats.test.js", "yearly emotion pixel grid"),
    ],
  },
  {
    stage: "P2 体验细化与数据健康",
    items: [
      fileContains("miniprogram/pages/record/index.js", "recentSceneChips"),
      fileContains("miniprogram/pages/record/index.js", "showSaveActions"),
      fileContains("miniprogram/pages/record/index.wxml", "再记一条"),
      fileContains("miniprogram/pages/record/index.wxml", "查看今天"),
      fileContains("miniprogram/pages/privacy/index.wxml", "localRecordCount"),
      fileContains("miniprogram/pages/profile/index.wxml", "backupStateText"),
      fileContains("tests/review-fixes.test.js", "common scenes"),
      fileContains("tests/review-fixes.test.js", "backup hints"),
    ],
  },
  {
    stage: "第五阶段 DevTools 与真机能力验收",
    items: [
      packageScript("verify:devtools", "node scripts/verify-devtools-runtime.js"),
      packageScript("verify:acceptance", "node scripts/verify-acceptance.js"),
      packageScript("verify:design-plan", "node scripts/verify-design-plan-coverage.js"),
      fileContains("scripts/verify-acceptance.js", "npm run verify:design-plan"),
      fileContains("scripts/verify-devtools-runtime.js", "runCoreAcceptance"),
      fileContains("scripts/verify-devtools-runtime.js", "runMobileApiStubAcceptance"),
      fileContains("scripts/verify-devtools-runtime.js", "runMobileApiFailureAcceptance"),
      fileContains("scripts/verify-devtools-runtime.js", "runVisualAcceptance"),
      fileContains("scripts/verify-devtools-runtime.js", "wrong-extension"),
      fileContains("scripts/verify-devtools-runtime.js", "invalid-package"),
      fileContains("scripts/verify-devtools-runtime.js", "openSetting"),
      fileContains("README.md", "真实手机系统弹窗"),
      fileContains("docs/status/implementation-status.md", "真机扫码实操"),
    ],
  },
  {
    stage: "本地优先与隐私边界",
    items: [
      publicProjectConfig(),
      runtimeForbiddenScan(),
      tabBarShape(),
      fileContains("docs/design/sixu-next-stage-product-ui-design-plan.md", "不新增登录"),
      fileContains("docs/design/sixu-next-stage-product-ui-design-plan.md", "不新增云同步"),
      fileContains("docs/api/local-data.md", "不包含明文正文"),
      fileContains("miniprogram/pages/privacy/index.js", "不会删除已保存到系统相册"),
    ],
  },
];

main();

function main() {
  const failures = [];
  const summary = checks.map((group) => {
    const groupFailures = [];
    group.items.forEach((item) => {
      try {
        item.run();
      } catch (error) {
        groupFailures.push(`${item.label}: ${error.message}`);
      }
    });
    if (groupFailures.length) {
      failures.push({ stage: group.stage, failures: groupFailures });
    }
    return {
      stage: group.stage,
      passed: group.items.length - groupFailures.length,
      total: group.items.length,
    };
  });

  if (failures.length) {
    console.error("Design plan coverage failed:");
    failures.forEach((group) => {
      console.error(`\n[${group.stage}]`);
      group.failures.forEach((failure) => console.error(`- ${failure}`));
    });
    process.exit(1);
  }

  console.log(JSON.stringify({
    ok: true,
    groups: summary,
  }, null, 2));
}

function fileExists(relativePath) {
  return {
    label: `${relativePath} exists`,
    run() {
      if (!fs.existsSync(resolve(relativePath))) {
        throw new Error("missing file");
      }
    },
  };
}

function fileContains(relativePath, expected) {
  return {
    label: `${relativePath} contains ${expected}`,
    run() {
      const content = read(relativePath);
      if (!content.includes(expected)) {
        throw new Error("expected text not found");
      }
    },
  };
}

function packageScript(name, expected) {
  return {
    label: `package script ${name}`,
    run() {
      const packageJson = JSON.parse(read("package.json"));
      const actual = packageJson.scripts && packageJson.scripts[name];
      if (actual !== expected) {
        throw new Error(`expected ${expected}, got ${actual || "<missing>"}`);
      }
    },
  };
}

function appPage(pagePath) {
  return {
    label: `app.json page ${pagePath}`,
    run() {
      const appJson = JSON.parse(read("miniprogram/app.json"));
      if (!Array.isArray(appJson.pages) || appJson.pages.indexOf(pagePath) < 0) {
        throw new Error("page not registered");
      }
    },
  };
}

function publicProjectConfig() {
  return {
    label: "public project config guard",
    run() {
      const config = JSON.parse(read("project.config.json"));
      if (config.appid !== "touristappid") {
        throw new Error("project.config.json must keep touristappid");
      }
      if (!config.setting || config.setting.uploadWithSourceMap !== false) {
        throw new Error("uploadWithSourceMap must be false");
      }
    },
  };
}

function tabBarShape() {
  return {
    label: "custom tabBar shape",
    run() {
      const appJson = JSON.parse(read("miniprogram/app.json"));
      const tabBar = appJson.tabBar || {};
      if (tabBar.custom !== true) {
        throw new Error("tabBar.custom must be true");
      }
      if (!Array.isArray(tabBar.list) || tabBar.list.length !== 4) {
        throw new Error("tabBar must keep four top-level entries");
      }
      if (tabBar.list.some((item) => item.pagePath === "pages/privacy/index")) {
        throw new Error("privacy page must not be a tab entry");
      }
    },
  };
}

function runtimeForbiddenScan() {
  return {
    label: "runtime forbidden API scan",
    run() {
      const patterns = [
        /wx\.cloud/,
        /callFunction/,
        /database\(/,
        /wx\.request/,
        /wx\.uploadFile/,
        /wx\.downloadFile/,
        /connectSocket/,
        /WebSocket/,
      ];
      const hits = [];
      walk(resolve("miniprogram"), (file) => {
        if (!/\.(js|wxml|json|wxss)$/.test(file)) return;
        if (file.split(path.sep).includes("vendor")) return;
        const content = fs.readFileSync(file, "utf8");
        patterns.forEach((pattern) => {
          if (pattern.test(content)) {
            hits.push(`${path.relative(root, file)}: ${pattern}`);
          }
        });
      });
      if (hits.length) {
        throw new Error(hits.join("; "));
      }
    },
  };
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

function read(relativePath) {
  return fs.readFileSync(resolve(relativePath), "utf8");
}

function resolve(relativePath) {
  return path.join(root, relativePath);
}
