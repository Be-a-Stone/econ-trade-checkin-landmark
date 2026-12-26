// 校园地图基础配置与楼栋标注数据
// 坐标以浙江经贸职业技术学院（杭州市钱塘区学林街280号）为中心估算，
// 仅用于第一阶段演示；上线前请在微信开发者工具或腾讯地图坐标拾取器中逐栋校准。

// 学校大门坐标（位于 MAP_BOUNDS 南侧入口附近的估算位置，上线前需按实际位置校准）
const GATE_COORDINATE = {
  latitude: 30.3156,
  longitude: 120.3789,
};

const CAMPUS = {
  name: "浙江经贸职业技术学院",
  // 学校大门：默认视图与“复位”按钮均定位到大门
  gate: {
    name: "学校大门",
    ...GATE_COORDINATE,
  },
  center: { ...GATE_COORDINATE },
  defaultScale: 17,
  minScale: 14,
  maxScale: 20,
  focusScale: 19,
};

// 地图可浏览的边界范围（浙江金茂 / 校园核心区域）。
// 用户拖动或缩放使视口超出该矩形时，页面会自动把地图拉回范围内。
const MAP_BOUNDS = {
  southwest: {
    latitude: 30.3152,
    longitude: 120.3745,
  },
  northeast: {
    latitude: 30.3202,
    longitude: 120.382,
  },
};

// 后续可在每个楼栋上扩展 photoSpots、tags 等字段，供拍照地点与打卡功能复用。
const BUILDINGS = [
  {
    id: 1,
    name: "行政楼",
    latitude: 30.3183,
    longitude: 120.3788,
    description: "校园北侧主楼，门前广场视野开阔，适合拍摄建筑外立面。",
  },
  {
    id: 2,
    name: "图书馆",
    latitude: 30.3179,
    longitude: 120.3778,
    description: "校园中心地标，玻璃幕墙与台阶是常见的人像与建筑构图取景位。",
  },
  {
    id: 3,
    name: "第一教学楼",
    latitude: 30.3174,
    longitude: 120.3773,
    description: "西侧教学楼，连廊和窗格光影适合日常校园风拍摄。",
  },
  {
    id: 4,
    name: "第二教学楼",
    latitude: 30.317,
    longitude: 120.3781,
    description: "中部教学楼，课间人流与走廊纵深可作纪实题材。",
  },
  {
    id: 5,
    name: "实训楼",
    latitude: 30.3168,
    longitude: 120.3789,
    description: "东侧实训区域，现代风格外立面适合几何线条构图。",
  },
  {
    id: 6,
    name: "体育馆",
    latitude: 30.3163,
    longitude: 120.3774,
    description: "校园南侧运动场馆，操场看台与跑道适合运动主题拍摄。",
  },
  {
    id: 7,
    name: "学生食堂",
    latitude: 30.3165,
    longitude: 120.3783,
    description: "生活区中心，傍晚灯光与烟火气适合生活感记录。",
  },
  {
    id: 8,
    name: "学生活动中心",
    latitude: 30.3169,
    longitude: 120.3794,
    description: "社团活动聚集地，活动海报墙与走廊适合人文题材。",
  },
];

module.exports = {
  CAMPUS,
  BUILDINGS,
  MAP_BOUNDS,
};
