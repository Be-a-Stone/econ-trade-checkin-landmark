// 将楼栋业务数据转换为 <map> 组件所需的 markers 配置
const { metersPerPixel } = require("./scaleBar");

const DEFAULT_MARKER_SIZE = 34;
const ACTIVE_MARKER_SIZE = 42;
const PIN_ICON_DIR = "/images/map/pin/";
const DEFAULT_PIN_ICON = "library";
// 液态玻璃 · 中性白视觉：选中态用深墨底白字高亮气泡，未选中态用白底深色字；气泡随缩放级别同比例放大
const CALLOUT_IDLE_BG = "#ffffff";
const CALLOUT_IDLE_COLOR = "#17181a";
const CALLOUT_ACTIVE_BG = "#1c1d21";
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
// 轮廓规整结果缓存：2D 与 3D 两套叠加层共用同一批 ring，避免模块加载时对同一轮廓重复抽稀/吸附
const SMOOTH_CACHE = typeof WeakMap === "function" ? new WeakMap() : null;

function calloutFor(building, active) {
  return {
    content: building.name,
    display: active ? "ALWAYS" : "BYCLICK",
    color: active ? CALLOUT_ACTIVE_COLOR : CALLOUT_IDLE_COLOR,
    fontSize: 12,
    bgColor: active ? CALLOUT_ACTIVE_BG : CALLOUT_IDLE_BG,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: active ? CALLOUT_ACTIVE_BG : "#17181a29",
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

// 楼栋轮廓规整：原始轮廓来自 z18 栅格追踪，带 1~3px 的像素台阶与小抖动。
// 先做道格拉斯-普克抽稀去掉台阶点，再把接近水平/垂直的边吸附成严格水平/垂直，
// 让楼栋边界像高德矢量楼块一样成为平滑利落的直线段（整体形状与原轮廓偏差 <= 容差）。
const SMOOTH_TOLERANCE_METERS = 1.24; // ≈ 2.4 个 z18 像素
const SMOOTH_MIN_POINTS = 9;
const AXIS_SNAP_DEG = 8;
const AXIS_SNAP_MIN_EDGE_METERS = 1.3; // ≈ 2.5px，更短的碎边不参与判定
const AXIS_SNAP_MAX_SHIFT_METERS = 3.6; // ≈ 7px，单个顶点最大吸附位移

function metersXY(ring, latRef) {
  const mx = METERS_PER_DEGREE_LAT * Math.cos((latRef * Math.PI) / 180);
  return ring.map(([lon, lat]) => [lon * mx, lat * METERS_PER_DEGREE_LAT]);
}

function xyToLatLng(xy, latRef) {
  const mx = METERS_PER_DEGREE_LAT * Math.cos((latRef * Math.PI) / 180);
  return xy.map(([x, y]) => [x / mx, y / METERS_PER_DEGREE_LAT]);
}

function rdpSimplify(xy, tol) {
  if (xy.length <= 2) return xy;
  const a = xy[0];
  const b = xy[xy.length - 1];
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy;
  let maxD = -1;
  let idx = 0;
  for (let i = 1; i < xy.length - 1; i++) {
    const p = xy[i];
    let d;
    if (len2 === 0) {
      d = Math.hypot(p[0] - a[0], p[1] - a[1]);
    } else {
      let t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2;
      t = Math.max(0, Math.min(1, t));
      d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    }
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= tol) return [a, b];
  const left = rdpSimplify(xy.slice(0, idx + 1), tol);
  const right = rdpSimplify(xy.slice(idx), tol);
  return left.slice(0, -1).concat(right);
}

// 轴向吸附：连续若干条接近水平（或接近垂直）的边合并成一条严格水平的边（y 取按边长的加权平均），
// 单顶点位移不超过 AXIS_SNAP_MAX_SHIFT_METERS，迭代到稳定为止
function rectifyAxes(xy) {
  const pts = xy.map((p) => [p[0], p[1]]);
  const n = pts.length;
  if (n < 4) return pts;
  const tanT = Math.tan((AXIS_SNAP_DEG * Math.PI) / 180);
  for (let iter = 0; iter < 10; iter++) {
    const hEdge = new Array(n).fill(false);
    const vEdge = new Array(n).fill(false);
    for (let i = 0; i < n; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % n];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      if (Math.hypot(dx, dy) < AXIS_SNAP_MIN_EDGE_METERS) continue;
      if (Math.abs(dy) <= Math.abs(dx) * tanT) hEdge[i] = true;
      else if (Math.abs(dx) <= Math.abs(dy) * tanT) vEdge[i] = true;
    }
    let changed = false;
    for (let typ = 0; typ < 2; typ++) {
      const flags = typ === 0 ? hEdge : vEdge;
      let hasTrue = false;
      let hasFalse = false;
      for (let i = 0; i < n; i++) {
        if (flags[i]) hasTrue = true;
        else hasFalse = true;
      }
      if (!hasTrue || !hasFalse) continue;
      const starts = [];
      for (let i = 0; i < n; i++) {
        if (flags[i] && !flags[(i - 1 + n) % n]) starts.push(i);
      }
      for (let s = 0; s < starts.length; s++) {
        const runEdges = [];
        let i = starts[s];
        while (flags[i % n] && runEdges.length < n) {
          runEdges.push(i % n);
          i++;
        }
        let wsum = 0;
        let csum = 0;
        const vs = {};
        for (let k = 0; k < runEdges.length; k++) {
          const ei = runEdges[k];
          const a = pts[ei];
          const b = pts[(ei + 1) % n];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          wsum += L;
          csum += L * (typ === 0 ? a[1] : a[0]);
          vs[ei] = true;
          vs[(ei + 1) % n] = true;
        }
        const avg = wsum ? csum / wsum : 0;
        const keys = Object.keys(vs);
        for (let k = 0; k < keys.length; k++) {
          const vi = Number(keys[k]);
          const cur = typ === 0 ? pts[vi][1] : pts[vi][0];
          if (Math.abs(cur - avg) <= AXIS_SNAP_MAX_SHIFT_METERS) {
            if (Math.abs(cur - avg) > 1e-9) changed = true;
            if (typ === 0) pts[vi][1] = avg;
            else pts[vi][0] = avg;
          }
        }
      }
    }
    if (!changed) break;
  }
  // 去掉吸附后重合的顶点
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = out[out.length - 1];
    if (!prev || Math.abs(prev[0] - p[0]) > 0.05 || Math.abs(prev[1] - p[1]) > 0.05) out.push(p);
  }
  while (out.length > 1 && Math.abs(out[0][0] - out[out.length - 1][0]) <= 0.05 && Math.abs(out[0][1] - out[out.length - 1][1]) <= 0.05) {
    out.pop();
  }
  return out.length >= 3 ? out : pts;
}

// 楼栋环规整：抽稀 → 轴向吸附，返回 [经度, 纬度] 环
function smoothRing(ring, tolMeters) {
  if (!ring || ring.length < SMOOTH_MIN_POINTS) return ring;
  if (SMOOTH_CACHE) {
    const cached = SMOOTH_CACHE.get(ring);
    if (cached && cached.tol === tolMeters) return cached.out;
  }
  const closed = ring.length > 1 && ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1];
  const open = closed ? ring.slice(0, -1) : ring;
  if (open.length < SMOOTH_MIN_POINTS) return ring;
  const latRef = open[0][1];
  const xy = metersXY(open, latRef);
  const n = xy.length;
  // 以离起点最远的顶点切成两段开放折线分别抽稀
  let far = 0;
  let farD = -1;
  for (let i = 1; i < n; i++) {
    const d = (xy[i][0] - xy[0][0]) * (xy[i][0] - xy[0][0]) + (xy[i][1] - xy[0][1]) * (xy[i][1] - xy[0][1]);
    if (d > farD) {
      farD = d;
      far = i;
    }
  }
  const keptA = rdpSimplify(xy.slice(0, far + 1), tolMeters);
  const keptB = rdpSimplify(xy.slice(far).concat([xy[0]]), tolMeters);
  const simplified = keptA.slice(0, -1).concat(keptB.slice(0, -1));
  if (simplified.length < 4) return ring;
  const rectified = rectifyAxes(simplified);
  const out = xyToLatLng(rectified, latRef);
  if (closed) out.push(out[0]);
  const result = out.length >= 3 ? out : ring;
  if (SMOOTH_CACHE) SMOOTH_CACHE.set(ring, { tol: tolMeters, out: result });
  return result;
}

// 配置里的 zIndex 约定为“数值越小越靠上”（开发者工具实测顺序）：
// 用地底色 50 → 绿地 42/41 → 运动场 36~32 → 楼栋 20 → 水系 10 → 湖心岛 9；道路 1/2；细节线 0。
// 真机原生地图 SDK 的绘制顺序相反（数值越大越靠上），因此真机需把 zIndex 反转为 BASE - z，
// 否则用地底色（zIndex 50，浅蓝 #dceaf0）会盖住校园内所有其他图层，整片校园被蓝白色块遮挡。
const OVERLAY_ZINDEX_BASE = 100;
function overlayZIndex(z, reverse) {
  const value = z || 0;
  return reverse ? OVERLAY_ZINDEX_BASE - value : value;
}

// TMap.PolylineStyle 对宽度要求整数（2.5 之类的值会被判为“width 属性无效”，开发者工具真机渲染层会刷出百余条渲染错误），
// 统一四舍五入并保证最小 1；borderWidth 为 0 时允许 0。
function normalizePolylineWidth(width, fallback) {
  const value = Number(width);
  if (!Number.isFinite(value)) return fallback;
  if (value <= 0) return 0;
  return Math.max(1, Math.round(value));
}

// 原生 <map> 的 polygons/polyline 颜色只接受 6/8 位十六进制（#RRGGBBAA，后两位为 alpha）。
// 真机原生地图 SDK 不解析 CSS 的 rgba()/rgb() 字符串：无法解析时会按默认(黑色)绘制，
// 表现为整片校园被黑色多边形盖住（开发者工具模拟器容错较好，只会在真机复现）。
// 因此这里统一把所有颜色（8 位 hex / 6 位 hex / rgb() / rgba()）归一化为 8 位 hex 字符串。
function toHex2(value) {
  const n = Math.max(0, Math.min(255, Math.round(Number(value) || 0)));
  return (n < 16 ? "0" : "") + n.toString(16);
}

function normalizeOverlayColor(color) {
  if (typeof color !== "string") return "#00000000";
  const value = color.trim();
  let m = value.match(/^#([0-9a-fA-F]{6})([0-9a-fA-F]{2})?$/);
  if (m) return "#" + m[1].toLowerCase() + (m[2] ? m[2].toLowerCase() : "ff");
  m = value.match(/^#([0-9a-fA-F]{3})$/);
  if (m) {
    const h = m[1];
    return ("#" + h[0] + h[0] + h[1] + h[1] + h[2] + h[2] + "ff").toLowerCase();
  }
  m = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i);
  if (m) {
    const a = m[4] === undefined ? 1 : Math.max(0, Math.min(1, Number(m[4])));
    return "#" + toHex2(m[1]) + toHex2(m[2]) + toHex2(m[3]) + toHex2(a * 255);
  }
  return value;
}

// 多边形描边：真机同色描边叠加会让校园叠加层"糊"，统一设为透明（alpha=00）+ strokeWidth 0；
// 颜色本身仍保留 RGB（hex），避免原生层把不可解析颜色渲染成黑色描边。
function normalizeTransparentStroke(color) {
  const hex = normalizeOverlayColor(color);
  if (/^#[0-9a-f]{6}[0-9a-f]{2}$/.test(hex)) return hex.slice(0, 7) + "00";
  return "#00000000";
}

function buildOverlay(areas, roads, details, options) {
  const reverse = !!(options && options.reverseZIndex);
  const polygons = [];
  (areas || []).forEach((area) => {
    (area.rings || []).forEach((ring) => {
      polygons.push({
        points: toLatLngPoints(area.smooth ? smoothRing(ring, SMOOTH_TOLERANCE_METERS) : ring),
        fillColor: normalizeOverlayColor(area.fillColor),
        strokeColor: normalizeTransparentStroke(area.strokeColor),
        strokeWidth: 0,
        zIndex: overlayZIndex(area.zIndex, reverse),
        // 面图层也放在 POI/文字之下，避免半透明色蒙住底图地名与图标
        level: "aboveroads",
      });
    });
  });
  const polyline = [];
  (roads || []).forEach((road) => {
    (road.lines || []).forEach((line) => {
      polyline.push({
        points: toLatLngPoints(line),
        color: normalizeOverlayColor(road.color),
        width: normalizePolylineWidth(road.width, 4),
        borderColor: normalizeOverlayColor(road.borderColor),
        borderWidth: normalizePolylineWidth(road.borderWidth, 0),
        zIndex: overlayZIndex(road.zIndex, reverse),
        // 道路只压在底图道路之上、楼块与 POI 图标/文字之下，避免白线遮挡底图地名与图标
        level: "aboveroads",
      });
    });
  });
  // 细节装饰线（跑道分道线、球场白线等）：统一转为最上层细白线
  (details || []).forEach((detail) => {
    (detail.lines || []).forEach((line) => {
      polyline.push({
        points: toLatLngPoints(line),
        color: normalizeOverlayColor(detail.color),
        width: normalizePolylineWidth(detail.width, 1),
        zIndex: overlayZIndex(detail.zIndex, reverse),
        level: "aboveroads",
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
