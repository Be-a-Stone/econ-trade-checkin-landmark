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
    const w = Number(item.width);
    const h = Number(item.height);
    const picked = {
      url,
      thumb: String(item.thumb || item.tempFilePath || url),
      name: String(item.name || ""),
      size,
    };
    if (Number.isFinite(w) && w > 0 && Number.isFinite(h) && h > 0) {
      picked.ratio = clampRatio(h / w);
    }
    out.push(picked);
  });
  return out;
}

// ===== 自适应瀑布流排版：按图片比例（高/宽）计算缩略图高度并分配到两列 =====
// 两列瀑布流中单列宽度（rpx）：屏宽 750 - 左右内边距 48 - 列间距 22 后再对半 ≈ 340rpx
const MASONRY_COLUMN_WIDTH_RPX = 340;
// 占位图默认比例（360x250 的横图）；未配置 ratio 时使用
const DEFAULT_ASPECT_RATIO = 250 / 360;
const MIN_ASPECT_RATIO = 0.55;
const MAX_ASPECT_RATIO = 1.85;
const MIN_THUMB_HEIGHT_RPX = 190;
const MAX_THUMB_HEIGHT_RPX = 620;
// 每张卡片除缩略图外文字区的估算高度（相对列宽的等效比例），用于瀑布流两列均衡
const CARD_BODY_WEIGHT = 0.42;

function clampRatio(ratio) {
  const value = Number(ratio);
  if (!Number.isFinite(value) || value <= 0) return DEFAULT_ASPECT_RATIO;
  return Math.min(MAX_ASPECT_RATIO, Math.max(MIN_ASPECT_RATIO, value));
}

// 由比例（高/宽）换算缩略图高度（rpx），并给出构图方向，供模板加 class 与行内 style 高度
function thumbMetricsFor(ratio) {
  const r = clampRatio(ratio);
  const height = Math.round(
    Math.min(MAX_THUMB_HEIGHT_RPX, Math.max(MIN_THUMB_HEIGHT_RPX, MASONRY_COLUMN_WIDTH_RPX * r)),
  );
  const orientation = r > 1.08 ? "portrait" : r < 0.92 ? "landscape" : "square";
  return { ratio: r, thumbHeight: height, orientation };
}

// 把卡片按估算高度贪心分配到左右两列，形成错落的瀑布流（高度不同、不再整齐等高）
function splitColumns(items) {
  const cols = [
    { key: 0, items: [], weight: 0 },
    { key: 1, items: [], weight: 0 },
  ];
  (items || []).forEach((item) => {
    const target = cols[0].weight <= cols[1].weight ? cols[0] : cols[1];
    target.items.push(item);
    target.weight += clampRatio(item && item.ratio) + CARD_BODY_WEIGHT;
  });
  return cols;
}

// 按分类筛选照片占位，并补上卡片展示用的缩略图、分类名、比例/高度与已上传照片；key 为 all 时返回全部
function slotsFor(category, store) {
  const photosMap = store || {};
  return EXPLORE_SPOTS.filter(
    (spot) => category === "all" || spot.category === category,
  ).map((spot) => {
    const photos = Array.isArray(photosMap[spot.id]) ? photosMap[spot.id] : [];
    const coverPhoto = photos.length ? photos[0] : null;
    // 封面照片若已测量出真实宽高比，以真实比例为准；否则用机位预设的构图比例
    const ratio = clampRatio(
      coverPhoto && Number.isFinite(Number(coverPhoto.ratio)) && Number(coverPhoto.ratio) > 0
        ? coverPhoto.ratio
        : spot.ratio,
    );
    const metrics = thumbMetricsFor(ratio);
    return {
      ...spot,
      thumb: `/images/explore/thumb-${spot.category}.png`,
      categoryLabel: categoryLabel(spot.category),
      cover: coverPhoto ? coverPhoto.thumb || coverPhoto.url : "",
      hasPhotos: photos.length > 0,
      photoCount: photos.length,
      statusText: photos.length ? `已传 ${photos.length} 张` : "待上传",
      ratio: metrics.ratio,
      thumbHeight: metrics.thumbHeight,
      orientation: metrics.orientation,
    };
  });
}

// 循环加载：把机位列表重复 loops 份并生成唯一 uid（用于 wx:key 与瀑布流追加），
// 让探索视图 / 推荐区滑到底部时可继续接上内容而不出现“到底为止”
function repeatSlots(list, loops) {
  const src = Array.isArray(list) ? list : [];
  const count = Math.max(1, Math.floor(Number(loops) || 1));
  const out = [];
  for (let i = 0; i < count; i++) {
    src.forEach((item) => {
      out.push({ ...item, uid: item.id + "_" + i, loopIndex: i });
    });
  }
  return out;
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
  MASONRY_COLUMN_WIDTH_RPX,
  DEFAULT_ASPECT_RATIO,
  clampRatio,
  thumbMetricsFor,
  splitColumns,
  repeatSlots,
};
