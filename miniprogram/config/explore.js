// 探索页（校园风景照）静态配置：分类与照片占位清单
// 后续照片就绪后，为每个地点补充 image 字段（本地图片路径或云存储 fileID）即可在探索页直接展示。

const EXPLORE_CATEGORIES = [
  { key: "all", label: "全部" },
  { key: "building", label: "教学建筑" },
  { key: "sport", label: "运动场馆" },
  { key: "life", label: "生活日常" },
  { key: "nature", label: "自然风光" },
];

// 照片上传前先按真实校园地点保留空白占位卡片（area 为方位描述，与校准后的校园地图一致）
const EXPLORE_SPOTS = [
  { id: 1, title: "图书馆", area: "校园中北部", category: "building" },
  { id: 2, title: "行政楼", area: "东南侧 · 崇德楼", category: "building" },
  { id: 3, title: "第一教学楼", area: "西北侧 · 笃行楼", category: "building" },
  { id: 4, title: "第二教学楼", area: "中北部 · 励行楼", category: "building" },
  { id: 5, title: "实训楼", area: "东南侧 · 产教融合大楼", category: "building" },
  { id: 6, title: "学生活动中心", area: "西部 · 会议中心", category: "building" },
  { id: 7, title: "体育馆", area: "东部运动区", category: "sport" },
  { id: 8, title: "田径场", area: "东北侧运动区", category: "sport" },
  { id: 9, title: "篮球场", area: "图书馆北侧", category: "sport" },
  { id: 10, title: "网球场", area: "图书馆东北侧", category: "sport" },
  { id: 11, title: "学生食堂", area: "西北侧 · 餐厅", category: "life" },
  { id: 12, title: "学校大门", area: "学林街入口", category: "life" },
  { id: 13, title: "生活区林荫道", area: "西北生活区", category: "life" },
  { id: 14, title: "爱心湖", area: "校园中心", category: "nature" },
  { id: 15, title: "莲池", area: "校园南部", category: "nature" },
  { id: 16, title: "校园绿地", area: "教学区周边", category: "nature" },
];

module.exports = {
  EXPLORE_CATEGORIES,
  EXPLORE_SPOTS,
};
