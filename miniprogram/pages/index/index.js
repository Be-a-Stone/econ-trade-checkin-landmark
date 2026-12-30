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
const { navIndex, createNavState, navGestures } = require("../../utils/navGlass");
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
// 底部面板（两行地标宫格 + 底部导航）高度（rpx，与 index.wxss 的 --home-h 保持一致）。
// 地图中心点会被偏移到面板上方可见区域的中点，避免“我的位置”蓝点被面板遮挡。
const HOME_PANEL_HEIGHT_RPX = 760;

const USER_STORAGE_KEY = "photoMapUser";

// 生成底部导航的激活样式类（首页只可能是 home 或 mine 抽屉）
function navActiveFor(nav) {
  return {
    home: nav === "home" ? "nav-item-active" : "",
    mine: nav === "mine" ? "nav-item-active" : "",
  };
}

// 底部导航走液态玻璃透镜：激活态改用 navActive（与拖动预览索引联动），旧的 nav-item-active 类名保留兼容
function setNavActive(nav, extra) {
  return Object.assign(
    {
      activeNav: nav,
      navActive: navActiveFor(nav),
      navLensIndex: navIndex(nav),
      navPressedIndex: -1,
    },
    extra || {},
  );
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
    // 底部导航当前激活项：home | mine；explore 是独立页面 pages/explore/explore，点它直接跳转
    activeNav: "home",
    // “我的”抽屉退场过渡：activeNav 先回到 home，sheetClosing 维持节点挂载播放收起动画
    sheetClosing: false,
    // 导航项激活样式类（预先算好，模板里只做取值）
    navActive: { home: "nav-item-active", mine: "" },
    // 液态玻璃导航：透镜索引（0/1/2）、拖动中、按住预亮索引、切换触发计数（驱动透镜滑动动画）
    ...createNavState("home"),
    // 微信账号登录态（默认未登录，不影响地图与其他功能使用）
    loggedIn: false,
    nickName: "",
    // 是否正在显示“我的位置”蓝点（定位成功即显示，不再限制在校园范围内）
    showLocation: false,
    // 信息卡的内联定位样式（按底部面板实测高度计算，未测量时为空用 CSS 回退值）
    cardLiftStyle: "",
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
  },

  onReady() {
    this.mapCtx = wx.createMapContext(MAP_ID, this);
    this.applyCenterOffset();
    this.measureHomePanel();
    this.measureNavTrack();
  },

  // 实测底部面板（品牌条 + 两行地标宫格 + 底部导航）高度并换算成 rpx：
  // 大字号模式下文字换行会让面板变高，固定常量会把信息卡压在面板下面，这里以实测值为准。
  measureHomePanel() {
    if (typeof this.createSelectorQuery !== "function") return;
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
        // 信息卡底边 = 面板实测高度 + 108rpx（与 index.wxss 中 .info-card 的偏移一致）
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
  syncViewAngles(detail) {
    if (!this.data.is3D) return;
    const rawRotate = Number(detail && detail.rotate);
    const rawSkew = Number(detail && detail.skew);
    const patch = {};
    if (Number.isFinite(rawRotate)) {
      const rotate = Math.round((((rawRotate % 360) + 360) % 360) * 10) / 10;
      if (Math.abs(rotate - this.data.mapRotate) >= VIEW_ANGLE_SYNC_STEP) {
        patch.mapRotate = rotate;
      }
    }
    if (Number.isFinite(rawSkew)) {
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
        overlayPolygons: is3D ? MAP_OVERLAY_3D.polygons : MAP_OVERLAY.polygons,
      },
      this.data.selectedId,
    );
  },

  // 视角回正：仅把旋转与俯仰归零（保持 3D 模式与当前中心点/缩放）
  onResetView() {
    if (!this.data.is3D) return;
    this.setData({ mapRotate: 0, mapSkew: 0 });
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
    if (nav === "home") {
      this.setData(setNavActive("home"));
      this.navPulseSettle();
      return;
    }
    if (nav === "explore") {
      this.openExplorePage();
      return;
    }
    if (nav !== "mine") return;
    this.openMineSheet();
  },

  // 探索：跳转到独立的探索页（高德“探索”同款整页，而不是从底部弹出的抽屉）
  openExplorePage() {
    this.clearPressTimer();
    this.setData(setNavActive("home"));
    wx.navigateTo({
      url: "/pages/explore/explore",
      fail: () => {
        feedback.toast(this, "探索页打开失败，请重试", "error");
      },
    });
  },

  // 抽屉收起后保留 240ms 的退场动画节点（与 wxss 的 drawer-out 时长一致）
  scheduleSheetClose() {
    if (this.sheetCloseTimer) clearTimeout(this.sheetCloseTimer);
    this.sheetCloseTimer = setTimeout(() => {
      this.sheetCloseTimer = null;
      this.setData({ sheetClosing: false });
    }, 240);
  },

  // 打开“我的”抽屉（探索页点“我的”返回地图页后也会调用这里）
  openMineSheet() {
    this.clearPressTimer();
    if (this.sheetCloseTimer) {
      clearTimeout(this.sheetCloseTimer);
      this.sheetCloseTimer = null;
    }
    // 打开抽屉时收起可能存在的卡片 / 选点模式，避免层叠遮挡
    this.applyState(
      {
        ...setNavActive("mine", { sheetClosing: false }),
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
      },
      0,
    );
  },

  onCloseSheet() {
    if (this.data.activeNav !== "mine" && !this.data.sheetClosing) return;
    this.setData(setNavActive("home", { sheetClosing: true }));
    this.scheduleSheetClose();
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
});
