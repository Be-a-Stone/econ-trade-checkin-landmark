// “长按地图新建目标”的纯数据工具：目标创建、marker 配置转换与按 id 查找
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

const TARGET_MARKER_ID_BASE = 20000;
const TARGET_MARKER_ICON = "/images/map/marker-target.png";
const TARGET_NAME_PREFIX = "目标";
const LONG_PRESS_DURATION = 500;
const LONG_PRESS_MOVE_TOLERANCE = 10;
const DEFAULT_MARKER_SIZE = 28;
const ACTIVE_MARKER_SIZE = 36;
// “经贸红”视觉：目标点用深红气泡（与目标 marker 的红系呼应），选中态用校徽红
const CALLOUT_COLOR = "#ffffff";
const CALLOUT_IDLE_BG = "#8f1512";
const CALLOUT_ACTIVE_BG = "#d9251f";

// 计算下一个可用的目标编号，避免删除后与已有目标 id 冲突
function nextTargetSequence(targets) {
  let maxSequence = 0;
  if (Array.isArray(targets)) {
    targets.forEach((target) => {
      if (target && typeof target.id === "number" && target.id > TARGET_MARKER_ID_BASE) {
        const sequence = target.id - TARGET_MARKER_ID_BASE;
        if (sequence > maxSequence) {
          maxSequence = sequence;
        }
      }
    });
  }
  return maxSequence + 1;
}

// 创建目标；坐标非法时返回 null，不修改传入数组。bounds 可选：不传则不限位置
function createTarget(point, targets, bounds) {
  if (!point) {
    return null;
  }
  const { latitude, longitude } = point;
  if (typeof latitude !== "number" || typeof longitude !== "number") {
    return null;
  }
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return null;
  }
  if (!isWithinBounds(latitude, longitude, bounds)) {
    return null;
  }
  const sequence = nextTargetSequence(targets);
  const rawName = typeof point.name === "string" ? point.name.trim() : "";
  return {
    id: TARGET_MARKER_ID_BASE + sequence,
    latitude,
    longitude,
    name: rawName || `${TARGET_NAME_PREFIX} ${sequence}`,
  };
}

// 将目标列表转换为 <map> markers 配置
function buildTargetMarkers(targets, selectedId) {
  if (!Array.isArray(targets)) {
    return [];
  }
  return targets.map((target) => {
    const active = target.id === selectedId;
    const size = active ? ACTIVE_MARKER_SIZE : DEFAULT_MARKER_SIZE;
    return {
      id: target.id,
      latitude: target.latitude,
      longitude: target.longitude,
      title: target.name,
      iconPath: TARGET_MARKER_ICON,
      width: size,
      height: size,
      anchor: { x: 0.5, y: 1 },
      zIndex: active ? 50 : 20,
      callout: {
        content: target.name,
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

// 按数字 id 查找目标，未命中返回 null
function findTargetById(targets, id) {
  if (!Array.isArray(targets) || typeof id !== "number" || Number.isNaN(id)) {
    return null;
  }
  const found = targets.find((target) => target && target.id === id);
  return found || null;
}

module.exports = {
  TARGET_MARKER_ID_BASE,
  TARGET_MARKER_ICON,
  TARGET_NAME_PREFIX,
  LONG_PRESS_DURATION,
  LONG_PRESS_MOVE_TOLERANCE,
  createTarget,
  buildTargetMarkers,
  findTargetById,
};
