function hiddenModal() {
  return {
    visible: false,
  };
}

function createModal(options) {
  return Object.assign({
    visible: true,
    variant: "",
    title: "",
    copy: "",
    cancelText: "取消",
    confirmText: "确定",
    confirmType: "primary",
    single: false,
    showInput: false,
    inputValue: "",
    inputPlaceholder: "",
    inputType: "text",
    inputMode: "",
    maxlength: -1,
    showPasscode: false,
    showProgress: false,
  }, options || {});
}

function showPageModal(page, action, options) {
  page.setData({
    modal: createModal(options),
    modalAction: action || "",
    modalInput: (options && options.inputValue) || "",
  });
}

function hidePageModal(page) {
  page.setData({
    modal: hiddenModal(),
    modalAction: "",
    modalInput: "",
  });
}

function updatePageModalInput(page, value) {
  page.setData({
    "modal.inputValue": value,
    modalInput: value,
  });
}

function showUnlockModal(page) {
  return new Promise((resolve) => {
    page._sixuUnlockResolve = resolve;
    showPageModal(page, "unlock", {
      variant: "safe",
      title: "私叙已锁定",
      copy: "输入口令后继续。",
      cancelText: "取消",
      confirmText: "解锁",
      showInput: true,
      inputPlaceholder: "输入隐私锁口令",
      inputType: "text",
      inputMode: "passcode",
      maxlength: 32,
      showPasscode: true,
    });
  });
}

function resolveUnlockModal(page, passed) {
  if (typeof page._sixuUnlockResolve === "function") {
    page._sixuUnlockResolve(Boolean(passed));
    page._sixuUnlockResolve = null;
  }
}

module.exports = {
  hiddenModal,
  createModal,
  showPageModal,
  hidePageModal,
  updatePageModalInput,
  showUnlockModal,
  resolveUnlockModal,
};
