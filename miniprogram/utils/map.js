// 将楼栋业务数据转换为 <map> 组件所需的 markers 配置
const DEFAULT_MARKER_SIZE = 34;
const ACTIVE_MARKER_SIZE = 42;
const PIN_ICON_DIR = "/images/map/pin/";
const DEFAULT_PIN_ICON = "library";
// 高德风格：选中态用蓝色高亮气泡，未选中态用深色气泡；气泡随缩放级别同比例放大
const CALLOUT_IDLE_BG = "#ffffff";
const CALLOUT_IDLE_COLOR = "#1d2129";
const CALLOUT_ACTIVE_BG = "#1677ff";
const CALLOUT_ACTIVE_COLOR = "#ffffff";

function calloutFor(building, active) {
  return {
    content: building.name,
    display: active ? "ALWAYS" : "BYCLICK",
    color: active ? CALLOUT_ACTIVE_COLOR : CALLOUT_IDLE_COLOR,
    fontSize: 12,
    bgColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: active ? CALLOUT_ACTIVE_BG : "rgba(16, 36, 72, 0.12)",
    padding: 7,
    textAlign: "center",
    anchorX: 0,
    anchorY: -4,
  };
}

function buildMarkers(buildings, selectedId) {
  return buildings.map((building) => {
    const active = building.id === selectedId;
    const size = active ? ACTIVE_MARKER_SIZE : DEFAULT_MARKER_SIZE;
    const pin = building.icon || DEFAULT_PIN_ICON;
    return {
      id: building.id,
      latitude: building.latitude,
      longitude: building.longitude,
      title: building.name,
      iconPath: PIN_ICON_DIR + pin + ".png",
      width: size,
      height: size,
      anchor: { x: 0.5, y: 1 },
      zIndex: active ? 50 : 10,
      callout: calloutFor(building, active),
    };
  });
}

// 将 config/campusGeometry.js 的 [经度, 纬度] 轮廓转换为 <map> polygons / polyline 配置
// 底图配色不可自定义，用高德风色块叠加校园片区、绿地、楼栋、水系与校内道路提升清晰度。
function toLatLngPoints(ring) {
  return ring.map(([longitude, latitude]) => ({ latitude, longitude }));
}

function buildOverlay(areas, roads) {
  const polygons = [];
  (areas || []).forEach((area) => {
    (area.rings || []).forEach((ring) => {
      polygons.push({
        points: toLatLngPoints(ring),
        fillColor: area.fillColor,
        strokeColor: area.strokeColor,
        strokeWidth: area.strokeWidth || 1,
        zIndex: area.zIndex || 0,
        level: "abovelabels",
      });
    });
  });
  const polyline = [];
  (roads || []).forEach((road) => {
    (road.lines || []).forEach((line) => {
      polyline.push({
        points: toLatLngPoints(line),
        color: road.color,
        width: road.width || 4,
        borderColor: road.borderColor,
        borderWidth: road.borderWidth || 0,
        zIndex: road.zIndex || 0,
        level: "abovelabels",
      });
    });
  });
  return { polygons, polyline };
}

module.exports = {
  buildMarkers,
  buildOverlay,
};
