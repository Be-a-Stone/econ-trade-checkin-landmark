// “地图任意标注地点”的纯数据工具：边界校验、自定义点创建与 marker 配置转换
const CUSTOM_MARKER_ID = 10001;
const CUSTOM_MARKER_NAME = "自定义拍照点";
const DEFAULT_MARKER_SIZE = 28;
const ACTIVE_MARKER_SIZE = 36;
const CUSTOM_MARKER_ICON = "/images/map/marker-custom.png";
const CALLOUT_COLOR = "#ffffff";
const CALLOUT_IDLE_BG = "#2f3b4a";
const CALLOUT_ACTIVE_BG = "#f08a24";

// 坐标是否落在 MAP_BOUNDS 矩形内（含边界点）
function isWithinBounds(latitude, longitude, bounds) {
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return false;
  }
  if (Number.isNaN(latitude) || Number.isNaN(longitude)) {
    return false;
  }
  if (!bounds || !bounds.southwest || !bounds.northeast) {
    return false;
  }
  const { southwest, northeast } = bounds;
  return (
    latitude >= southwest.latitude &&
    latitude <= northeast.latitude &&
    longitude >= southwest.longitude &&
    longitude <= northeast.longitude
  );
}

// 创建自定义标注点；坐标越界时返回 null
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
      callout: {
        content: place.name,
        display: active ? "ALWAYS" : "BYCLICK",
        color: CALLOUT_COLOR,
        fontSize: 12,
        bgColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
        borderRadius: 6,
        padding: 6,
        textAlign: "center",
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
