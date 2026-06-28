Component({
  properties: {
    modal: {
      type: Object,
      value: { visible: false },
    },
  },

  methods: {
    noop() {},

    onCancel() {
      this.triggerEvent("cancel");
    },

    onConfirm() {
      this.triggerEvent("confirm");
    },

    onInput(event) {
      this.triggerEvent("inputchange", { value: event.detail.value });
    },
  },
});
