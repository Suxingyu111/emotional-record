Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: "/pages/record/index",
        text: "记录",
        iconPath: "/images/sixu/icons/tab-record.png",
        activeIconPath: "/images/sixu/icons/tab-record-active.png",
      },
      {
        pagePath: "/pages/calendar/index",
        text: "日历",
        iconPath: "/images/sixu/icons/tab-calendar.png",
        activeIconPath: "/images/sixu/icons/tab-calendar-active.png",
      },
      {
        pagePath: "/pages/review/index",
        text: "复盘",
        iconPath: "/images/sixu/icons/tab-review.png",
        activeIconPath: "/images/sixu/icons/tab-review-active.png",
      },
      {
        pagePath: "/pages/profile/index",
        text: "我的",
        iconPath: "/images/sixu/icons/tab-profile.png",
        activeIconPath: "/images/sixu/icons/tab-profile-active.png",
      },
    ],
  },

  methods: {
    switchTab(event) {
      const index = Number(event.currentTarget.dataset.index);
      const item = this.data.list[index];
      if (!item || index === this.data.selected) return;
      wx.switchTab({ url: item.pagePath });
    },
  },
});
