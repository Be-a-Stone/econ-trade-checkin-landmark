// “地图任意标注地点”的纯数据工具：边界校验、自定义点创建与 marker 配置转换
const CUSTOM_MARKER_ID = 10001;
const CUSTOM_MARKER_NAME = "自定义拍照点";
const DEFAULT_MARKER_SIZE = 28;
const ACTIVE_MARKER_SIZE = 36;
const CUSTOM_MARKER_ICON = "/images/map/marker-custom.png";
// “经贸红”视觉：自定义点用暖橙气泡（与自定义 marker 的橙色呼应），选中态用亮橙
const CALLOUT_COLOR = "#ffffff";
const CALLOUT_IDLE_BG = "#e8631a";
const CALLOUT_ACTIVE_BG = "#d9251f";

// 坐标校验：默认不限制范围（任意地图位置均可）；仅在显式传入 bounds 时校验是否落在矩形内（含边界点）
function isWithinBounds(latitude, longitude, bounds) {
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return false;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return false;
  }
  if (!bounds || !bounds.southwest || !bounds.northeast) {
    return true;
  }
  const { southwest, northeast } = bounds;
  return (
    latitude >= southwest.latitude &&
    latitude <= northeast.latitude &&
    longitude >= southwest.longitude &&
    longitude <= northeast.longitude
  );
}

// 创建自定义标注点；坐标为非法数值时返回 null（bounds 可选，不传则不限制位置）
function createCustomPlace(point, bounds) {
  if (!point) {
    return null;
  }
  const { latitude, longitude } = point;
  if (!isWithinBounds(latitude, longitude, bounds)) {
    return null;
  }
  const rawName = typeof point.name === "string" ? point.name.trim() : "";
  return {
    latitude,
    longitude,
    name: rawName || CUSTOM_MARKER_NAME,
  };
}

// 将自定义标注点转换为 <map> markers 配置，使用固定 id 避开楼栋 id 1–8
function buildCustomMarkers(places, selectedId) {
  if (!Array.isArray(places)) {
    return [];
  }
  return places.map((place) => {
    const active = selectedId === CUSTOM_MARKER_ID;
    const size = active ? ACTIVE_MARKER_SIZE : DEFAULT_MARKER_SIZE;
    return {
      id: CUSTOM_MARKER_ID,
      latitude: place.latitude,
      longitude: place.longitude,
      title: place.name,
      iconPath: CUSTOM_MARKER_ICON,
      width: size,
      height: size,
      anchor: { x: 0.5, y: 1 },
      zIndex: active ? 50 : 20,
      callout: {
        content: place.name,
        display: active ? "ALWAYS" : "BYCLICK",
        color: CALLOUT_COLOR,
        fontSize: 12,
        bgColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
        padding: 7,
        textAlign: "center",
        anchorX: 0,
        anchorY: -4,
      },
    };
  });
}

module.exports = {
  CUSTOM_MARKER_ID,
  isWithinBounds,
  createCustomPlace,
  buildCustomMarkers,
};
