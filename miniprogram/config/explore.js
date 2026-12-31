// 探索页（校园风景照）静态配置：分类与照片占位清单
// 后续照片就绪后，为每个地点补充 image 字段（本地图片路径或云存储 fileID）即可在探索页直接展示。

const EXPLORE_CATEGORIES = [
  { key: "all", label: "全部" },
  { key: "building", label: "教学建筑" },
  { key: "sport", label: "运动场馆" },
  { key: "life", label: "生活日常" },
  { key: "nature", label: "自然风光" },
];

// 照片上传前先按真实校园地点保留空白占位卡片（area 为方位描述，与校准后的校园地图一致）。
// ratio 为占位图预设的构图比例（高 / 宽）：>1 为竖构图（卡片更高），<1 为横构图（卡片更矮）；
// 实际上传封面照片后以图片真实宽高为准（见 pages/index/index.js 的 measureCoverRatios）。
const EXPLORE_SPOTS = [
  { id: 1, title: "图书馆", area: "校园中北部", category: "building", ratio: 1.3 },
  { id: 2, title: "行政楼", area: "东南侧 · 崇德楼", category: "building", ratio: 0.72 },
  { id: 3, title: "第一教学楼", area: "西北侧 · 笃行楼", category: "building", ratio: 0.86 },
  { id: 4, title: "第二教学楼", area: "中北部 · 励行楼", category: "building", ratio: 1.22 },
  { id: 5, title: "实训楼", area: "东南侧 · 产教融合大楼", category: "building", ratio: 0.68 },
  { id: 6, title: "学生活动中心", area: "西部 · 会议中心", category: "building", ratio: 1.15 },
  { id: 7, title: "体育馆", area: "东部运动区", category: "sport", ratio: 0.75 },
  { id: 8, title: "田径场", area: "东北侧运动区", category: "sport", ratio: 0.66 },
  { id: 9, title: "篮球场", area: "图书馆北侧", category: "sport", ratio: 1.05 },
  { id: 10, title: "网球场", area: "图书馆东北侧", category: "sport", ratio: 0.74 },
  { id: 11, title: "学生食堂", area: "西北侧 · 餐厅", category: "life", ratio: 1.28 },
  { id: 12, title: "学校大门", area: "学林街入口", category: "life", ratio: 0.78 },
  { id: 13, title: "生活区林荫道", area: "西北生活区", category: "life", ratio: 1.34 },
  { id: 14, title: "爱心湖", area: "校园中心", category: "nature", ratio: 0.72 },
  { id: 15, title: "莲池", area: "校园南部", category: "nature", ratio: 1.18 },
  { id: 16, title: "校园绿地", area: "教学区周边", category: "nature", ratio: 0.8 },
];

module.exports = {
  EXPLORE_CATEGORIES,
  EXPLORE_SPOTS,
};
