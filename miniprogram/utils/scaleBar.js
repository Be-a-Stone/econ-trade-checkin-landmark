// 地图比例尺计算：按 Web 墨卡托（GCJ-02 经纬度）把“米”换算成当前缩放级别下的屏幕像素，
// 再取 1/2/5×10^n 的“好看刻度”，得到高德/苹果地图风格的比例尺文案与线宽。
// scale 与微信 <map> 的 scale 属性一致（每 +1 级像素减半），基准 156543.03392 m/px 对应 256px 瓦片。

const EARTH_CIRCUMFERENCE_METERS = 40075016.686;
const TILE_SIZE = 256;
// 比例尺线段允许的最大长度（CSS px）；手机屏宽 375 时约为屏宽的 1/6
const MAX_BAR_WIDTH = 72;

function metersPerPixel(latitude, scale) {
  const lat = typeof latitude === "number" && Number.isFinite(latitude) ? latitude : 0;
  const zoom = typeof scale === "number" && Number.isFinite(scale) ? scale : 0;
  const cos = Math.max(0.01, Math.cos((lat * Math.PI) / 180));
  return (EARTH_CIRCUMFERENCE_METERS / TILE_SIZE) * cos / Math.pow(2, zoom);
}

function niceDistance(rawMeters) {
  if (!(rawMeters > 0)) return 1;
  const exponent = Math.floor(Math.log10(rawMeters));
  const base = Math.pow(10, exponent);
  const fraction = rawMeters / base;
  const nice = fraction >= 5 ? 5 : fraction >= 2 ? 2 : 1;
  return nice * base;
}

function formatDistance(meters) {
  if (meters >= 1000) {
    const km = meters / 1000;
    return (Number.isInteger(km) ? String(km) : String(Math.round(km * 10) / 10)) + "公里";
  }
  return Math.round(meters) + "米";
}

function formatDistanceEn(meters) {
  if (meters >= 1000) {
    const km = meters / 1000;
    const text = Number.isInteger(km) ? String(km) : km.toFixed(1);
    return text + " km";
  }
  return Math.round(meters) + " m";
}

// 返回 { meters, width, text, textEn }：
//   meters   比例尺代表的实际距离（米）
//   width    比例尺线段在屏幕上的长度（CSS px，20~72 之间）
//   text / textEn  中文 / 英文 文案
function buildScaleBar(latitude, scale, locale) {
  const mpp = metersPerPixel(latitude, scale);
  const meters = niceDistance(mpp * MAX_BAR_WIDTH);
  const width = Math.min(MAX_BAR_WIDTH, Math.round(meters / mpp));
  const text = locale === "en" ? formatDistanceEn(meters) : formatDistance(meters);
  return { meters, width, text, textEn: formatDistanceEn(meters) };
}

module.exports = {
  metersPerPixel,
  niceDistance,
  formatDistance,
  formatDistanceEn,
  buildScaleBar,
};
