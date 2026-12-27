// 校园地图基础配置与楼栋标注数据
// 坐标系说明：微信 <map> 组件与腾讯地图使用 GCJ-02，因此本文件所有坐标均为 GCJ-02。
// 数值基于 OpenStreetMap 校园轮廓与周边道路（WGS-84）经 WGS84→GCJ02 转换得到，
// 仅用于演示；上线前请在腾讯地图坐标拾取器或微信开发者工具中逐点校准。

// 学校大门坐标（校园南缘学林街一侧入口，GCJ-02，位于 MAP_BOUNDS 内）
const GATE_COORDINATE = {
  latitude: 30.31405,
  longitude: 120.38293,
};

const CAMPUS = {
  name: "浙江经贸职业技术学院",
  // 学校大门：位于校园南缘，仅作展示/后续导航参考，与默认中心分开配置
  gate: {
    name: "学校大门",
    ...GATE_COORDINATE,
  },
  // 地图默认中心：校园建成区中部（GCJ-02 校园轮廓内点），复位按钮回到这里
  center: {
    latitude: 30.31545,
    longitude: 120.3822,
  },
  defaultScale: 17,
  minScale: 14,
  maxScale: 20,
  focusScale: 19,
};

// 校园核心区范围（GCJ-02，覆盖整个校园轮廓并略留余量），仅作参考/数据范围说明。
// 说明：页面已不再限制可拖动范围，地图可自由浏览校园周边；此常量保留仅作校园范围描述。
const MAP_BOUNDS = {
  southwest: {
    latitude: 30.3135,
    longitude: 120.3786,
  },
  northeast: {
    latitude: 30.3186,
    longitude: 120.3858,
  },
};

// 后续可在每个楼栋上扩展 photoSpots、tags 等字段，供拍照地点与打卡功能复用。
// icon 对应 images/map/pin/<icon>.png（彩色水滴图标），与底部宫格图标一一对应。
const BUILDINGS = [
  {
    id: 1,
    name: "行政楼",
    icon: "admin",
    latitude: 30.316028,
    longitude: 120.383395,
    description: "校园北侧主楼，门前广场视野开阔，适合拍摄建筑外立面。",
  },
  {
    id: 2,
    name: "图书馆",
    icon: "library",
    latitude: 30.315627,
    longitude: 120.382394,
    description: "校园中心地标，玻璃幕墙与台阶是常见的人像与建筑构图取景位。",
  },
  {
    id: 3,
    name: "第一教学楼",
    icon: "teaching1",
    latitude: 30.315126,
    longitude: 120.381894,
    description: "西侧教学楼，连廊和窗格光影适合日常校园风拍摄。",
  },
  {
    id: 4,
    name: "第二教学楼",
    icon: "teaching2",
    latitude: 30.314727,
    longitude: 120.382694,
    description: "中部教学楼，课间人流与走廊纵深可作纪实题材。",
  },
  {
    id: 5,
    name: "实训楼",
    icon: "training",
    latitude: 30.314528,
    longitude: 120.383495,
    description: "东侧实训区域，现代风格外立面适合几何线条构图。",
  },
  {
    id: 6,
    name: "体育馆",
    icon: "stadium",
    latitude: 30.31445,
    longitude: 120.382,
    description: "校园南侧运动场馆，操场看台与跑道适合运动主题拍摄。",
  },
  {
    id: 7,
    name: "学生食堂",
    icon: "canteen",
    latitude: 30.314227,
    longitude: 120.382895,
    description: "生活区中心，傍晚灯光与烟火气适合生活感记录。",
  },
  {
    id: 8,
    name: "学生活动中心",
    icon: "activity",
    latitude: 30.314628,
    longitude: 120.383995,
    description: "社团活动聚集地，活动海报墙与走廊适合人文题材。",
  },
];

module.exports = {
  CAMPUS,
  BUILDINGS,
  MAP_BOUNDS,
};
