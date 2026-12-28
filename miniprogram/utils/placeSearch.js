// 首页地点搜索：把楼栋（BUILDINGS）与参考地标（LANDMARKS）统一成可搜索条目，
// 支持中文名 / 官方楼名 / 别名 / 拼音首字母（如 tushuguan → tsg）模糊匹配，并按相关度排序。
const { BUILDINGS, LANDMARKS, CAMPUS } = require("../config/campus");

// 拼音首字母（只覆盖校内地点常用的字；未收录的字按原字符参与匹配）
const INITIALS = {
  行: "x", 政: "z", 楼: "l", 图: "t", 书: "s", 馆: "g", 第: "d", 一: "y", 二: "e", 三: "s",
  教: "j", 学: "x", 实: "s", 训: "x", 体: "t", 育: "y", 生: "s", 食: "s", 堂: "t",
  活: "h", 动: "d", 中: "z", 心: "x", 大: "d", 门: "m", 南: "n", 北: "b", 东: "d",
  西: "x", 崇: "c", 德: "d", 笃: "d", 励: "l", 产: "c", 融: "r", 合: "h", 会: "h",
  议: "y", 餐: "c", 厅: "t", 田: "t", 径: "j", 场: "c", 篮: "l", 球: "q", 网: "w",
  爱: "a", 湖: "h", 莲: "l", 池: "c", 荷: "h", 花: "h", 操: "c", 跑: "p", 道: "d",
  办: "b", 公: "g", 校: "x", 园: "y", 创: "c", 业: "y", 自: "z", 习: "x", 阅: "y",
  览: "l", 室: "s", 运: "y", 馆: "g", 饭: "f", 综: "z", 体: "t", 工: "g", 程: "c",
  信: "x", 礼: "l", 义: "y", 仁: "r", 勤: "q", 俭: "j", 文: "w", 风: "f", 雨: "y",
};

function initialsOf(text) {
  let out = "";
  for (const ch of String(text || "")) {
    out += INITIALS[ch] || ch.toLowerCase();
  }
  return out;
}

// 少数地点的全拼（用于 tushuguan / shitang 这类完整拼音输入；不追求全量，够覆盖常用地点即可）
const PINYIN_SPELL = {
  图书馆: "tushuguan", 行政楼: "xingzhenglou", 崇德楼: "chongdelou", 笃行楼: "duxinglou",
  励行楼: "lixinglou", 产教融合大楼: "chanjiaoronghedalou", 体育馆: "tiyuguan", 学生食堂: "xueshengshitang",
  餐厅: "canting", 学生活动中心: "xueshenghuodongzhongxin", 会议中心: "huiyizhongxin",
  田径场: "tianjingchang", 篮球场: "lanqiuchang", 网球场: "wangqiuchang", 学校大门: "xuexiaodamen",
  学校南大门: "xuexiaonandamen", 南大门: "nandamen", 北门: "beimen", 东门: "dongmen",
  爱心湖: "aixihu", 莲池: "lianchi", 第一教学楼: "diyijiaoxuelou", 第二教学楼: "dierjiaoxuelou",
  食堂: "shitang", 南门: "nanmen", 大门: "damen", 校门: "xiaomen", 操场: "caochang",
  荷花池: "hehuachi", 心湖: "xinhu", 教学楼: "jiaoxuelou", 办公楼: "bangonglou", 实训: "shixun",
};

function normalize(text) {
  return String(text || "").trim().toLowerCase().replace(/\s+/g, "");
}

// 关键词对单个条目的命中分：完全相等 > 前缀 > 包含 > 拼音首字母命中；未命中返回 0
function scoreText(keyword, text, isAlias) {
  const target = normalize(text);
  if (!target || !keyword) return 0;
  const base = isAlias ? 6 : 10;
  if (target === keyword) return base + 6;
  if (target.indexOf(keyword) === 0) return base + 4;
  if (target.indexOf(keyword) !== -1) return base + 2;
  // 拼音首字母：如 tsg → 图书馆、jxl → 第X教学楼；只对 >=2 个字符的关键词生效，避免单字母噪声
  if (keyword.length >= 2 && /^[a-z]+$/.test(keyword)) {
    const init = initialsOf(text);
    if (init.indexOf(keyword) === 0) return base - 1;
    if (init.indexOf(keyword) !== -1) return base - 3;
    // 全拼前缀的弱匹配：tushu → 图书馆（仅当首字母也一致时才认）
    const py = PINYIN_SPELL[text];
    if (py && py.indexOf(keyword) === 0 && init.charAt(0) === keyword.charAt(0)) return base - 5;
  }
  return 0;
}

// 参考地标（没有常驻 pin 的校门/球场/水体）在列表里的图标：校门用 gate 图标，
// 田径场/篮球场/网球场借体育馆图标，爱心湖/莲池用水体图标，其余用“全部地标”
function landmarkIcon(id) {
  if (id === "gate" || id === "north-gate" || id === "east-gate") return "/images/map/landmark/gate.png";
  if (id === "track" || id === "basketball" || id === "tennis") return "/images/map/landmark/stadium.png";
  if (id === "heart-lake" || id === "lotus-pond") return "/images/map/landmark/water.png";
  return "/images/map/landmark/all.png";
}

// 所有可搜索条目：kind = "building"（带图标，点选高亮 pin）| "landmark"（校门/球场/水体，仅定位）
function buildSearchIndex() {
  const items = [];
  BUILDINGS.forEach((b) => {
    items.push({
      key: "building-" + b.id,
      kind: "building",
      buildingId: b.id,
      name: b.name,
      officialName: b.officialName || "",
      subtitle: b.officialName && b.officialName !== b.name ? "官方楼名 · " + b.officialName : "",
      icon: "/images/map/landmark/" + b.icon + ".png",
      latitude: b.latitude,
      longitude: b.longitude,
      texts: [b.name, b.officialName].concat(b.aliases || []),
    });
  });
  const gateName = CAMPUS.gate && CAMPUS.gate.name;
  (LANDMARKS || []).forEach((l) => {
    // 南大门在 BUILDINGS 里没有对应楼栋，但底栏宫格有“大门”入口，这里统一作为 landmark 展示
    const aliasList = l.id === "gate" ? [gateName].concat(l.aliases || []) : l.aliases || [];
    const isGate = l.id === "gate";
    items.push({
      key: "landmark-" + l.id,
      kind: "landmark",
      buildingId: 0,
      landmarkId: l.id,
      name: isGate ? "学校大门" : l.name,
      officialName: isGate ? "南大门" : "",
      subtitle: isGate ? "南大门 · 学林街入口" : "",
      icon: landmarkIcon(l.id),
      latitude: l.latitude,
      longitude: l.longitude,
      texts: [l.name].concat(aliasList),
    });
  });
  return items;
}

const SEARCH_INDEX = buildSearchIndex();

function toResult(it) {
  return {
    key: it.key,
    kind: it.kind,
    buildingId: it.buildingId,
    landmarkId: it.landmarkId || "",
    name: it.name,
    officialName: it.officialName,
    subtitle: it.subtitle,
    icon: it.icon,
    latitude: it.latitude,
    longitude: it.longitude,
  };
}

// 搜索：keyword 为空返回空数组；否则按总分降序（同分按原始顺序）返回最多 limit 条
function searchPlaces(keyword, limit) {
  const kw = normalize(keyword);
  if (!kw) return [];
  const max = typeof limit === "number" && limit > 0 ? limit : 12;
  const scored = [];
  SEARCH_INDEX.forEach((item, order) => {
    let best = 0;
    item.texts.forEach((text) => {
      const isAlias = text !== item.name && text !== item.officialName;
      best = Math.max(best, scoreText(kw, text, isAlias));
    });
    if (best > 0) scored.push({ item, score: best, order });
  });
  scored.sort((a, b) => b.score - a.score || a.order - b.order);
  return scored.slice(0, max).map((s) => toResult(s.item));
}

// 搜索框为空时展示的“校园地标”全量列表
function listPlaces() {
  return SEARCH_INDEX.map(toResult);
}

// 搜索无结果时的推荐关键词（取几个常用地点）
function searchSuggestions() {
  return ["图书馆", "食堂", "体育馆", "南门", "操场", "爱心湖"];
}

module.exports = {
  searchPlaces,
  listPlaces,
  searchSuggestions,
  initialsOf,
  landmarkIcon,
};
