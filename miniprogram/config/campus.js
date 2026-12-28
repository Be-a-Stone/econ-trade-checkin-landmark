// 校园地图基础配置与楼栋标注数据
// 坐标系说明：微信 <map> 组件与腾讯地图使用 GCJ-02，因此本文件所有坐标均为 GCJ-02。
// 数据来源：高德地图 z18 栅格瓦片上逐栋量取的建筑轮廓中心 + 学校官方校园地图的楼栋归属校准。
// 说明：学校真实楼名（笃行楼、励行楼、崇德楼、产教融合大楼等）与 App 内的展示名对应关系
// 写在每栋楼的 officialName 里；显示名保持原有叫法（与底部宫格图标、探索页、旧数据一致）。

// 学校南大门坐标（校园南缘学林街一侧入口，GCJ-02，位于 MAP_BOUNDS 内）
const GATE_COORDINATE = {
  latitude: 30.314154,
  longitude: 120.382905,
};

const CAMPUS = {
  name: "浙江经贸职业技术学院",
  // 学校南大门：位于校园南缘学林街，仅作展示/后续导航参考，与默认中心分开配置
  gate: {
    name: "学校南大门",
    ...GATE_COORDINATE,
  },
  // 地图默认中心：校园中部（图书馆南侧 / 中心湖东侧，GCJ-02），复位按钮回到这里
  center: {
    latitude: 30.316154,
    longitude: 120.382304,
  },
  defaultScale: 17,
  minScale: 14,
  maxScale: 20,
  focusScale: 19,
};

// 校园核心区范围（GCJ-02，覆盖整个校园轮廓与叠加层并略留余量），仅作参考/数据范围说明。
// 说明：页面已不再限制可拖动范围，地图可自由浏览校园周边；此常量保留仅作校园范围描述。
const MAP_BOUNDS = {
  southwest: {
    latitude: 30.3132,
    longitude: 120.3783,
  },
  northeast: {
    latitude: 30.3189,
    longitude: 120.3861,
  },
};

// 后续可在每个楼栋上扩展 photoSpots、tags 等字段，供拍照地点与打卡功能复用。
// icon 对应 images/map/pin/<icon>.png（彩色水滴图标），与底部宫格图标一一对应。
// aliases：搜索关键词（官方楼名 / 别称 / 功能），供首页地点搜索匹配。
const BUILDINGS = [
  {
    id: 1,
    name: "行政楼",
    officialName: "崇德楼",
    aliases: ["崇德楼", "办公楼", "行政"],
    icon: "admin",
    latitude: 30.314839,
    longitude: 120.383538,
    description: "位于校园东南部，学校行政办公室所在地，楼前广场视野开阔，适合拍摄建筑外立面。",
  },
  {
    id: 2,
    name: "图书馆",
    officialName: "图书馆",
    aliases: ["图书", "阅览室", "自习"],
    icon: "library",
    latitude: 30.317294,
    longitude: 120.382798,
    description: "校园中心地标，紧邻篮球场与网球场，穹顶建筑与台阶是常见的人像与建筑构图取景位。",
  },
  {
    id: 3,
    name: "第一教学楼",
    officialName: "笃行楼",
    aliases: ["笃行楼", "教学楼", "一教"],
    icon: "teaching1",
    latitude: 30.31759,
    longitude: 120.380024,
    description: "校园西北部教学楼，紧邻北门生活区，连廊和窗格光影适合日常校园风拍摄。",
  },
  {
    id: 4,
    name: "第二教学楼",
    officialName: "励行楼",
    aliases: ["励行楼", "教学楼", "二教"],
    icon: "teaching2",
    latitude: 30.317414,
    longitude: 120.38107,
    description: "校园中北部教学楼，课间人流与走廊纵深可作纪实题材。",
  },
  {
    id: 5,
    name: "实训楼",
    officialName: "产教融合大楼",
    aliases: ["产教融合大楼", "产教融合", "实训", "创业园"],
    icon: "training",
    latitude: 30.314835,
    longitude: 120.38496,
    description: "校园东部大型实训综合体，现代风格外立面适合几何线条构图。",
  },
  {
    id: 6,
    name: "体育馆",
    officialName: "体育馆",
    aliases: ["体育", "场馆", "运动馆"],
    icon: "stadium",
    latitude: 30.316016,
    longitude: 120.385094,
    description: "校园东部运动场馆，毗邻田径场，适合运动主题拍摄。",
  },
  {
    id: 7,
    name: "学生食堂",
    officialName: "餐厅",
    aliases: ["食堂", "餐厅", "饭堂"],
    icon: "canteen",
    latitude: 30.317923,
    longitude: 120.380169,
    description: "校园西北部生活区，靠近北门，傍晚灯光与烟火气适合生活感记录。",
  },
  {
    id: 8,
    name: "学生活动中心",
    officialName: "会议中心",
    aliases: ["会议中心", "活动中心", "会议室"],
    icon: "activity",
    latitude: 30.316432,
    longitude: 120.380829,
    description: "校园西部爱心湖南侧的活动聚集地，活动海报墙与走廊适合人文题材。",
  },
];

// 常驻地名注记里几个可搜索/可定位的参考点（与 mapLabels.js 一致，供“校门/球场/水体”搜索用）
const LANDMARKS = [
  {
    id: "gate",
    name: "学校南大门",
    aliases: ["南门", "南大门", "大门", "校门", "学林街"],
    latitude: GATE_COORDINATE.latitude,
    longitude: GATE_COORDINATE.longitude,
    description: "校园南缘学林街一侧的主入口，高德地图标注为“南门”。",
  },
  {
    id: "track",
    name: "田径场",
    aliases: ["操场", "跑道", "田径场"],
    latitude: 30.317609,
    longitude: 120.384901,
    description: "校园东北部标准田径场，毗邻篮球场与网球场。",
  },
  {
    id: "basketball",
    name: "篮球场",
    aliases: ["篮球场", "篮球"],
    latitude: 30.317822,
    longitude: 120.382873,
    description: "图书馆北侧的室外篮球场。",
  },
  {
    id: "tennis",
    name: "网球场",
    aliases: ["网球场", "网球"],
    latitude: 30.317812,
    longitude: 120.383506,
    description: "图书馆东北侧的室外网球场。",
  },
  {
    id: "north-gate",
    name: "北门",
    aliases: ["北门", "学源街"],
    latitude: 30.318192,
    longitude: 120.380883,
    description: "校园北缘学源街一侧的入口，靠近学生食堂与生活区。",
  },
  {
    id: "east-gate",
    name: "东门",
    aliases: ["东门", "东1门", "东大门", "文淙南路"],
    latitude: 30.316664,
    longitude: 120.385512,
    description: "校园东缘文淙南路一侧的入口，靠近体育馆与产教融合大楼。",
  },
  {
    id: "heart-lake",
    name: "爱心湖",
    aliases: ["爱心湖", "心湖", "湖"],
    latitude: 30.316404,
    longitude: 120.381939,
    description: "校园中部爱心形人工湖，周边步道适合风光与倒影拍摄。",
  },
  {
    id: "lotus-pond",
    name: "莲池",
    aliases: ["莲池", "荷花池", "荷花"],
    latitude: 30.315006,
    longitude: 120.382347,
    description: "校园南部的莲池，夏季荷花盛开。",
  },
];

module.exports = {
  CAMPUS,
  BUILDINGS,
  LANDMARKS,
  MAP_BOUNDS,
};
