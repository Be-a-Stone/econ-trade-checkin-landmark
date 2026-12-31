// pages/index/index.js —— 校园地图主页（2D/3D 视角）
const { CAMPUS, BUILDINGS, LANDMARKS } = require("../../config/campus");
const { OVERLAY_AREAS, OVERLAY_ROADS, OVERLAY_DETAILS } = require("../../config/campusGeometry");
const { MAP_LABELS } = require("../../config/mapLabels");
const {
  LABEL_MARKER_ID_BASE,
  LANDMARK_MARKER_ID_BASE,
  buildMarkers,
  buildLandmarkMarker,
  buildLabelMarkers,
  buildOverlay,
} = require("../../utils/map");
const feedback = require("../../utils/feedback");
const { searchPlaces, listPlaces, searchSuggestions, landmarkIcon } = require("../../utils/placeSearch");
const { isFeatureEnabled } = require("../../config/features");
const { EXPLORE_CATEGORIES, EXPLORE_SPOTS } = require("../../config/explore");
const {
  navIndex,
  createNavState,
  navGestures,
  compassAngle,
  compassAngleFromMapRotate,
  compassDirectionFromAngle,
  compassDirectionFromMapRotate,
} = require("../../utils/navGlass");
const {
  MAX_PHOTO_COUNT,
  MAX_PHOTO_SIZE,
  UPLOAD_TAG_ICONS,
  categoryLabel,
  loadStoredPhotos,
  saveStoredPhotos,
  normalizePicked,
  slotsFor,
  splitColumns,
  repeatSlots,
} = require("../../utils/exploreStore");
const {
  createTarget,
  buildTargetMarkers,
  findTargetById,
  LONG_PRESS_DURATION,
  LONG_PRESS_MOVE_TOLERANCE,
} = require("../../utils/targets");

// 平台判定：开发者工具里 <map> polygons 的 zIndex 是“数值越小越靠上”（与 CSS 相反），
// 真机（iOS / Android 原生地图 SDK）则是“数值越大越靠上”。真机上需把配置里的 zIndex 反转，
// 否则用地底色（zIndex 50）会盖在绿地/运动场/楼栋/水系之上，表现为整片校园被浅蓝色块遮挡。
function isDevtoolsPlatform() {
  try {
    if (typeof wx !== "undefined") {
      const info =
        (typeof wx.getDeviceInfo === "function" && wx.getDeviceInfo()) ||
        (typeof wx.getSystemInfoSync === "function" && wx.getSystemInfoSync()) ||
        {};
      const platform = String(info.platform || "").toLowerCase();
      if (platform) return platform === "devtools";
    }
  } catch (err) {
    // 读取设备信息失败时按开发者工具顺序处理
  }
  return true;
}

const REVERSE_OVERLAY_ZINDEX = !isDevtoolsPlatform();

// 校园矢量叠加层（高德风色块），在页面加载时由静态配置一次性转换。
// 3D 视角下底图自带 3D 楼块，过滤掉平面楼栋轮廓（layer: "buildings"）避免两层叠压。
const OVERLAY_OPTIONS = { reverseZIndex: REVERSE_OVERLAY_ZINDEX };
const MAP_OVERLAY = buildOverlay(OVERLAY_AREAS, OVERLAY_ROADS, OVERLAY_DETAILS, OVERLAY_OPTIONS);
const MAP_OVERLAY_3D = buildOverlay(
  OVERLAY_AREAS.filter((area) => area.layer !== "buildings"),
  OVERLAY_ROADS,
  OVERLAY_DETAILS,
  OVERLAY_OPTIONS,
);

const MAP_ID = "campusMap";
// 3D 视角：进入 3D 时的默认俯仰角（<map> skew 取值 0~40）与手势同步时的角度精度
const VIEW_3D_DEFAULT_SKEW = 30;
const VIEW_ANGLE_MAX_SKEW = 40;
const VIEW_ANGLE_SYNC_STEP = 0.5;
// 判断“我的位置”坐标是否未变化时允许的误差（约 0.1 米）
const BOUNDS_EPSILON = 0.000001;
const PICK_TARGET_HINT = "长按地图位置新建目标";
const TARGET_LOCATE_FAIL = "当前位置获取失败，请重试";
const TARGET_CREATE_FAIL = "新建目标失败，请重试";
const TARGET_CREATED = "已新建目标";
const LOCATE_FAIL = "定位失败，请检查定位权限后重试";
// “我的位置”蓝点 marker（避开楼栋 1–8、目标 20000+）
const USER_LOCATION_MARKER_ID = 30001;
const USER_LOCATION_HALO_MARKER_ID = 30002;
const USER_LOCATION_ICON = "/images/map/location-dot.png";
const USER_LOCATION_HALO_ICON = "/images/map/location-halo.png";
const USER_LOCATION_DOT_SIZE = 22;
const USER_LOCATION_HALO_SIZE = 60;
// 底部面板（品牌条 + 两行地标宫格，含底部停靠栏留白）高度估算（rpx，与 index.wxss 的 --home-h 保持一致）。
// 运行时以实测值为准；地图中心点会被偏移到面板上方可见区域的中点，避免“我的位置”蓝点被面板遮挡。
const HOME_PANEL_HEIGHT_RPX = 530;
// 底部抽屉吸附档位：collapsed（仅把手，地图完整显示）/ half（品牌条 + 地标宫格，默认）/ expanded（展开推荐图片）
const SHEET_SNAPS = ["collapsed", "half", "expanded"];
const SHEET_DRAG_START = 6;

const USER_STORAGE_KEY = "photoMapUser";

// 生成底部导航 / 侧边入口的激活样式类：home / explore 是页内视图；“我的”是左侧独立按钮（抽屉打开时高亮）
function navActiveFor(view, mineActive) {
  return {
    home: view === "home" ? "nav-item-active" : "",
    explore: view === "explore" ? "nav-item-active" : "",
    mine: mineActive ? "nav-item-active" : "",
  };
}

// 页内视图切换（home | explore）：同步激活态、玻璃透镜索引与“我的”按钮高亮
function viewState(view, extra) {
  return Object.assign(
    {
      activeNav: view,
      navActive: navActiveFor(view, false),
      navLensIndex: navIndex(view),
      navPressedIndex: -1,
      mineActive: false,
    },
    extra || {},
  );
}

// 由“地图旋转角 + 设备真实方向”生成指南针状态：
// - 有设备方向（wx.onCompassChange 的 direction，0~360）：指针 = 设备朝向 + 地图旋转修正；方位文案按指针角度取八方位
// - 无设备方向（传感器不可用/未授权/仍为 0）：回退为基于 mapRotate 的展示（2D 指北、3D 反向旋转指北）
function compassStateFor(mapRotate, deviceDirection) {
  const rawRotate = Number(mapRotate);
  const rotate = Number.isFinite(rawRotate) ? rawRotate : 0;
  const rawDir = Number(deviceDirection);
  const hasDevice = Number.isFinite(rawDir) && deviceDirection !== null && deviceDirection !== undefined;
  if (hasDevice) {
    const angle = compassAngle(rotate, rawDir);
    return {
      compassAngle: angle,
      compassDirection: compassDirectionFromAngle(angle),
      compassNorthUp: Math.abs(angle) < 1 || Math.abs(angle - 360) < 1,
    };
  }
  return {
    compassAngle: compassAngleFromMapRotate(rotate),
    compassDirection: compassDirectionFromMapRotate(rotate),
    compassNorthUp: rotate === 0,
  };
}

// 给搜索结果 / 校园地标列表补上 active 标记：与当前选中的楼栋或参考地标联动高亮
function decoratePlaces(items, selectedId, selectedLandmarkId) {
  return (items || []).map((item, index) => ({
    ...item,
    // 搜索结果逐行轻浮入的错峰延迟（rpx 级毫秒数）：前 4 行 0/30/60/90ms，之后统一 120ms，避免长列表拖慢
    rowDelay: index < 4 ? index * 30 : 120,
    active:
      item.kind === "landmark"
        ? item.landmarkId === selectedLandmarkId
        : item.buildingId === selectedId,
  }));
}

// van-search 的 change / search 事件 detail 在不同版本里可能是字符串或 { value }
function searchDetailValue(e) {
  const raw = e && e.detail;
  if (typeof raw === "string") return raw;
  if (raw && typeof raw.value === "string") return raw.value;
  return "";
}

// 参考地标信息卡用的数据（附带图标）
function landmarkCardFor(spot) {
  return {
    id: spot.id,
    name: spot.name,
    description: spot.description,
    icon: landmarkIcon(spot.id),
    latitude: spot.latitude,
    longitude: spot.longitude,
  };
}

// 搜索结果点击时当前展示的是哪份列表（有关键词用搜索结果，否则用“校园地标”全量列表）
function searchSpool(data) {
  return data.searchKeyword ? data.searchResults || [] : data.searchAll || [];
}

function readStoredUser() {
  try {
    const user = wx.getStorageSync(USER_STORAGE_KEY);
    if (user && user.loggedIn === true) {
      return {
        loggedIn: true,
        nickName: user.nickName || "微信用户",
      };
    }
  } catch (err) {
    // 本地缓存不可用时按未登录处理
  }
  return { loggedIn: false, nickName: "" };
}

Page({
  data: {
    campus: CAMPUS,
    markers: [],
    overlayPolygons: MAP_OVERLAY.polygons,
    overlayPolylines: MAP_OVERLAY.polyline,
    // 2D/3D 视角：is3D 为 false 时 rotate/skew 恒为 0，保持默认 2D 体验
    is3D: false,
    mapRotate: 0,
    mapSkew: 0,
    latitude: CAMPUS.center.latitude,
    longitude: CAMPUS.center.longitude,
    scale: CAMPUS.defaultScale,
    selectedId: 0,
    selectedBuilding: null,
    // 参考地标（校门 / 运动场 / 水体）：选中态 + 高亮红 pin + 信息卡
    selectedLandmarkId: "",
    selectedLandmark: null,
    // 底部宫格“大门”项是否高亮（跟随 selectedLandmarkId === "gate"）
    gateActive: false,
    // 地点搜索面板
    searchOpen: false,
    // 搜索面板退场过渡：searchOpen 先置 false（逻辑上已关闭），searchClosing 维持节点挂载播放收起动画
    searchClosing: false,
    searchFocus: false,
    searchKeyword: "",
    searchResults: [],
    searchHints: searchSuggestions(),
    searchAll: decoratePlaces(listPlaces(), 0, ""),
    hintText: "",
    longPressTargetEnabled: false,
    targetPicking: false,
    pendingTargetPoint: null,
    targets: [],
    selectedTarget: null,
    // 底部导航当前页内视图：home（地图）| explore（探索）；“我的”是左侧独立抽屉入口，不再切换视图
    activeNav: "home",
    // 液态玻璃指南针（地图左上角）：指针旋转角（CSS deg，设备方向 + mapRotate 换算）+ 当前朝向方位文案 + 是否正北朝上
    compassAngle: 0,
    compassDirection: "北",
    compassNorthUp: true,
    // 真实设备方向（wx.onCompassChange 的 direction，0~360，0 为手机顶端朝北；传感器不可用时为 null）
    compassSensor: false,
    deviceDirection: null,
    // “我的”抽屉：mineActive 控制打开态与按钮高亮；sheetClosing 维持退场动画节点
    mineActive: false,
    sheetOpen: false,
    sheetClosing: false,
    // 导航项激活样式类（预先算好，模板里只做取值）
    navActive: { home: "nav-item-active", explore: "", mine: "" },
    // 液态玻璃导航：透镜索引（0 首页 / 1 探索）、拖动中、按住预亮索引
    ...createNavState("home"),
    // ===== 页内探索视图（原 pages/explore 合并进首页）=====
    exploreCategories: EXPLORE_CATEGORIES,
    activeCategory: "all",
    activeCategoryLabel: "全部机位",
    slots: [],
    // 两列瀑布流：按图片比例估算高度后贪心分配到左右两列（错落不等高）
    exploreColumns: [[], []],
    recommendedColumns: [[], []],
    // 循环加载：当前探索列表 / 抽屉推荐区已拼接的轮次（1 = 原始 16 个机位；滑到底部自动再追加一轮）
    exploreLoops: 1,
    recommendedLoops: 1,
    exploreUploadOpen: false,
    uploadSpotId: 0,
    uploadSpotTitle: "",
    uploadSpotArea: "",
    uploadSpotCategoryLabel: "",
    uploadTagIcon: UPLOAD_TAG_ICONS.building,
    uploadList: [],
    maxPhotoCount: MAX_PHOTO_COUNT,
    maxPhotoSize: MAX_PHOTO_SIZE,
    // 探索列表向下滚动时底部导航收起为仅图标（向上滚动恢复）
    navCompact: false,
    // 微信账号登录态（默认未登录，不影响地图与其他功能使用）
    loggedIn: false,
    nickName: "",
    // 是否正在显示“我的位置”蓝点（定位成功即显示，不再限制在校园范围内）
    showLocation: false,
    // 信息卡的内联定位样式（按底部面板实测高度计算，未测量时为空用 CSS 回退值）
    cardLiftStyle: "",
    // 底部可拖拽抽屉：吸附档位、当前高度(px)、拖动中标记、各档位高度(px)、推荐机位卡片（复用探索数据）
    sheetSnap: "half",
    sheetHeight: 0,
    sheetDragging: false,
    mapPageStyle: "",
    recommendedSlots: [],
  },

  onLoad() {
    const user = readStoredUser();
    this.applyState(
      {
        longPressTargetEnabled: isFeatureEnabled("longPressTarget"),
        loggedIn: user.loggedIn,
        nickName: user.nickName,
      },
      0,
    );
    // 探索视图：读取本地已上传照片缓存，生成机位卡片数据
    this.photoStore = loadStoredPhotos();
    const slots = slotsFor(this.data.activeCategory, this.photoStore);
    const recommendedSlots = slotsFor("all", this.photoStore);
    this.setData(
      Object.assign(
        { slots, recommendedSlots },
        this.columnsPatch(slots, recommendedSlots),
      ),
    );
  },

  onReady() {
    this.mapCtx = wx.createMapContext(MAP_ID, this);
    this.applyCenterOffset();
    this.measureHomePanel();
    this.measureNavTrack();
    // 测量失败不能影响首屏渲染
    try {
      this.measureSheet();
    } catch (err) {
      this.sheetHeights = this.sheetHeights || null;
    }
  },

  // ===== 底部抽屉（可上下拖拽、三档吸附）：测量把手/头部高度并计算三档高度(px) =====
  measureSheet() {
    if (typeof this.createSelectorQuery !== "function" || this.data.activeNav !== "home") return;
    // 注意：SelectorQuery.select() 返回 NodesRef（只有 boundingClientRect/fields 等方法，不能再链式 .select），
    // 需在同一 query 上分别 select 两个节点，最后一次 boundingClientRect 的回调会收到全部结果数组。
    const query = this.createSelectorQuery();
    query.select("#sheetHandle").boundingClientRect();
    query.select("#sheetHeader").boundingClientRect((res) => {
      const list = Array.isArray(res) ? res : [null, res];
      const handleH = Number(list[0] && list[0].height) || 56;
      const headerH = Number(list[1] && list[1].height) || 0;
      const info = this.windowMetrics();
      const safeBottom = Math.max(0, (Number(info.windowHeight) || 0) - (Number(info.safeAreaBottom) || Number(info.windowHeight) || 0));
      this.applySheetMetrics(handleH, headerH, safeBottom);
    });
    query.exec();
  },

  applySheetMetrics(handleH, headerH, safeBottom) {
    if (!(headerH > 0)) return;
    const { windowHeight, windowWidth } = this.windowMetrics();
    // 面板底部为停靠栏留白 126rpx（与 wxss padding-bottom 一致）+ 安全区
    const dockPad = Math.round((126 * windowWidth) / 750) + safeBottom;
    const collapsed = Math.round(handleH + dockPad);
    const half = Math.round(handleH + headerH + dockPad);
    const expanded = Math.round(Math.min(windowHeight - 72, Math.max(half + 240, windowHeight * 0.82)));
    this.sheetHeights = { collapsed, half, expanded };
    this.applySheetSnap(this.data.sheetSnap || "half");
  },

  // 应用吸附档位：height 内联、--home-h（供右侧按钮/信息卡让位）、信息卡卡片抬升与地图中心偏移
  applySheetSnap(snap) {
    const heights = this.sheetHeights;
    if (!heights || !heights[snap]) return;
    const h = heights[snap];
    const windowWidth = this.windowMetrics().windowWidth;
    this.homePanelHeightPx = h;
    this.homePanelHeightRpx = Math.round((h * 750) / windowWidth);
    this.setData({
      sheetSnap: snap,
      sheetDragging: false,
      sheetHeight: h,
      mapPageStyle: "--home-h: " + h + "px;",
      cardLiftStyle: "bottom: calc(" + h + "px + 108rpx + env(safe-area-inset-bottom));",
    });
    this.applyCenterOffset();
  },

  sheetHeightFor(snap) {
    const heights = this.sheetHeights;
    if (heights && heights[snap]) return heights[snap];
    return this.data.sheetHeight || Math.round(this.windowMetrics().windowHeight * 0.5);
  },

  onSheetTouchStart(e) {
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    if (!touch) return;
    if (!this.sheetHeights) {
      // 首次触摸时若尚未完成测量，按窗口估算兜底尺寸后继续
      const { windowHeight, windowWidth } = this.windowMetrics();
      const rpx = windowWidth / 750;
      this.sheetHeights = {
        collapsed: Math.round(84 * rpx + 126 * rpx),
        half: Math.round(84 * rpx + 460 * rpx + 126 * rpx),
        expanded: Math.round(Math.min(windowHeight - 72, windowHeight * 0.82)),
      };
      this.measureSheet();
    }
    this.sheetTouch = {
      startY: touch.clientY,
      startHeight: this.sheetHeightFor(this.data.sheetSnap),
      moved: false,
    };
    this.setData({ sheetDragging: true });
  },

  onSheetTouchMove(e) {
    const t = this.sheetTouch;
    if (!t) return;
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    if (!touch) return;
    const dy = touch.clientY - t.startY;
    if (!t.moved && Math.abs(dy) < SHEET_DRAG_START) return;
    t.moved = true;
    const heights = this.sheetHeights;
    const minH = heights.collapsed;
    const maxH = heights.expanded;
    let next = t.startHeight - dy;
    // 超过边界时阻尼（橡皮筋）
    if (next < minH) next = minH - (minH - next) * 0.35;
    if (next > maxH) next = maxH - (next - maxH) * 0.35;
    next = Math.round(next);
    if (next !== this.data.sheetHeight) this.setData({ sheetHeight: next });
  },

  onSheetTouchEnd() {
    const t = this.sheetTouch;
    this.sheetTouch = null;
    if (!t) {
      this.setData({ sheetDragging: false });
      return;
    }
    if (!t.moved) {
      // 未移动：视为轻点把手，切换到下一档（收起→半屏→展开→半屏）
      this.setData({ sheetDragging: false });
      this.onSheetHandleTap();
      return;
    }
    // 吸附到最近档位；快速轻扫时按方向选相邻档位
    const snap = this.nearestSnap(this.data.sheetHeight);
    this.applySheetSnap(snap);
  },

  onSheetTouchCancel() {
    this.sheetTouch = null;
    this.setData({ sheetDragging: false });
    this.applySheetSnap(this.data.sheetSnap);
  },

  nearestSnap(height) {
    const heights = this.sheetHeights;
    if (!heights) return this.data.sheetSnap;
    let best = this.data.sheetSnap;
    let bestDist = Infinity;
    SHEET_SNAPS.forEach((snap) => {
      const d = Math.abs(heights[snap] - height);
      if (d < bestDist) {
        bestDist = d;
        best = snap;
      }
    });
    return best;
  },

  // 把手轻点：在三个档位间循环（collapsed → half → expanded → half）
  onSheetHandleTap() {
    const order = ["collapsed", "half", "expanded"];
    const cur = order.indexOf(this.data.sheetSnap);
    let next;
    if (this.data.sheetSnap === "expanded") next = "half";
    else next = order[Math.min(order.length - 1, cur + 1)];
    this.applySheetSnap(next);
  },

  // 推荐区“去探索”：切到页内探索视图
  onSheetExploreAll() {
    this.switchView("explore");
  },

  // 实测底部面板（品牌条 + 两行地标宫格 + 底部导航）高度并换算成 rpx：
  // 大字号模式下文字换行会让面板变高，固定常量会把信息卡压在面板下面，这里以实测值为准。
  measureHomePanel() {
    if (typeof this.createSelectorQuery !== "function") return;
    // 探索视图中地图面板已卸载，跳过测量（组件重新挂载后再测）
    if (this.data.activeNav !== "home") return;
    const query = this.createSelectorQuery();
    query
      .select("#homePanel")
      .boundingClientRect((rect) => {
        const height = Number(rect && rect.height);
        if (!Number.isFinite(height) || height <= 0) return;
        const windowWidth = this.windowMetrics().windowWidth;
        const panelRpx = Math.round((height * 750) / windowWidth);
        if (panelRpx <= 0 || panelRpx === this.homePanelHeightRpx) return;
        this.homePanelHeightRpx = panelRpx;
        this.homePanelHeightPx = height;
        // 信息卡底边 = 面板实测高度（含底部停靠栏留白）+ 108rpx（与 index.wxss 中 .info-card 的偏移一致）
        const cardLiftStyle =
          "bottom: calc(" + panelRpx + "rpx + 108rpx + env(safe-area-inset-bottom));";
        this.setData({ cardLiftStyle });
        this.applyCenterOffset();
      })
      .exec();
  },

  windowMetrics() {
    const info =
      (typeof wx.getWindowInfo === "function" && wx.getWindowInfo()) ||
      wx.getSystemInfoSync();
    return {
      windowHeight: info.windowHeight || 667,
      windowWidth: info.windowWidth || 375,
      safeAreaBottom: info.safeArea && Number(info.safeArea.bottom) ? info.safeArea.bottom : info.windowHeight || 667,
    };
  },

  // 把地图中心点偏移到“底部面板上方可见区域”的中点（setCenterOffset 取值范围 0.25~0.75）。
  // 这样定位、复位等以中心点对齐的操作都落在用户真正看得见的位置，蓝点不会被面板盖住。
  applyCenterOffset() {
    if (!this.mapCtx || typeof this.mapCtx.setCenterOffset !== "function") return;
    const { windowHeight, windowWidth } = this.windowMetrics();
    const panelHeight =
      this.homePanelHeightPx || (HOME_PANEL_HEIGHT_RPX * windowWidth) / 750;
    const visibleHeight = Math.max(0, windowHeight - panelHeight);
    const ratio = Number(
      Math.min(0.75, Math.max(0.25, visibleHeight / 2 / windowHeight)).toFixed(3),
    );
    // 记录纵向偏移比例：latitude/longitude 对应的中心点位于视口高度的 ratio 处
    this.centerOffsetRatio = ratio;
    this.mapCtx.setCenterOffset({ offset: [0.5, ratio] });
  },

  onShow() {
    this.refreshUserLocation();
    this.startCompassWatch();
  },

  // ===== 真实指南针：wx.onCompassChange 监听设备方向；传感器不可用/未授权时静默回退到 mapRotate =====
  startCompassWatch() {
    if (typeof wx === "undefined" || typeof wx.onCompassChange !== "function") return;
    if (this.compassListening && this.compassStarted) return;
    const onCompass = (res) => {
      const direction = Number(res && res.direction);
      if (!Number.isFinite(direction) || direction < 0 || direction >= 360) return;
      // 降低 setData 频率：角度变化 < 1° 时忽略（传感器 5 次/秒）
      const prev = Number(this.data.deviceDirection);
      if (Number.isFinite(prev) && Math.abs(((direction - prev + 540) % 360) - 180) < 1) return;
      this.setData(
        Object.assign({ deviceDirection: direction, compassSensor: true }, compassStateFor(this.data.mapRotate, direction)),
      );
    };
    this._onCompassChange = onCompass;
    try {
      if (!this.compassListening) {
        wx.onCompassChange(onCompass);
        this.compassListening = true;
      }
      if (typeof wx.startCompass === "function") {
        wx.startCompass({
          success: () => {
            this.compassStarted = true;
          },
          fail: () => {
            // 未授权/不支持：保持监听注册但不更新；回退到 mapRotate 展示（不打扰用户）
            this.compassStarted = false;
          },
        });
      }
    } catch (err) {
      this.compassListening = false;
      this.compassStarted = false;
    }
  },

  stopCompassWatch() {
    if (!this.compassListening && !this.compassStarted) return;
    try {
      if (typeof wx.stopCompass === "function") wx.stopCompass({});
    } catch (err) {
      // 忽略停止失败
    }
    this.compassStarted = false;
    // 页面销毁时才移除监听；onHide 仅停止采集以省电
    if (this._compassOff && typeof this._compassOff === "function") {
      try {
        this._compassOff();
      } catch (err) {
        // 忽略
      }
      this._compassOff = null;
    }
  },

  // 获取当前位置（GCJ-02），定位成功即在地图上显示“我的位置”蓝点（不限校园范围）。
  // 进入页面时的自动刷新保持静默：失败不弹 toast，避免每次回到页面都被提示打扰；
  // 需要明确提示用户的情况由点击定位按钮的 onLocateUser 负责。
  refreshUserLocation() {
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        const latitude = Number(res && res.latitude);
        const longitude = Number(res && res.longitude);
        const valid = Number.isFinite(latitude) && Number.isFinite(longitude);
        this.setUserLocation(valid ? { latitude, longitude } : null);
      },
      fail: () => {
        this.setUserLocation(null);
      },
    });
  },

  // 右下定位按钮：重新定位并把地图移到我的位置
  onLocateUser() {
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        const latitude = Number(res && res.latitude);
        const longitude = Number(res && res.longitude);
        if (Number.isFinite(latitude) && Number.isFinite(longitude)) {
          // 一次 setData 合并蓝点与地图定位，避免先 updateMarkers 再移动地图的两次渲染
          this.userLocation = { latitude, longitude };
          this.applyState(
            {
              showLocation: true,
              latitude,
              longitude,
              scale: CAMPUS.focusScale,
            },
            this.data.selectedId,
          );
        } else {
          this.setUserLocation(null);
          feedback.toast(this, LOCATE_FAIL, "error");
        }
      },
      fail: () => {
        this.setUserLocation(null);
        feedback.toast(this, LOCATE_FAIL, "error");
      },
    });
  },

  onHide() {
    this.clearPressTimer();
    this.navTouchCancel();
    this.pauseCompassWatch();
  },

  // 页面隐藏：暂停指南针采集，避免后台无谓耗电；下次 onShow 再继续
  pauseCompassWatch() {
    try {
      if (typeof wx.stopCompass === "function") wx.stopCompass({});
    } catch (err) {
      // 忽略
    }
    this.compassStarted = false;
  },

  onUnload() {
    this.clearPressTimer();
    // 清掉退场定时器，避免页面卸载后继续 setData
    if (this.searchCloseTimer) clearTimeout(this.searchCloseTimer);
    if (this.sheetCloseTimer) clearTimeout(this.sheetCloseTimer);
    this.searchCloseTimer = null;
    this.sheetCloseTimer = null;
    if (this._navSettleTimer) clearTimeout(this._navSettleTimer);
    this._navSettleTimer = null;
    if (this._measurePanelTimer) clearTimeout(this._measurePanelTimer);
    this._measurePanelTimer = null;
    this.stopCompassWatch();
    if (this._compassOff) this._compassOff();
  },

  // 当前选中的参考地标在大地图上的高亮红 pin（没有选中时返回空数组）
  buildSelectedLandmarkMarker(state) {
    const s = state || this.data;
    const id = s.selectedLandmarkId;
    if (!id) return [];
    const spot = LANDMARKS.find((item) => item.id === id);
    const marker = buildLandmarkMarker(spot, true);
    return marker ? [marker] : [];
  },

  // 根据页面状态（可传入合并了本次改动的 state）生成完整 marker 列表
  buildMarkersFor(selectedId, state) {
    const s = state || this.data;
    return [
      // 3D 下俯仰/旋转会让屏幕像素偏移换算出的注记偏离 pin，先隐藏注记由 3D 楼块本身表达
      ...(s.is3D ? [] : buildLabelMarkers(MAP_LABELS, BUILDINGS, s.scale)),
      ...buildMarkers(BUILDINGS, selectedId),
      ...this.buildSelectedLandmarkMarker(s),
      ...buildTargetMarkers(s.targets, selectedId),
      ...this.buildUserLocationMarkers(s.showLocation),
    ];
  },

  // 把状态更新与 markers 刷新合并为一次 setData，避免每次交互触发两次 setData；
  // 同时刷新搜索结果 / 地标列表的 active 高亮，保证与地图 marker、底部宫格同步
  applyState(patch, selectedId) {
    // 只读取本次 patch 会影响的字段，避免每次交互都浅拷贝整份 this.data
    const landmarkId =
      patch.selectedLandmarkId !== undefined ? patch.selectedLandmarkId || "" : this.data.selectedLandmarkId || "";
    const next = {
      is3D: patch.is3D !== undefined ? patch.is3D : this.data.is3D,
      scale: patch.scale !== undefined ? patch.scale : this.data.scale,
      selectedLandmarkId: landmarkId,
      showLocation: patch.showLocation !== undefined ? patch.showLocation : this.data.showLocation,
      targets: patch.targets !== undefined ? patch.targets : this.data.targets,
    };
    this.setData({
      ...patch,
      selectedId,
      gateActive: landmarkId === "gate",
      markers: this.buildMarkersFor(selectedId, next),
      searchAll: decoratePlaces(this.data.searchAll, selectedId, landmarkId),
      searchResults: decoratePlaces(this.data.searchResults, selectedId, landmarkId),
    });
  },

  updateMarkers(selectedId) {
    this.setData({
      selectedId,
      markers: this.buildMarkersFor(selectedId),
    });
  },

  // 叠加一个醒目的大蓝点表示“我的位置”：外圈半透明光晕 + 内圈纯蓝实心点
  buildUserLocationMarkers(showLocation) {
    if (!showLocation || !this.userLocation) return [];
    const { latitude, longitude } = this.userLocation;
    return [
      {
        id: USER_LOCATION_HALO_MARKER_ID,
        latitude,
        longitude,
        iconPath: USER_LOCATION_HALO_ICON,
        width: USER_LOCATION_HALO_SIZE,
        height: USER_LOCATION_HALO_SIZE,
        anchor: { x: 0.5, y: 0.5 },
        zIndex: 98,
      },
      {
        id: USER_LOCATION_MARKER_ID,
        latitude,
        longitude,
        iconPath: USER_LOCATION_ICON,
        width: USER_LOCATION_DOT_SIZE,
        height: USER_LOCATION_DOT_SIZE,
        anchor: { x: 0.5, y: 0.5 },
        zIndex: 99,
      },
    ];
  },

  // 更新蓝点显示状态并同步 markers；位置与显示状态都没变化时不重复 setData
  setUserLocation(location) {
    const next = location || null;
    const prev = this.userLocation || null;
    const unchanged =
      (!next && !prev) ||
      (!!next &&
        !!prev &&
        Math.abs(next.latitude - prev.latitude) <= BOUNDS_EPSILON &&
        Math.abs(next.longitude - prev.longitude) <= BOUNDS_EPSILON);
    const showLocation = !!next;
    this.userLocation = next;
    if (this.data.showLocation === showLocation) {
      if (!unchanged) this.updateMarkers(this.data.selectedId);
    } else {
      this.applyState({ showLocation }, this.data.selectedId);
    }
  },

  // 点击地图上的标记：目标展示目标卡片，参考地标高亮 pin 展示地标卡片，楼栋展示楼栋卡片
  onMarkerTap(e) {
    const id = Number(e.detail.markerId);
    if (id === USER_LOCATION_MARKER_ID || id === USER_LOCATION_HALO_MARKER_ID) return;
    if (id === LANDMARK_MARKER_ID_BASE) {
      if (this.data.selectedLandmarkId) this.selectLandmark(this.data.selectedLandmarkId);
      return;
    }
    if (id >= LABEL_MARKER_ID_BASE) return;
    const target = findTargetById(this.data.targets, id);
    if (target) {
      this.selectTarget(target);
      return;
    }
    this.selectBuilding(id);
  },

  selectTarget(target) {
    if (!target) return;
    this.clearPressTimer();
    this.applyState(
      {
        selectedBuilding: null,
        selectedLandmarkId: "",
        selectedLandmark: null,
        selectedTarget: target,
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
      },
      target.id,
    );
  },

  // 选中参考地标（校门 / 运动场 / 水体）：地图居中放大、显示经贸红高亮 pin 与地标信息卡，
  // 同时收起楼栋/目标卡片，并关闭搜索面板（若正从搜索结果进入）
  selectLandmark(id, options) {
    const spot = LANDMARKS.find((item) => item.id === id);
    if (!spot) return;
    const opts = options || {};
    this.clearPressTimer();
    const patch = {
      selectedLandmarkId: spot.id,
      selectedLandmark: landmarkCardFor(spot),
      selectedBuilding: null,
      selectedTarget: null,
      targetPicking: false,
      pendingTargetPoint: null,
      hintText: "",
    };
    if (opts.focus !== false) {
      patch.latitude = spot.latitude;
      patch.longitude = spot.longitude;
      patch.scale = CAMPUS.focusScale;
    }
    this.applyState(patch, 0);
  },

  // 底部地标快捷入口：data-id 为 "gate" 时定位到学校大门（参考地标卡片），为数字楼栋 id 时定位并展示楼栋卡片
  onQuickLocationTap(e) {
    const rawId = e.currentTarget.dataset.id;
    if (rawId === "gate") {
      this.selectLandmark("gate");
      return;
    }
    const id = Number(rawId);
    if (Number.isFinite(id)) {
      this.selectBuilding(id, true);
    }
  },

  selectBuilding(id, focus) {
    const building = BUILDINGS.find((item) => item.id === id);
    if (!building) return;

    const patch = {
      selectedBuilding: building,
      selectedLandmarkId: "",
      selectedLandmark: null,
      selectedTarget: null,
      // 检索时点选地点：顺手收起搜索面板（保留退场动画节点）
      searchOpen: false,
      searchFocus: false,
      searchKeyword: "",
      searchResults: [],
    };
    if (this.data.searchOpen || this.data.searchClosing) {
      patch.searchClosing = true;
      this.scheduleSearchClose();
    }
    if (focus) {
      patch.latitude = building.latitude;
      patch.longitude = building.longitude;
      patch.scale = CAMPUS.focusScale;
    }
    // 定位完全由上面的 latitude/longitude/scale 驱动；
    // MapContext.moveToLocation 不接受坐标参数且只会跳到“当前定位点”，不要调用
    this.applyState(patch, id);
  },

  // ===== 地点搜索：打开 / 关闭面板、输入联想、点选定位 =====
  // 面板收起后保留 220ms 的退场动画节点（与 wxss 的 search-panel-out 时长一致）
  scheduleSearchClose() {
    if (this.searchCloseTimer) clearTimeout(this.searchCloseTimer);
    this.searchCloseTimer = setTimeout(() => {
      this.searchCloseTimer = null;
      this.setData({ searchClosing: false });
    }, 220);
  },

  onOpenSearch() {
    this.clearPressTimer();
    if (this.searchCloseTimer) {
      clearTimeout(this.searchCloseTimer);
      this.searchCloseTimer = null;
    }
    this.setData({
      searchOpen: true,
      searchClosing: false,
      searchFocus: true,
      searchKeyword: "",
      searchResults: [],
      searchAll: decoratePlaces(listPlaces(), this.data.selectedId, this.data.selectedLandmarkId),
    });
  },

  onCloseSearch() {
    const closing = this.data.searchOpen || this.data.searchClosing;
    this.setData({
      searchOpen: false,
      searchFocus: false,
      searchKeyword: "",
      searchResults: [],
      searchClosing: closing,
    });
    if (closing) this.scheduleSearchClose();
  },

  // 输入变化：实时匹配并更新 active 高亮
  onSearchChange(e) {
    const keyword = searchDetailValue(e);
    const results = keyword ? searchPlaces(keyword) : [];
    this.setData({
      searchKeyword: keyword,
      searchResults: decoratePlaces(results, this.data.selectedId, this.data.selectedLandmarkId),
    });
  },

  onSearchClear() {
    this.setData({ searchKeyword: "", searchResults: [] });
  },

  // 键盘“搜索”键：设为当前关键词；若有结果直接定位到第一条
  onSearchConfirm(e) {
    const raw = searchDetailValue(e);
    const keyword = raw || this.data.searchKeyword;
    const results = keyword ? searchPlaces(keyword) : [];
    const decorated = decoratePlaces(results, this.data.selectedId, this.data.selectedLandmarkId);
    this.setData({ searchKeyword: keyword, searchResults: decorated });
    if (decorated.length) {
      this.pickSearchResult(decorated[0]);
    }
  },

  // 点推荐词：填入搜索框并展示结果
  onSearchHintTap(e) {
    const keyword = String((e.currentTarget.dataset.keyword) || "");
    const results = keyword ? searchPlaces(keyword) : [];
    this.setData({
      searchKeyword: keyword,
      searchResults: decoratePlaces(results, this.data.selectedId, this.data.selectedLandmarkId),
    });
  },

  // 点搜索结果 / 校园地标列表项：关闭搜索面板并定位到对应地点
  onSearchResultTap(e) {
    const key = String((e.currentTarget.dataset.key) || "");
    const pool = searchSpool(this.data);
    const hit = pool.find((item) => item.key === key);
    if (hit) this.pickSearchResult(hit);
  },

  pickSearchResult(item) {
    if (!item) return;
    const closing = this.data.searchOpen || this.data.searchClosing;
    const closeSearch = { searchOpen: false, searchFocus: false, searchKeyword: "", searchResults: [], searchClosing: closing };
    if (item.kind === "building") {
      this.selectBuilding(item.buildingId, true);
      return;
    }
    this.selectLandmark(item.landmarkId, { focus: true });
    // 从搜索面板进入参考地标：同样收起搜索面板（selectLandmark 的 patch 里不带搜索态，这里补一次）
    this.setData(closeSearch);
    if (closing) this.scheduleSearchClose();
  },

  // 手势拖动/缩放/旋转/俯仰结束后：同步缩放值与 3D 视角角度（不再限制可拖动范围，可自由浏览校园周边）
  onRegionChange(e) {
    if (e.type !== "end" || !this.mapCtx) return;
    const detail = e.detail || {};
    this.syncViewAngles(detail);
    // regionchange end 的 detail 已带 scale，优先直接用，避免每次手势结束都多一次 getScale 异步桥接
    const detailScale = Number(detail.scale);
    if (Number.isFinite(detailScale)) {
      this.applyRegionScale(detailScale);
      return;
    }
    this.mapCtx.getScale({
      success: (scaleRes) => {
        this.applyRegionScale(Number(scaleRes && scaleRes.scale));
      },
    });
  },

  // 手势结束后同步缩放值；2D 下楼栋注记偏移按屏幕像素换算，缩放变化明显时重建 markers 以保持注记贴在 pin 下方
  applyRegionScale(scale) {
    if (!Number.isFinite(scale)) return;
    const prev = this.data.scale;
    if (scale === prev) return;
    this.data.scale = scale;
    // 3D 下不渲染注记，无需重建
    if (!this.data.is3D && Math.abs(scale - prev) >= 0.25) {
      this.updateMarkers(this.data.selectedId);
    }
  },

  // 同步手势产生的 rotate/skew 到页面状态（受控属性），归一化后按 0.1° 取整，变化不足阈值不 setData
  // 3D 下同步 rotate/skew；指南针始终跟随 mapRotate（2D 下 mapRotate 恒为 0 → 指针指北）
  syncViewAngles(detail) {
    const rawRotate = Number(detail && detail.rotate);
    const rawSkew = Number(detail && detail.skew);
    const patch = {};
    if (Number.isFinite(rawRotate)) {
      const rotate = Math.round((((rawRotate % 360) + 360) % 360) * 10) / 10;
      if (this.data.is3D && Math.abs(rotate - this.data.mapRotate) >= VIEW_ANGLE_SYNC_STEP) {
        patch.mapRotate = rotate;
        Object.assign(patch, compassStateFor(rotate, this.data.deviceDirection));
      }
    }
    if (this.data.is3D && Number.isFinite(rawSkew)) {
      const clamped = Math.min(VIEW_ANGLE_MAX_SKEW, Math.max(0, rawSkew));
      const skew = Math.round(clamped * 10) / 10;
      if (Math.abs(skew - this.data.mapSkew) >= VIEW_ANGLE_SYNC_STEP) {
        patch.mapSkew = skew;
      }
    }
    if (Object.keys(patch).length) {
      this.setData(patch);
    }
  },

  // 右下胶囊 2D/3D 切换：3D 开启俯仰、旋转与 3D 楼块，切回 2D 时角度归零
  onToggle3D() {
    this.clearPressTimer();
    const is3D = !this.data.is3D;
    this.applyState(
      {
        is3D,
        mapRotate: 0,
        mapSkew: is3D ? VIEW_3D_DEFAULT_SKEW : 0,
        ...compassStateFor(0, this.data.deviceDirection),
        overlayPolygons: is3D ? MAP_OVERLAY_3D.polygons : MAP_OVERLAY.polygons,
      },
      this.data.selectedId,
    );
  },

  // 视角回正：仅把旋转与俯仰归零（保持 3D 模式与当前中心点/缩放）
  onResetView() {
    if (!this.data.is3D) return;
    this.setData({ mapRotate: 0, mapSkew: 0, ...compassStateFor(0, this.data.deviceDirection) });
  },

  // 液态玻璃指南针点击回正：把地图旋转归零（3D 下同时把俯仰归零），保持当前中心点/缩放
  onResetCompass() {
    if (!this.data.is3D) {
      // 2D 下没有可旋转角度，保留当前设备方向，仅刷新指针
      this.setData(compassStateFor(0, this.data.deviceDirection));
      return;
    }
    this.setData({ mapRotate: 0, mapSkew: 0, ...compassStateFor(0, this.data.deviceDirection) });
  },

  onCloseCard() {
    this.applyState(
      {
        selectedBuilding: null,
        selectedLandmarkId: "",
        selectedLandmark: null,
        selectedTarget: null,
      },
      0,
    );
  },

  // 目标入口：切换长按选点模式
  onToggleTargetPicking() {
    if (!this.data.longPressTargetEnabled) return;
    if (this.data.targetPicking) {
      this.clearPressTimer();
      this.setData({
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
      });
      return;
    }
    this.clearPressTimer();
    this.applyState(
      {
        targetPicking: true,
        pendingTargetPoint: null,
        hintText: PICK_TARGET_HINT,
        selectedBuilding: null,
        selectedLandmarkId: "",
        selectedLandmark: null,
        selectedTarget: null,
      },
      0,
    );
  },

  clearPressTimer() {
    if (this.pressTimer) {
      clearTimeout(this.pressTimer);
      this.pressTimer = null;
    }
  },

  // 遮罩/面板上的空处理器：catchtap / catchtouchmove 阻止事件穿透到底层地图
  noop() {},

  getTouchPoint(e) {
    const touch =
      (e && e.touches && e.touches[0]) ||
      (e && e.changedTouches && e.changedTouches[0]);
    if (!touch) return null;
    return { x: touch.clientX, y: touch.clientY };
  },

  // 透明触控层按下：记录起点并启动长按计时
  onPressLayerStart(e) {
    if (!this.data.targetPicking) return;
    const point = this.getTouchPoint(e);
    this.clearPressTimer();
    this.pressTriggered = false;
    if (!point) return;
    this.pressStart = point;
    this.pressTimer = setTimeout(() => {
      this.pressTimer = null;
      this.pressTriggered = true;
      this.handleLongPress(point.x, point.y);
    }, LONG_PRESS_DURATION);
  },

  // 手指移动超过容差：视为拖动，取消长按
  onPressLayerMove(e) {
    if (!this.pressTimer) return;
    const point = this.getTouchPoint(e);
    if (!point || !this.pressStart) return;
    const distance = Math.sqrt(
      Math.pow(point.x - this.pressStart.x, 2) +
        Math.pow(point.y - this.pressStart.y, 2),
    );
    if (distance > LONG_PRESS_MOVE_TOLERANCE) {
      this.clearPressTimer();
    }
  },

  onPressLayerEnd() {
    this.clearPressTimer();
  },

  onPressLayerCancel() {
    this.clearPressTimer();
  },

  // 把长按触点换算为经纬度，合法则记录待确认点并展示快捷选项面板（不限校园范围）
  handleLongPress(clientX, clientY) {
    if (!this.data.targetPicking) return;
    wx.createSelectorQuery()
      .in(this)
      .select("#" + MAP_ID)
      .boundingClientRect((rect) => {
        if (!this.data.targetPicking) return;
        if (!rect) {
          this.showTargetToast(TARGET_LOCATE_FAIL);
          return;
        }
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        this.mapCtx.fromScreenLocation({
          x,
          y,
          success: (res) => {
            if (!this.data.targetPicking) return;
            const latitude = Number(res && res.latitude);
            const longitude = Number(res && res.longitude);
            if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
              this.showTargetToast(TARGET_LOCATE_FAIL);
              return;
            }
            this.setData({
              pendingTargetPoint: { latitude, longitude },
              hintText: PICK_TARGET_HINT,
            });
          },
          fail: () => {
            this.showTargetToast(TARGET_LOCATE_FAIL);
          },
        });
      })
      .exec();
  },

  showTargetToast(title) {
    feedback.toast(this, title, "info");
  },

  // 快捷选项面板：在此新建目标
  onConfirmCreateTarget() {
    const point = this.data.pendingTargetPoint;
    if (!point) return;
    const target = createTarget(point, this.data.targets);
    if (!target) {
      this.showTargetToast(TARGET_CREATE_FAIL);
      return;
    }
    const targets = [...this.data.targets, target];
    this.clearPressTimer();
    this.applyState(
      {
        targets,
        pendingTargetPoint: null,
        targetPicking: false,
        hintText: "",
        selectedBuilding: null,
        selectedLandmarkId: "",
        selectedLandmark: null,
        selectedTarget: target,
      },
      target.id,
    );
    this.showTargetToast(TARGET_CREATED);
  },

  // 快捷选项面板：取消 / 点击遮罩关闭
  onCancelTargetPicker() {
    this.clearPressTimer();
    this.setData({
      pendingTargetPoint: null,
      targetPicking: false,
      hintText: "",
    });
  },

  // 删除当前选中的目标
  onDeleteTarget() {
    const target = this.data.selectedTarget;
    if (!target) return;
    this.clearPressTimer();
    this.applyState(
      {
        targets: this.data.targets.filter((item) => item.id !== target.id),
        selectedTarget: null,
        pendingTargetPoint: null,
      },
      0,
    );
  },

  // ===== 底部导航：液态玻璃胶囊（首页 / 探索（独立页面） / 我的（底部抽屉）） =====
  // 轻点：原有 bindtap 逻辑保持不变；按住左右拖动：预览并松手切换
  onNavTap(e) {
    if (navGestures.navTapSuppressed.call(this)) return;
    const nav = String((e && e.currentTarget && e.currentTarget.dataset.nav) || "home");
    this.navCommit(nav);
  },

  // 手势松手确定的导航目标（由 navGlass 的 navTouchEnd 调用）
  navCommit(nav) {
    if (nav === "home" || nav === "explore") {
      if (this.data.activeNav === nav) {
        // 已在当前视图：透镜弹回原位
        this.navPulseSettle();
        return;
      }
      this.switchView(nav);
      return;
    }
    if (nav !== "mine") return;
    this.openMineSheet();
  },

  // 页内视图切换：地图 <-> 探索（不再 wx.navigateTo 跳独立页面，底部液态玻璃导航保持不动）
  switchView(view) {
    this.clearPressTimer();
    const patch = Object.assign(viewState(view), {
      // 切视图时清掉地图侧临时态（卡片 / 搜索 / 长按选点），回到地图时干净显示
      selectedBuilding: null,
      selectedLandmarkId: "",
      selectedLandmark: null,
      selectedTarget: null,
      searchOpen: false,
      searchFocus: false,
      searchKeyword: "",
      searchResults: [],
      targetPicking: false,
      pendingTargetPoint: null,
      hintText: "",
      // 探索视图的滚动收起只在探索内生效，切换时复位
      navCompact: false,
      sheetDragging: false,
    });
    // 离开探索时关闭正在进行的上传弹层
    if (view !== "explore" && this.data.exploreUploadOpen) {
      patch.exploreUploadOpen = false;
      patch.uploadList = [];
    }
    this.applyState(patch, 0);
    if (view === "explore") {
      // 探索视图首次进入时确保卡片与本地缓存同步
      if (!this.photoStore) this.photoStore = loadStoredPhotos();
      const slots = slotsFor(this.data.activeCategory, this.photoStore);
      const recommendedSlots = this.data.recommendedSlots && this.data.recommendedSlots.length
        ? this.data.recommendedSlots
        : slotsFor("all", this.photoStore);
      this.lastScrollTop = 0;
      this.lastScrollDir = "";
      this.scrollAcc = 0;
      this.setData(
        Object.assign(
          { slots, recommendedSlots, exploreLoops: 1, navCompact: false },
          this.columnsPatch(slots, recommendedSlots, { exploreLoops: 1 }),
        ),
      );
    } else {
      // 回到地图视图：等 #homePanel 节点重新挂载后实测面板高度，刷新信息卡与中心点偏移
      if (this._measurePanelTimer) clearTimeout(this._measurePanelTimer);
      this._measurePanelTimer = setTimeout(() => {
        this._measurePanelTimer = null;
        if (this.data.activeNav !== "home") return;
        this.measureHomePanel();
        this.measureSheet();
        this.measureNavTrack();
      }, 60);
    }
    this.navPulseSettle();
  },

  // 抽屉收起后保留 240ms 的退场动画节点（与 wxss 的 drawer-out 时长一致）
  scheduleSheetClose() {
    if (this.sheetCloseTimer) clearTimeout(this.sheetCloseTimer);
    this.sheetCloseTimer = setTimeout(() => {
      this.sheetCloseTimer = null;
      this.setData({ sheetClosing: false });
    }, 240);
  },

  // 打开“我的”抽屉：左侧独立圆形入口，不改变当前页内视图（地图 / 探索）
  openMineSheet() {
    this.clearPressTimer();
    if (this.sheetCloseTimer) {
      clearTimeout(this.sheetCloseTimer);
      this.sheetCloseTimer = null;
    }
    // 打开抽屉时收起可能存在的卡片 / 选点模式 / 搜索 / 上传弹层，避免层叠遮挡
    const patch = {
      mineActive: true,
      sheetOpen: true,
      sheetClosing: false,
      navActive: navActiveFor(this.data.activeNav, true),
      selectedBuilding: null,
      selectedLandmarkId: "",
      selectedLandmark: null,
      selectedTarget: null,
      searchOpen: false,
      searchFocus: false,
      searchKeyword: "",
      searchResults: [],
      targetPicking: false,
      pendingTargetPoint: null,
      hintText: "",
      exploreUploadOpen: false,
      uploadList: [],
    };
    this.applyState(patch, 0);
    this.navPulseSettle();
  },

  onCloseSheet() {
    if (!this.data.mineActive && !this.data.sheetClosing) return;
    this.setData({
      mineActive: false,
      sheetOpen: false,
      sheetClosing: true,
      navActive: navActiveFor(this.data.activeNav, false),
    });
    this.scheduleSheetClose();
  },

  // ===== 页内探索视图（原 pages/explore 的分类筛选、照片画廊、上传弹层逻辑） =====
  // 把机位列表按图片比例高度贪心分配到两列瀑布流，返回 setData 需要的 exploreColumns / recommendedColumns。
  // 列表会按 exploreLoops / recommendedLoops 重复拼接（repeatSlots 生成唯一 uid），实现无限循环浏览；
  // slotsFor 已按封面真实宽高比（normalizePicked 读到的 width/height）或机位预设 ratio 计算好 thumbHeight / orientation。
  columnsPatch(slots, recommended, options) {
    const opts = options || {};
    const exploreLoops = Math.max(1, Number(opts.exploreLoops !== undefined ? opts.exploreLoops : this.data.exploreLoops) || 1);
    const recommendedLoops = Math.max(1, Number(opts.recommendedLoops !== undefined ? opts.recommendedLoops : this.data.recommendedLoops) || 1);
    return {
      exploreColumns: splitColumns(repeatSlots(slots, exploreLoops)).map((col) => col.items),
      recommendedColumns: splitColumns(repeatSlots(recommended || slots, recommendedLoops)).map((col) => col.items),
    };
  },

  // 探索视图滚动到底部附近：再拼接一轮机位列表（保持滚动位置，无闪烁地继续向下浏览）
  appendExploreLoop() {
    if (this.data.activeNav !== "explore" || !this.data.slots.length) return;
    this.setData(
      Object.assign(
        { exploreLoops: this.data.exploreLoops + 1 },
        this.columnsPatch(this.data.slots, this.data.recommendedSlots, {
          exploreLoops: this.data.exploreLoops + 1,
        }),
      ),
    );
  },

  // 抽屉推荐区滚动到底部附近：再拼接一轮推荐机位
  appendRecommendedLoop() {
    if (!this.data.recommendedSlots.length) return;
    this.setData(
      Object.assign(
        { recommendedLoops: this.data.recommendedLoops + 1 },
        this.columnsPatch(this.data.slots, this.data.recommendedSlots, {
          recommendedLoops: this.data.recommendedLoops + 1,
        }),
      ),
    );
  },

  // 探索视图滚动事件：兼容原有 navCompact 收起逻辑 + 触底追加下一轮循环
  onExploreScroll(e) {
    this.onBodyScroll(e);
    const d = (e && e.detail) || {};
    const top = Number(d.scrollTop) || 0;
    const scrollHeight = Number(d.scrollHeight) || 0;
    if (scrollHeight > 0 && top + this.exploreViewportHeight() >= scrollHeight - 260) {
      this.appendExploreLoop();
    }
  },

  // 抽屉推荐区（sheet-body 内 scroll-view）滚动：仅展开档位可滚，触底追加推荐机位
  onSheetBodyScroll(e) {
    if (this.data.sheetSnap !== "expanded") return;
    const d = (e && e.detail) || {};
    const top = Number(d.scrollTop) || 0;
    const scrollHeight = Number(d.scrollHeight) || 0;
    if (scrollHeight > 0 && top + this.sheetViewportHeight() >= scrollHeight - 260) {
      this.appendRecommendedLoop();
    }
  },

  exploreViewportHeight() {
    if (!this._exploreViewportH) {
      const info = this.windowMetrics();
      this._exploreViewportH = Math.max(200, (info.windowHeight || 667) - Math.round((126 * info.windowWidth) / 750));
    }
    return this._exploreViewportH;
  },

  sheetViewportHeight() {
    const h = Number(this.data.sheetHeight) || 0;
    const info = this.windowMetrics();
    return Math.max(120, h - 120 - Math.round((126 * info.windowWidth) / 750));
  },

  // 取某个机位已上传的照片列表（容错：页面未走 onLoad 时从本地缓存补读）
  photosOf(id) {
    if (!this.photoStore) this.photoStore = loadStoredPhotos();
    return Array.isArray(this.photoStore[id]) ? this.photoStore[id] : [];
  },

  // 照片列表变化后：写回本地缓存，并同步上传弹层的 file-list 与卡片流
  syncPhotos() {
    const store = this.photoStore || {};
    saveStoredPhotos(store);
    const slots = slotsFor(this.data.activeCategory, store);
    const recommendedSlots = slotsFor("all", store);
    this.setData(
      Object.assign(
        {
          uploadList: this.photosOf(this.data.uploadSpotId).map((item) => ({ ...item })),
          slots,
          recommendedSlots,
        },
        this.columnsPatch(slots, recommendedSlots),
      ),
    );
  },

  onCategoryTap(e) {
    const key = String((e && e.currentTarget && e.currentTarget.dataset.key) || "all");
    if (key === this.data.activeCategory) return;
    if (!this.photoStore) this.photoStore = loadStoredPhotos();
    const slots = slotsFor(key, this.photoStore);
    this.setData(
      Object.assign(
        {
          activeCategory: key,
          activeCategoryLabel: key === "all" ? "全部机位" : categoryLabel(key),
          slots,
          exploreLoops: 1,
        },
        this.columnsPatch(slots, this.data.recommendedSlots, { exploreLoops: 1 }),
      ),
    );
  },

  // 点卡片上的“上传照片 / 继续上传”或已上传的封面图：打开该机位的上传弹层
  onOpenUpload(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    const spot = EXPLORE_SPOTS.find((item) => item.id === id);
    if (!spot) return;
    this.setData({
      exploreUploadOpen: true,
      uploadSpotId: spot.id,
      uploadSpotTitle: spot.title,
      uploadSpotArea: spot.area,
      uploadSpotCategoryLabel: categoryLabel(spot.category),
      uploadTagIcon: UPLOAD_TAG_ICONS[spot.category] || UPLOAD_TAG_ICONS.building,
      uploadList: this.photosOf(spot.id).map((item) => ({ ...item })),
    });
  },

  onCloseUpload() {
    this.setData({ exploreUploadOpen: false, uploadList: [] });
  },

  // van-uploader 选图 / 拍照完成：追加到当前机位（最多 maxPhotoCount 张）
  onUploaderAfterRead(e) {
    const id = this.data.uploadSpotId;
    if (!id) return;
    const files = normalizePicked(e && e.detail && e.detail.file);
    if (!files.length) return;

    if (!this.photoStore) this.photoStore = loadStoredPhotos();
    const existing = this.photosOf(id);
    const room = Math.max(0, MAX_PHOTO_COUNT - existing.length);
    const added = files.slice(0, room);
    if (!added.length) {
      feedback.toast(this, `每个机位最多 ${MAX_PHOTO_COUNT} 张，请先删除部分照片`, "warning");
      return;
    }
    this.photoStore[id] = existing.concat(added);
    this.syncPhotos();
    // 上传组件未提供宽高时，补读本地图片真实尺寸更新瀑布流比例（失败保留占位比例）
    this.fillMissingRatios(added);
    feedback.toast(this, `已添加 ${added.length} 张照片到「${this.data.uploadSpotTitle}」`, "success");
  },

  // 为缺少 ratio 的已选照片读取真实宽高（wx.getImageInfo 失败则保留占位比例）
  fillMissingRatios(files) {
    const pending = files.filter((f) => !f.ratio && f.url && typeof wx.getImageInfo === "function");
    if (!pending.length) return;
    let left = pending.length;
    pending.forEach((file) => {
      wx.getImageInfo({
        src: file.url,
        success: (res) => {
          const w = Number(res && res.width);
          const h = Number(res && res.height);
          if (w > 0 && h > 0) {
            file.ratio = Math.min(1.85, Math.max(0.55, h / w));
          }
        },
        complete: () => {
          left -= 1;
          if (left === 0) this.syncPhotos();
        },
      });
    });
  },

  // van-uploader 点缩略图右上角删除
  onUploaderDelete(e) {
    const index = Number(e && e.detail && e.detail.index);
    const store = this.photoStore || (this.photoStore = loadStoredPhotos());
    const existing = this.photosOf(this.data.uploadSpotId).slice();
    if (!Number.isInteger(index) || index < 0 || index >= existing.length) return;
    existing.splice(index, 1);
    store[this.data.uploadSpotId] = existing;
    this.syncPhotos();
  },

  // 选到超过 maxPhotoSize 的图片：van-uploader 不会触发 after-read，这里给出提示
  onUploaderOversize() {
    feedback.toast(this, "图片超过 10MB，请选择更小的照片", "warning");
  },

  // 选择照片失败（用户主动取消不打扰）
  onUploaderError(e) {
    const msg = String(e && e.detail && e.detail.errMsg || "");
    if (/cancel/i.test(msg)) return;
    feedback.toast(this, "选择照片失败，请重试", "error");
  },

  // 卡片封面临时文件失效（如重启小程序后 tempFilePath 过期）：清掉该机位照片，回到“待上传”
  onThumbError(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    if (!id) return;
    const store = this.photoStore || (this.photoStore = loadStoredPhotos());
    if (!Array.isArray(store[id]) || !store[id].length) return;
    delete store[id];
    saveStoredPhotos(store);
    const slots = slotsFor(this.data.activeCategory, store);
    const recommendedSlots = slotsFor("all", store);
    this.setData(
      Object.assign(
        { slots, recommendedSlots },
        this.columnsPatch(slots, recommendedSlots),
      ),
    );
  },

  // 列表滚动方向判定：向下滚动累计超过阈值 → 导航收起为仅图标；向上滚动 → 恢复图文
  // （与 GlassTabBar 的 collapseOnScroll 行为一致）
  onBodyScroll(e) {
    const top = Number(e && e.detail && e.detail.scrollTop) || 0;
    const last = typeof this.lastScrollTop === "number" ? this.lastScrollTop : top;
    const delta = top - last;
    this.lastScrollTop = top;
    if (Math.abs(delta) < 6) return;
    const direction = delta > 0 ? "down" : "up";
    if (this.lastScrollDir !== direction) {
      this.lastScrollDir = direction;
      this.scrollAcc = 0;
    }
    this.scrollAcc = (this.scrollAcc || 0) + Math.abs(delta);
    if (direction === "down" && !this.data.navCompact && this.scrollAcc > 28) {
      this.setData({ navCompact: true });
    } else if (direction === "up" && this.data.navCompact && this.scrollAcc > 14) {
      this.setData({ navCompact: false });
    }
  },

  // 微信登录：调用 wx.login 获取登录凭证；云开发 / 后端接入前先以本地登录态演示，
  // 未登录时地图等所有功能照常可用
  onWechatLogin() {
    if (this.data.loggedIn) return;
    const finish = (nickName) => {
      const name = nickName || "微信用户";
      try {
        wx.setStorageSync(USER_STORAGE_KEY, { loggedIn: true, nickName: name });
      } catch (err) {
        // 缓存写入失败不影响本次会话内的登录态
      }
      this.setData({ loggedIn: true, nickName: name });
      feedback.toast(this, "登录成功", "success");
    };
    wx.login({
      success: () => finish("微信用户"),
      fail: () => {
        feedback.toast(this, "微信登录失败，请重试", "error");
      },
    });
  },

  onLogout() {
    if (!this.data.loggedIn) return;
    try {
      wx.removeStorageSync(USER_STORAGE_KEY);
    } catch (err) {
      // 忽略缓存清理失败
    }
    this.setData({ loggedIn: false, nickName: "" });
    feedback.toast(this, "已退出登录", "info");
  },

  onRecenter() {
    this.clearPressTimer();
    this.applyState(
      {
        latitude: CAMPUS.center.latitude,
        longitude: CAMPUS.center.longitude,
        scale: CAMPUS.defaultScale,
        mapRotate: 0,
        mapSkew: 0,
        ...compassStateFor(0, this.data.deviceDirection),
        selectedBuilding: null,
        selectedLandmarkId: "",
        selectedLandmark: null,
        selectedTarget: null,
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
      },
      0,
    );
  },
  // 液态玻璃导航手势（来自 utils/navGlass：按住预览、拖动切换、松手落位）
  navTouchStart: navGestures.navTouchStart,
  navTouchMove: navGestures.navTouchMove,
  navTouchEnd: navGestures.navTouchEnd,
  navTouchCancel: navGestures.navTouchCancel,
  navTapSuppressed: navGestures.navTapSuppressed,
  navPulseSettle: navGestures.navPulseSettle,
  measureNavTrack: navGestures.measureNavTrack,
  onCompassTap: navGestures.onCompassTap,
});
