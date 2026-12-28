// 将楼栋业务数据转换为 <map> 组件所需的 markers 配置
const { metersPerPixel } = require("./scaleBar");

const DEFAULT_MARKER_SIZE = 34;
const ACTIVE_MARKER_SIZE = 42;
const PIN_ICON_DIR = "/images/map/pin/";
const DEFAULT_PIN_ICON = "library";
// “经贸红”视觉：选中态用校徽红高亮气泡，未选中态用暖白气泡深色字；气泡随缩放级别同比例放大
const CALLOUT_IDLE_BG = "#ffffff";
const CALLOUT_IDLE_COLOR = "#241a2b";
const CALLOUT_ACTIVE_BG = "#d9251f";
const CALLOUT_ACTIVE_COLOR = "#ffffff";
// 常驻地名注记（道路/校门/运动场/水体/楼栋名）：透明底白描边文字图，以低 zIndex marker 叠加
const LABEL_ICON_DIR = "/images/map/label/";
// 注记 marker id 从 40000 起（避开楼栋 1–8、自定义 10001、目标 20000+、定位 30001–30002）
const LABEL_MARKER_ID_BASE = 40000;
const LABEL_Z_INDEX = 4;
// 楼栋注记相对 pin 尖端向下的间距（CSS px）
const LABEL_GAP = 6;
// 参考地标（校门 / 运动场 / 水体）高亮 pin：id 从 50000 起，一次只显示一个
const LANDMARK_MARKER_ID_BASE = 50000;
const LANDMARK_PIN_ICON = "/images/map/pin/location-lit.png";
const LANDMARK_PIN_SIZE = 34;
const METERS_PER_DEGREE_LAT = 111320;

function calloutFor(building, active) {
  return {
    content: building.name,
    display: active ? "ALWAYS" : "BYCLICK",
    color: active ? CALLOUT_ACTIVE_COLOR : CALLOUT_IDLE_COLOR,
    fontSize: 12,
    bgColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: active ? CALLOUT_ACTIVE_BG : "rgba(120, 30, 25, 0.14)",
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

// 参考地标高亮 pin（校门/球场/水体没有常驻 pin，被搜索或宫格选中时才出现一个经贸红水滴）
function buildLandmarkMarker(spot, active) {
  if (!spot || !active) return null;
  return {
    id: LANDMARK_MARKER_ID_BASE,
    latitude: spot.latitude,
    longitude: spot.longitude,
    title: spot.name,
    iconPath: LANDMARK_PIN_ICON,
    width: LANDMARK_PIN_SIZE,
    height: LANDMARK_PIN_SIZE,
    anchor: { x: 0.5, y: 1 },
    zIndex: 52,
    callout: calloutFor(spot, true),
  };
}

// 将 config/mapLabels.js 的注记转换为 <map> markers 配置（纯展示图片，尺寸固定为 CSS px）。
// 带 buildingId 的楼栋注记与 pin 共用坐标，按当前缩放把固定屏幕像素偏移换算成经纬度，
// 使其始终落在 pin 尖端下方 LABEL_GAP 处；dx/dy 为配置里的微调（CSS px）。
function buildLabelMarkers(labels, buildings, scale) {
  if (!Array.isArray(labels) || !labels.length) {
    return [];
  }
  const zoom = typeof scale === "number" && Number.isFinite(scale) ? scale : 17;
  const buildingById = {};
  (buildings || []).forEach((building) => {
    buildingById[building.id] = building;
  });
  const markers = [];
  labels.forEach((label, index) => {
    const width = label.width || 40;
    const height = label.height || 17;
    let latitude = label.latitude;
    let longitude = label.longitude;
    if (label.buildingId != null) {
      const building = buildingById[label.buildingId];
      if (!building) return;
      const mpp = metersPerPixel(building.latitude, zoom);
      const downMeters = ((label.dy || 0) + LABEL_GAP + height / 2) * mpp;
      const rightMeters = (label.dx || 0) * mpp;
      const cosLat = Math.max(0.01, Math.cos((building.latitude * Math.PI) / 180));
      latitude = building.latitude - downMeters / METERS_PER_DEGREE_LAT;
      longitude = building.longitude + rightMeters / (METERS_PER_DEGREE_LAT * cosLat);
    }
    markers.push({
      id: LABEL_MARKER_ID_BASE + index,
      latitude,
      longitude,
      iconPath: LABEL_ICON_DIR + label.icon,
      width,
      height,
      anchor: { x: 0.5, y: 0.5 },
      zIndex: LABEL_Z_INDEX,
    });
  });
  return markers;
}

// 将 config/campusGeometry.js 的 [经度, 纬度] 轮廓转换为 <map> polygons / polyline 配置
// 底图配色不可自定义，用高德风色块叠加校园片区、绿地、楼栋、水系与校内道路提升清晰度。
function toLatLngPoints(ring) {
  return ring.map(([longitude, latitude]) => ({ latitude, longitude }));
}

function buildOverlay(areas, roads, details) {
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
  // 细节装饰线（跑道分道线、球场白线等）：统一转为最上层细白线
  (details || []).forEach((detail) => {
    (detail.lines || []).forEach((line) => {
      polyline.push({
        points: toLatLngPoints(line),
        color: detail.color,
        width: detail.width || 1,
        zIndex: detail.zIndex || 0,
        level: "abovelabels",
      });
    });
  });
  return { polygons, polyline };
}

module.exports = {
  LABEL_MARKER_ID_BASE,
  LANDMARK_MARKER_ID_BASE,
  buildMarkers,
  buildLandmarkMarker,
  buildLabelMarkers,
  buildOverlay,
};
