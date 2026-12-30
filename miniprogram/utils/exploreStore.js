// 探索视图（页内“探索”标签）的纯数据工具：照片本地缓存读写、选图结果归一化、机位卡片数据组装。
// 这些逻辑原先位于独立页面 pages/explore/explore.js，改为首页内页内视图后抽到 utils 复用。
const { EXPLORE_CATEGORIES, EXPLORE_SPOTS } = require("../config/explore");

// 已上传照片的本地缓存键：{ [spotId]: [{ url, thumb, name, size }] }
// 说明：当前未接入云开发 / 后端，照片只保留在本机临时文件路径里（wx.chooseMedia 返回的 tempFilePath），
// 仅在本次运行内可靠；重启小程序后临时文件失效，缩略图会触发 binderror 自动清回“待上传”。
const PHOTO_STORAGE_KEY = "explorePhotosV1";
// 每个机位最多保留的照片数，以及单张照片大小上限（10MB，同时传给 van-uploader 的 max-size）
const MAX_PHOTO_COUNT = 6;
const MAX_PHOTO_SIZE = 10 * 1024 * 1024;
// 上传弹层顶部的小标签图标（与探索分类的配色一致）
const UPLOAD_TAG_ICONS = {
  building: "/images/map/ui/upload-tag-building.png",
  sport: "/images/map/ui/upload-tag-sport.png",
  life: "/images/map/ui/upload-tag-life.png",
  nature: "/images/map/ui/upload-tag-nature.png",
};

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

module.exports = {
  PHOTO_STORAGE_KEY,
  MAX_PHOTO_COUNT,
  MAX_PHOTO_SIZE,
  UPLOAD_TAG_ICONS,
  categoryLabel,
  loadStoredPhotos,
  saveStoredPhotos,
  normalizePicked,
  slotsFor,
};
