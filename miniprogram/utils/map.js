// 将楼栋业务数据转换为 <map> 组件所需的 markers 配置
const DEFAULT_MARKER_SIZE = 28;
const ACTIVE_MARKER_SIZE = 36;
const MARKER_ICON = "/images/map/marker.png";
const ACTIVE_MARKER_ICON = "/images/map/marker-active.png";

function buildMarkers(buildings, selectedId) {
  return buildings.map((building) => {
    const active = building.id === selectedId;
    const size = active ? ACTIVE_MARKER_SIZE : DEFAULT_MARKER_SIZE;
    return {
      id: building.id,
      latitude: building.latitude,
      longitude: building.longitude,
      title: building.name,
      iconPath: active ? ACTIVE_MARKER_ICON : MARKER_ICON,
      width: size,
      height: size,
      anchor: { x: 0.5, y: 1 },
      callout: {
        content: building.name,
        display: active ? "ALWAYS" : "BYCLICK",
        color: "#ffffff",
        fontSize: 12,
        bgColor: active ? "#07c160" : "#2f3b4a",
        borderRadius: 6,
        padding: 6,
        textAlign: "center",
      },
    };
  });
}

module.exports = {
  buildMarkers,
};
