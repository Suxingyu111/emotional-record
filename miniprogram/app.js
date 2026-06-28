const { lockIfEnabled } = require("./services/local");

App({
  onLaunch: function () {
    this.globalData = {
      privacyVersion: "2026-06-27",
      launchCoverShown: false,
    };
    lockIfEnabled();
  },
  onHide() {
    lockIfEnabled();
    if (typeof getCurrentPages === "function") {
      getCurrentPages().forEach((page) => {
        if (page && typeof page.clearSensitiveDataForLock === "function") {
          page.clearSensitiveDataForLock();
        }
      });
    }
  },
});
