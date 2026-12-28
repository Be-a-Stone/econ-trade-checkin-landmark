// pages/explore/explore.js —— 探索页（高德“探索”同款独立页面）：校园风景照画廊 + 拍照上传（van-uploader）
const { EXPLORE_CATEGORIES, EXPLORE_SPOTS } = require("../../config/explore");
const feedback = require("../../utils/feedback");

// 已上传照片的本地缓存键：{ [spotId]: [{ url, thumb, name, size }] }。
// 说明：当前未接入云开发 / 后端，照片只保留在本机临时文件路径里（wx.chooseMedia 返回的 tempFilePath），
// 仅在本次运行内可靠；重启小程序后临时文件失效，缩略图会触发 binderror 自动清回“待上传”。
// 后续接入云存储时，把 url 换成云文件 ID 即可复用同一套展示逻辑。
const PHOTO_STORAGE_KEY = "explorePhotosV1";
// 每个机位最多保留的照片数，以及单张照片大小上限（10MB，同时传给 van-uploader 的 max-size）
const MAX_PHOTO_COUNT = 6;
const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
// 上传弹层顶部的小标签图标（与首页探索分类的配色一致）
const UPLOAD_TAG_ICONS = {
  building: "/images/map/ui/upload-tag-building.png",
  sport: "/images/map/ui/upload-tag-sport.png",
  life: "/images/map/ui/upload-tag-life.png",
  nature: "/images/map/ui/upload-tag-nature.png",
};

// 生成底部导航的激活样式类
function navActiveFor(nav) {
  return {
    home: nav === "home" ? "nav-item-active" : "",
    explore: nav === "explore" ? "nav-item-active" : "",
    mine: nav === "mine" ? "nav-item-active" : "",
  };
}

// 分类中文名（用于照片卡片角标与分组标题）
function categoryLabel(key) {
  const hit = EXPLORE_CATEGORIES.find((item) => item.key === key);
  return hit ? hit.label : "";
}

function loadStoredPhotos() {
  if (typeof wx.getStorageSync !== "function") return {};
  try {
    const raw = wx.getStorageSync(PHOTO_STORAGE_KEY);
    if (raw && typeof raw === "object" && !Array.isArray(raw)) return raw;
  } catch (err) {
    // 本地缓存不可用时按“暂无已上传照片”处理
  }
  return {};
}

function saveStoredPhotos(store) {
  if (typeof wx.setStorageSync !== "function") return;
  try {
    wx.setStorageSync(PHOTO_STORAGE_KEY, store);
  } catch (err) {
    // 缓存写入失败不影响本次会话内的展示
  }
}

// van-uploader 的 after-read 里 file 在 multiple 时是数组、单选时是对象，这里统一成内部照片结构
function normalizePicked(file) {
  const list = Array.isArray(file) ? file : file ? [file] : [];
  const out = [];
  list.forEach((item) => {
    if (!item) return;
    const url = String(item.url || item.tempFilePath || item.path || "");
    if (!url) return;
    const size = Number(item.size) || 0;
    if (size > MAX_PHOTO_SIZE) return;
    out.push({
      url,
      thumb: String(item.thumb || item.tempFilePath || url),
      name: String(item.name || ""),
      size,
    });
  });
  return out;
}

// 按分类筛选照片占位，并补上卡片展示用的缩略图、分类名与已上传照片；key 为 all 时返回全部
function slotsFor(category, store) {
  const photosMap = store || {};
  return EXPLORE_SPOTS.filter(
    (spot) => category === "all" || spot.category === category,
  ).map((spot) => {
    const photos = Array.isArray(photosMap[spot.id]) ? photosMap[spot.id] : [];
    return {
      ...spot,
      thumb: `/images/explore/thumb-${spot.category}.png`,
      categoryLabel: categoryLabel(spot.category),
      cover: photos.length ? photos[0].thumb || photos[0].url : "",
      hasPhotos: photos.length > 0,
      photoCount: photos.length,
      statusText: photos.length ? `已传 ${photos.length} 张` : "待上传",
    };
  });
}

Page({
  data: {
    categories: EXPLORE_CATEGORIES,
    activeCategory: "all",
    activeCategoryLabel: "全部机位",
    slots: [],
    // 底部导航激活样式类（本页固定高亮“探索”）
    navActive: navActiveFor("explore"),
    // 照片上传弹层（van-popup + van-uploader）
    uploadOpen: false,
    uploadSpotId: 0,
    uploadSpotTitle: "",
    uploadSpotArea: "",
    uploadSpotCategoryLabel: "",
    uploadTagIcon: UPLOAD_TAG_ICONS.building,
    uploadList: [],
    maxPhotoCount: MAX_PHOTO_COUNT,
    maxPhotoSize: MAX_PHOTO_SIZE,
  },

  onLoad() {
    this.photoStore = loadStoredPhotos();
    this.setData({ slots: slotsFor(this.data.activeCategory, this.photoStore) });
  },

  // 取某个机位已上传的照片列表（容错：页面未走 onLoad 时从本地缓存补读）
  photosOf(id) {
    if (!this.photoStore) this.photoStore = loadStoredPhotos();
    return Array.isArray(this.photoStore[id]) ? this.photoStore[id] : [];
  },

  // 照片列表变化后：写回本地缓存，并同步上传弹层的 file-list 与卡片流
  syncPhotos() {
    const store = this.photoStore || {};
    saveStoredPhotos(store);
    this.setData({
      uploadList: this.photosOf(this.data.uploadSpotId).map((item) => ({ ...item })),
      slots: slotsFor(this.data.activeCategory, store),
    });
  },

  onCategoryTap(e) {
    const key = String((e && e.currentTarget && e.currentTarget.dataset.key) || "all");
    if (key === this.data.activeCategory) return;
    this.setData({
      activeCategory: key,
      activeCategoryLabel: key === "all" ? "全部机位" : categoryLabel(key),
      slots: slotsFor(key, this.photoStore),
    });
  },

  // ===== 照片上传（van-uploader） =====
  // 点卡片上的“上传照片 / 继续上传”或已上传的封面图：打开该机位的上传弹层
  onOpenUpload(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    const spot = EXPLORE_SPOTS.find((item) => item.id === id);
    if (!spot) return;
    this.setData({
      uploadOpen: true,
      uploadSpotId: spot.id,
      uploadSpotTitle: spot.title,
      uploadSpotArea: spot.area,
      uploadSpotCategoryLabel: categoryLabel(spot.category),
      uploadTagIcon: UPLOAD_TAG_ICONS[spot.category] || UPLOAD_TAG_ICONS.building,
      uploadList: this.photosOf(spot.id).map((item) => ({ ...item })),
    });
  },

  onCloseUpload() {
    this.setData({ uploadOpen: false, uploadList: [] });
  },

  // van-uploader 选图 / 拍照完成：追加到当前机位（最多 maxPhotoCount 张）
  onUploaderAfterRead(e) {
    const id = this.data.uploadSpotId;
    if (!id) return;
    const files = normalizePicked(e && e.detail && e.detail.file);
    if (!files.length) return;
    if (!this.photoStore) this.photoStore = loadStoredPhotos();
    const existing = this.photosOf(id);
    const room = Math.max(0, MAX_PHOTO_COUNT - existing.length);
    const added = files.slice(0, room);
    if (!added.length) {
      feedback.toast(this, `每个机位最多 ${MAX_PHOTO_COUNT} 张，请先删除部分照片`, "warning");
      return;
    }
    this.photoStore[id] = existing.concat(added);
    this.syncPhotos();
    feedback.toast(this, `已添加 ${added.length} 张照片到「${this.data.uploadSpotTitle}」`, "success");
  },

  // van-uploader 点缩略图右上角删除
  onUploaderDelete(e) {
    const index = Number(e && e.detail && e.detail.index);
    const store = this.photoStore || (this.photoStore = loadStoredPhotos());
    const existing = this.photosOf(this.data.uploadSpotId).slice();
    if (!Number.isInteger(index) || index < 0 || index >= existing.length) return;
    existing.splice(index, 1);
    store[this.data.uploadSpotId] = existing;
    this.syncPhotos();
  },

  // 选到超过 maxPhotoSize 的图片：van-uploader 不会触发 after-read，这里给出提示
  onUploaderOversize() {
    feedback.toast(this, "图片超过 10MB，请选择更小的照片", "warning");
  },

  // 选择照片失败（用户主动取消不打扰）
  onUploaderError(e) {
    const msg = String((e && e.detail && e.detail.errMsg) || "");
    if (/cancel/i.test(msg)) return;
    feedback.toast(this, "选择照片失败，请重试", "error");
  },

  // 卡片封面临时文件失效（如重启小程序后 tempFilePath 过期）：清掉该机位照片，回到“待上传”
  onThumbError(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    if (!id) return;
    const store = this.photoStore || (this.photoStore = loadStoredPhotos());
    if (!Array.isArray(store[id]) || !store[id].length) return;
    delete store[id];
    saveStoredPhotos(store);
    this.setData({ slots: slotsFor(this.data.activeCategory, store) });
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
