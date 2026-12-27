// pages/explore/explore.js —— 探索页（高德“探索”同款独立页面）：校园风景照画廊
const { EXPLORE_CATEGORIES, EXPLORE_SPOTS } = require("../../config/explore");

// 生成底部导航的激活样式类
function navActiveFor(nav) {
  return {
    home: nav === "home" ? "nav-item-active" : "",
    explore: nav === "explore" ? "nav-item-active" : "",
    mine: nav === "mine" ? "nav-item-active" : "",
  };
}

// 按分类筛选照片占位；key 为 all 时返回全部
function spotsFor(category) {
  return EXPLORE_SPOTS.filter(
    (spot) => category === "all" || spot.category === category,
  );
}

Page({
  data: {
    categories: EXPLORE_CATEGORIES,
    activeCategory: "all",
    slots: [],
    // 底部导航激活样式类（本页固定高亮“探索”）
    navActive: navActiveFor("explore"),
  },

  onLoad() {
    this.setData({ slots: spotsFor(this.data.activeCategory) });
  },

  onCategoryTap(e) {
    const key = String((e && e.currentTarget && e.currentTarget.dataset.key) || "all");
    if (key === this.data.activeCategory) return;
    this.setData({
      activeCategory: key,
      slots: spotsFor(key),
    });
  },

  // 底部导航：首页返回地图页；探索为当前页；我的返回地图页并拉起登录抽屉
  onNavTap(e) {
    const nav = String((e && e.currentTarget && e.currentTarget.dataset.nav) || "explore");
    if (nav === "explore") return;
    const pages = typeof getCurrentPages === "function" ? getCurrentPages() : [];
    const prev = pages.length > 1 ? pages[pages.length - 2] : null;
    const goHome = () => wx.reLaunch({ url: "/pages/index/index" });
    if (nav === "home") {
      wx.navigateBack({ delta: 1, fail: goHome });
      return;
    }
    if (nav === "mine") {
      wx.navigateBack({
        delta: 1,
        success: () => {
          if (prev && typeof prev.openMineSheet === "function") {
            prev.openMineSheet();
          }
        },
        fail: goHome,
      });
    }
  },
});
