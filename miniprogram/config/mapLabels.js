// 地图常驻地名注记配置（校门 / 运动场 / 水体 / 楼栋名；道路名由高德底图自带，不重复叠加）。
// 每项对应 images/map/label/<icon> 的透明底白描边文字图，作为低优先级 marker 叠加在 <map> 上，
// 位置来自高德 z18 栅格图上实际图标/文字中心（GCJ-02）。width/height 为屏幕 CSS px。
// 带 buildingId 的楼栋注记与楼栋 pin 共用 campus.js 坐标，渲染时自动偏移到 pin 下方，dx/dy 为微调（CSS px）。
const MAP_LABELS = [
  // 校门（坐标按高德 z18 栅格图上实际门形图标位置重新量取）
  { key: "gate-north", icon: "gate-north.png", latitude: 30.318192, longitude: 120.380883, width: 28, height: 17 },
  { key: "gate-north2", icon: "gate-north2.png", latitude: 30.318261, longitude: 120.379879, width: 35, height: 17 },
  { key: "gate-north3", icon: "gate-north3.png", latitude: 30.318261, longitude: 120.382025, width: 35, height: 17 },
  { key: "gate-east1", icon: "gate-east1.png", latitude: 30.317812, longitude: 120.385512, width: 35, height: 17 },
  { key: "gate-east", icon: "gate-east.png", latitude: 30.316664, longitude: 120.385512, width: 28, height: 17 },
  { key: "gate-south", icon: "gate-south.png", latitude: 30.314126, longitude: 120.382905, width: 28, height: 17 },
  // 运动场
  { key: "sport-basketball", icon: "sport-basketball.png", latitude: 30.317822, longitude: 120.382873, width: 40, height: 17 },
  { key: "sport-tennis", icon: "sport-tennis.png", latitude: 30.317812, longitude: 120.383506, width: 40, height: 17 },
  { key: "sport-track", icon: "sport-track.png", latitude: 30.317609, longitude: 120.384901, width: 40, height: 17 },
  // 水体
  { key: "water-heart", icon: "water-heart.png", latitude: 30.316404, longitude: 120.381939, width: 39, height: 17 },
  { key: "water-lotus", icon: "water-lotus.png", latitude: 30.315006, longitude: 120.382347, width: 28, height: 17 },
  // 楼栋名
  { key: "bld-admin", icon: "bld-admin.png", buildingId: 1, width: 40, height: 18 },
  { key: "bld-library", icon: "bld-library.png", buildingId: 2, width: 40, height: 18 },
  { key: "bld-teaching1", icon: "bld-teaching1.png", buildingId: 3, dx: -12, width: 63, height: 18 },
  { key: "bld-teaching2", icon: "bld-teaching2.png", buildingId: 4, width: 63, height: 18 },
  { key: "bld-training", icon: "bld-training.png", buildingId: 5, width: 40, height: 18 },
  { key: "bld-stadium", icon: "bld-stadium.png", buildingId: 6, width: 40, height: 17 },
  { key: "bld-canteen", icon: "bld-canteen.png", buildingId: 7, width: 52, height: 17 },
  { key: "bld-activity", icon: "bld-activity.png", buildingId: 8, dx: 10, width: 74, height: 18 },
];

module.exports = {
  MAP_LABELS,
};
