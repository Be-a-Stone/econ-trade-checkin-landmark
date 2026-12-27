// pages/index/index.js —— 校园 2D 地图主页
const { CAMPUS, BUILDINGS, MAP_BOUNDS } = require("../../config/campus");
const { OVERLAY_AREAS, OVERLAY_ROADS } = require("../../config/campusGeometry");
const { buildMarkers, buildOverlay } = require("../../utils/map");

// 校园矢量叠加层（高德风色块），在页面加载时由静态配置一次性转换
const MAP_OVERLAY = buildOverlay(OVERLAY_AREAS, OVERLAY_ROADS);

// 自定义标注依赖成员 A 的公共模块（config/features.js、utils/customMarker.js）。
// 在 A 的分支合入 dev 之前，页面降级为功能关闭状态，现有楼栋地图行为保持不变。
let isFeatureEnabled = () => false;
let CUSTOM_MARKER_ID = 10001;
let isWithinBounds = () => false;
let createCustomPlace = () => null;
let buildCustomMarkers = () => [];
try {
  isFeatureEnabled = require("../../config/features").isFeatureEnabled;
} catch (err) {
  // features 模块尚未合入：功能开关保持关闭
}
try {
  ({
    CUSTOM_MARKER_ID,
    isWithinBounds,
    createCustomPlace,
    buildCustomMarkers,
  } = require("../../utils/customMarker"));
} catch (err) {
  // customMarker 模块尚未合入：标注入口不展示
}

// 长按新建目标依赖成员 A 的 utils/targets.js 与 config/features.js 的 longPressTarget 开关。
// A 的切片尚未合入时保持关闭状态（入口隐藏、不渲染触控层），页面行为与原来一致。
let createTarget = () => null;
let buildTargetMarkers = () => [];
let findTargetById = () => null;
let LONG_PRESS_DURATION = 500;
let LONG_PRESS_MOVE_TOLERANCE = 10;
try {
  const targetsModule = require("../../utils/targets");
  if (typeof targetsModule.createTarget === "function") {
    createTarget = targetsModule.createTarget;
  }
  if (typeof targetsModule.buildTargetMarkers === "function") {
    buildTargetMarkers = targetsModule.buildTargetMarkers;
  }
  if (typeof targetsModule.findTargetById === "function") {
    findTargetById = targetsModule.findTargetById;
  }
  if (typeof targetsModule.LONG_PRESS_DURATION === "number") {
    LONG_PRESS_DURATION = targetsModule.LONG_PRESS_DURATION;
  }
  if (typeof targetsModule.LONG_PRESS_MOVE_TOLERANCE === "number") {
    LONG_PRESS_MOVE_TOLERANCE = targetsModule.LONG_PRESS_MOVE_TOLERANCE;
  }
} catch (err) {
  // targets 模块尚未合入：目标入口不展示
}

const MAP_ID = "campusMap";
// 判定视口是否越界时允许的坐标误差（约 0.1 米）
const BOUNDS_EPSILON = 0.000001;
const ANNOTATE_HINT = "点击地图选择标注位置";
const OUT_OF_BOUNDS_HINT = "所选位置超出可标注范围，请在地图范围内重新选择";
const PICK_TARGET_HINT = "长按地图位置新建目标";
const TARGET_LOCATE_FAIL = "当前位置获取失败，请重试";
const TARGET_OUT_OF_BOUNDS = "所选位置超出可创建目标范围";
const TARGET_CREATE_FAIL = "新建目标失败，请重试";
const TARGET_CREATED = "已新建目标";
const LOCATE_FAIL = "定位失败，请检查定位权限后重试";
const LOCATE_OUT_OF_CAMPUS = "当前不在校园范围内，暂不显示你的位置";
// 自定义“我的位置”蓝点 marker（避开楼栋 1–8、自定义点 10001、目标 20000+）
const USER_LOCATION_MARKER_ID = 30001;
const USER_LOCATION_HALO_MARKER_ID = 30002;
const USER_LOCATION_ICON = "/images/map/location-dot.png";
const USER_LOCATION_HALO_ICON = "/images/map/location-halo.png";
const USER_LOCATION_DOT_SIZE = 22;
const USER_LOCATION_HALO_SIZE = 60;
// 底部面板（两行地标宫格 + 底部导航）高度（rpx，与 index.wxss 的 --home-h 保持一致）。
// 地图中心点会被偏移到面板上方可见区域的中点，避免“我的位置”蓝点被面板遮挡。
const HOME_PANEL_HEIGHT_RPX = 570;

Page({
  data: {
    campus: CAMPUS,
    buildings: BUILDINGS,
    markers: [],
    overlayPolygons: MAP_OVERLAY.polygons,
    overlayPolylines: MAP_OVERLAY.polyline,
    latitude: CAMPUS.center.latitude,
    longitude: CAMPUS.center.longitude,
    scale: CAMPUS.defaultScale,
    selectedId: 0,
    selectedBuilding: null,
    customMarkerEnabled: false,
    annotating: false,
    hintText: "",
    hintError: false,
    customPlaces: [],
    selectedCustomPlace: null,
    longPressTargetEnabled: false,
    targetPicking: false,
    pendingTargetPoint: null,
    targets: [],
    selectedTarget: null,
    // 仅当定位结果落在校园范围（MAP_BOUNDS）内时才显示“我的位置”蓝点
    showLocation: false,
  },

  onLoad() {
    this.setData({
      customMarkerEnabled: isFeatureEnabled("customMarker"),
      longPressTargetEnabled: isFeatureEnabled("longPressTarget"),
    });
    this.updateMarkers(0);
  },

  onReady() {
    this.mapCtx = wx.createMapContext(MAP_ID, this);
    this.applyCenterOffset();
  },

  // 把地图中心点偏移到“底部面板上方可见区域”的中点（setCenterOffset 取值范围 0.25~0.75）。
  // 这样定位、复位等以中心点对齐的操作都落在用户真正看得见的位置，蓝点不会被面板盖住。
  applyCenterOffset() {
    if (!this.mapCtx || typeof this.mapCtx.setCenterOffset !== "function") return;
    const info =
      (typeof wx.getWindowInfo === "function" && wx.getWindowInfo()) ||
      wx.getSystemInfoSync();
    const windowHeight = info.windowHeight || 667;
    const windowWidth = info.windowWidth || 375;
    const panelHeight = (HOME_PANEL_HEIGHT_RPX * windowWidth) / 750;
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

  // 获取当前位置（GCJ-02），仅在校园范围内时在地图上显示“我的位置”蓝点
  refreshUserLocation(silent) {
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        const latitude = Number(res && res.latitude);
        const longitude = Number(res && res.longitude);
        const inCampus =
          Number.isFinite(latitude) &&
          Number.isFinite(longitude) &&
          isWithinBounds(latitude, longitude, MAP_BOUNDS);
        this.setUserLocation(inCampus ? { latitude, longitude } : null);
        if (!inCampus && !silent) {
          wx.showToast({ title: LOCATE_OUT_OF_CAMPUS, icon: "none" });
        }
      },
      fail: () => {
        this.setUserLocation(null);
        if (!silent) {
          wx.showToast({ title: LOCATE_FAIL, icon: "none" });
        }
      },
    });
  },

  // 右下定位按钮：重新定位；在校园内时把地图移到我的位置
  onLocateUser() {
    wx.getLocation({
      type: "gcj02",
      success: (res) => {
        const latitude = Number(res && res.latitude);
        const longitude = Number(res && res.longitude);
        const inCampus =
          Number.isFinite(latitude) &&
          Number.isFinite(longitude) &&
          isWithinBounds(latitude, longitude, MAP_BOUNDS);
        this.setUserLocation(inCampus ? { latitude, longitude } : null);
        if (inCampus) {
          this.setData({
            latitude,
            longitude,
            scale: CAMPUS.focusScale,
          });
        } else {
          wx.showToast({ title: LOCATE_OUT_OF_CAMPUS, icon: "none" });
        }
      },
      fail: () => {
        this.setUserLocation(null);
        wx.showToast({ title: LOCATE_FAIL, icon: "none" });
      },
    });
  },

  onHide() {
    this.clearPressTimer();
  },

  onUnload() {
    this.clearPressTimer();
  },

  updateMarkers(selectedId) {
    this.setData({
      selectedId,
      markers: [
        ...buildMarkers(BUILDINGS, selectedId),
        ...buildCustomMarkers(this.data.customPlaces, selectedId),
        ...buildTargetMarkers(this.data.targets, selectedId),
        ...this.buildUserLocationMarkers(),
      ],
    });
  },

  // 在校园内时叠加一个醒目的大蓝点表示“我的位置”：外圈半透明光晕 + 内圈纯蓝实心点
  buildUserLocationMarkers() {
    if (!this.data.showLocation || !this.userLocation) return [];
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
      this.setData({ showLocation }, () => {
        this.updateMarkers(this.data.selectedId);
      });
    }
  },

  // 点击地图上的标记：目标展示目标卡片，自定义标记展示自定义点卡片，楼栋展示楼栋卡片
  onMarkerTap(e) {
    const id = Number(e.detail.markerId);
    if (id === USER_LOCATION_MARKER_ID || id === USER_LOCATION_HALO_MARKER_ID) return;
    const target = findTargetById(this.data.targets, id);
    if (target) {
      this.selectTarget(target);
      return;
    }
    if (id === CUSTOM_MARKER_ID) {
      this.selectCustomPlace();
      return;
    }
    this.selectBuilding(id);
  },

  selectTarget(target) {
    if (!target) return;
    this.clearPressTimer();
    this.setData(
      {
        selectedBuilding: null,
        selectedCustomPlace: null,
        selectedTarget: target,
        annotating: false,
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
        hintError: false,
      },
      () => {
        this.updateMarkers(target.id);
      },
    );
  },

  selectCustomPlace() {
    const place = this.data.customPlaces[0];
    if (!place) return;
    this.setData(
      {
        selectedBuilding: null,
        selectedTarget: null,
        selectedCustomPlace: place,
      },
      () => {
        this.updateMarkers(CUSTOM_MARKER_ID);
      },
    );
  },

  // 点击底部楼栋标签：地图居中并放大到该楼栋
  onBuildingTap(e) {
    const id = Number(e.currentTarget.dataset.id);
    this.selectBuilding(id, true);
  },

  // 底部地标快捷入口：data-id 为 "gate" 时定位到学校大门，为数字楼栋 id 时定位并展示楼栋卡片
  onQuickLocationTap(e) {
    const rawId = e.currentTarget.dataset.id;
    if (rawId === "gate") {
      this.clearPressTimer();
      this.setData(
        {
          latitude: CAMPUS.gate.latitude,
          longitude: CAMPUS.gate.longitude,
          scale: CAMPUS.focusScale,
          selectedBuilding: null,
          selectedCustomPlace: null,
          selectedTarget: null,
          targetPicking: false,
          pendingTargetPoint: null,
          hintText: "",
          hintError: false,
        },
        () => {
          this.updateMarkers(0);
        },
      );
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
      selectedCustomPlace: null,
      selectedTarget: null,
    };
    if (focus) {
      patch.latitude = building.latitude;
      patch.longitude = building.longitude;
      patch.scale = CAMPUS.focusScale;
    }
    // 定位完全由上面的 latitude/longitude/scale 驱动；
    // MapContext.moveToLocation 不接受坐标参数且只会跳到“当前定位点”，不要调用
    this.setData(patch, () => {
      this.updateMarkers(id);
    });
  },

  // 手势拖动或缩放结束后：同步缩放值，并把视口限制在 MAP_BOUNDS 内
  onRegionChange(e) {
    if (e.type !== "end" || !this.mapCtx) return;
    this.mapCtx.getScale({
      success: (scaleRes) => {
        this.data.scale = scaleRes.scale;
        this.mapCtx.getRegion({
          success: (regionRes) => {
            this.enforceBounds(regionRes, scaleRes.scale);
          },
        });
      },
    });
  },

  // 视口越界时计算边界内的锚点与缩放级别，自动回弹到允许范围。
  // region 是视口的完整范围；地图设置了纵向中心偏移（setCenterOffset），
  // latitude/longitude 对应的中心点位于视口高度 ratio 处而非几何中点，
  // 所以直接用按当前缩放比例换算出的锚点与 region 对比，不把几何中点当作中心，
  // 否则每次回弹都会产生偏移、反复 setData 导致地图抖动卡顿。
  enforceBounds(region, currentScale) {
    if (!region || !region.southwest || !region.northeast) return;
    const sw = region.southwest;
    const ne = region.northeast;
    const viewLatSpan = ne.latitude - sw.latitude;
    const viewLngSpan = ne.longitude - sw.longitude;
    if (viewLatSpan <= 0 || viewLngSpan <= 0) return;

    const boundSW = MAP_BOUNDS.southwest;
    const boundNE = MAP_BOUNDS.northeast;
    const boundLatSpan = boundNE.latitude - boundSW.latitude;
    const boundLngSpan = boundNE.longitude - boundSW.longitude;

    // 视口比可浏览范围还大时，先放大到能完整放入范围
    let scale = currentScale;
    const overflowRatio = Math.max(
      viewLatSpan / boundLatSpan,
      viewLngSpan / boundLngSpan,
    );
    if (overflowRatio > 1) {
      scale = Math.min(
        CAMPUS.maxScale,
        Math.ceil(currentScale + Math.log2(overflowRatio) + 0.001),
      );
    }
    // 换算到目标缩放级别后视口应达到的范围
    const zoomFactor = Math.pow(2, currentScale - scale);
    const fitLatSpan = viewLatSpan * zoomFactor;
    const fitLngSpan = viewLngSpan * zoomFactor;

    // 锚点：缩放前视口内实际作为 latitude/longitude 的点（距视口顶部的比例）
    const ratio =
      typeof this.centerOffsetRatio === "number" ? this.centerOffsetRatio : 0.5;
    const anchorLat = ne.latitude - fitLatSpan * ratio;
    const centerLng = (sw.longitude + ne.longitude) / 2;

    // 限制锚点位置，保证视口四条边都不超出 MAP_BOUNDS：
    // 锚点距视口顶部 ratio，视口北缘 = anchorLat + fitLatSpan * ratio <= boundNE.latitude
    // 视口南缘 = anchorLat - fitLatSpan * (1 - ratio) >= boundSW.latitude
    // 视口比边界还大时（放大到 maxScale 仍放不下）无法满足，此时该方向保持锚点不动
    const minLat = boundSW.latitude + fitLatSpan * (1 - ratio);
    const maxLat = boundNE.latitude - fitLatSpan * ratio;
    const clampedLat =
      minLat <= maxLat
        ? Math.min(maxLat, Math.max(minLat, anchorLat))
        : anchorLat;
    const halfLng = fitLngSpan / 2;
    const minLng = boundSW.longitude + halfLng;
    const maxLng = boundNE.longitude - halfLng;
    const clampedLng =
      minLng <= maxLng
        ? Math.min(maxLng, Math.max(minLng, centerLng))
        : centerLng;

    // 仅在确实需要放大或把锚点拉回边界内时才更新地图，避免重复触发
    const scaleChanged = Math.abs(scale - currentScale) > 0.000001;
    const latChanged = Math.abs(clampedLat - anchorLat) > BOUNDS_EPSILON;
    const lngChanged = Math.abs(clampedLng - centerLng) > BOUNDS_EPSILON;
    if (!scaleChanged && !latChanged && !lngChanged) return;

    // 回弹后若视口仍在边界内、只是缩放级别变了，保持锚点不动，避免视线跳回
    const targetLat = latChanged ? clampedLat : anchorLat;
    const targetLng = lngChanged ? clampedLng : centerLng;

    this.setData({
      latitude: targetLat,
      longitude: targetLng,
      scale,
    });
  },

  onCloseCard() {
    this.setData(
      { selectedBuilding: null, selectedCustomPlace: null, selectedTarget: null },
      () => {
        this.updateMarkers(0);
      },
    );
  },

  // 标注入口：功能开启后切换标注模式，并显示或收起提示条
  onToggleAnnotate() {
    if (!this.data.customMarkerEnabled) return;
    const annotating = !this.data.annotating;
    const patch = {
      annotating,
      hintText: annotating ? ANNOTATE_HINT : "",
      hintError: false,
      selectedBuilding: null,
    };
    if (annotating) {
      // 与长按选点模式互斥
      this.clearPressTimer();
      patch.targetPicking = false;
      patch.pendingTargetPoint = null;
    }
    this.setData(patch);
  },

  // 目标入口：切换长按选点模式（与点击地图标注模式互斥）
  onToggleTargetPicking() {
    if (!this.data.longPressTargetEnabled) return;
    if (this.data.targetPicking) {
      this.clearPressTimer();
      this.setData({
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
        hintError: false,
      });
      return;
    }
    this.clearPressTimer();
    this.setData(
      {
        targetPicking: true,
        annotating: false,
        pendingTargetPoint: null,
        hintText: PICK_TARGET_HINT,
        hintError: false,
        selectedBuilding: null,
        selectedCustomPlace: null,
        selectedTarget: null,
      },
      () => {
        this.updateMarkers(0);
      },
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

  // 把长按触点换算为经纬度并校验边界，合法则记录待确认点并展示快捷选项面板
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
            if (!isWithinBounds(latitude, longitude, MAP_BOUNDS)) {
              this.showTargetToast(TARGET_OUT_OF_BOUNDS);
              return;
            }
            this.setData({
              pendingTargetPoint: { latitude, longitude },
              hintText: PICK_TARGET_HINT,
              hintError: false,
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
    wx.showToast({ title, icon: "none" });
  },

  // 快捷选项面板：在此新建目标
  onConfirmCreateTarget() {
    const point = this.data.pendingTargetPoint;
    if (!point) return;
    const target = createTarget(point, this.data.targets, MAP_BOUNDS);
    if (!target) {
      this.showTargetToast(TARGET_CREATE_FAIL);
      return;
    }
    const targets = [...this.data.targets, target];
    this.clearPressTimer();
    this.setData(
      {
        targets,
        pendingTargetPoint: null,
        targetPicking: false,
        hintText: "",
        hintError: false,
        selectedBuilding: null,
        selectedCustomPlace: null,
        selectedTarget: target,
      },
      () => {
        this.updateMarkers(target.id);
        this.showTargetToast(TARGET_CREATED);
      },
    );
  },

  // 快捷选项面板：取消 / 点击遮罩关闭
  onCancelTargetPicker() {
    this.clearPressTimer();
    this.setData({
      pendingTargetPoint: null,
      targetPicking: false,
      hintText: "",
      hintError: false,
    });
  },

  // 删除当前选中的目标
  onDeleteTarget() {
    const target = this.data.selectedTarget;
    if (!target) return;
    this.clearPressTimer();
    this.setData(
      {
        targets: this.data.targets.filter((item) => item.id !== target.id),
        selectedTarget: null,
        pendingTargetPoint: null,
      },
      () => {
        this.updateMarkers(0);
      },
    );
  },

  // 标注模式下点击地图：在 MAP_BOUNDS 内创建或移动自定义点，越界则提示
  onMapTap(e) {
    if (!this.data.annotating) return;
    const detail = (e && e.detail) || {};
    const latitude = Number(detail.latitude);
    const longitude = Number(detail.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return;
    if (!isWithinBounds(latitude, longitude, MAP_BOUNDS)) {
      this.setData({
        hintText: OUT_OF_BOUNDS_HINT,
        hintError: true,
      });
      return;
    }
    const place = createCustomPlace({ latitude, longitude }, MAP_BOUNDS);
    if (!place) return;
    this.setData(
      {
        customPlaces: [place],
        selectedBuilding: null,
        selectedTarget: null,
        selectedCustomPlace: place,
        hintText: ANNOTATE_HINT,
        hintError: false,
      },
      () => {
        this.updateMarkers(CUSTOM_MARKER_ID);
      },
    );
  },

  // 清除当前自定义标注，并退出标注模式
  onClearCustomPlace() {
    this.setData(
      {
        customPlaces: [],
        selectedCustomPlace: null,
        annotating: false,
        hintText: "",
        hintError: false,
      },
      () => {
        this.updateMarkers(0);
      },
    );
  },

  onZoomIn() {
    this.changeScale(1);
  },

  onZoomOut() {
    this.changeScale(-1);
  },

  changeScale(delta) {
    const scale = Math.min(
      CAMPUS.maxScale,
      Math.max(CAMPUS.minScale, this.data.scale + delta),
    );
    this.setData({ scale });
  },

  onRecenter() {
    this.clearPressTimer();
    this.setData(
      {
        latitude: CAMPUS.center.latitude,
        longitude: CAMPUS.center.longitude,
        scale: CAMPUS.defaultScale,
        selectedBuilding: null,
        selectedCustomPlace: null,
        selectedTarget: null,
        targetPicking: false,
        pendingTargetPoint: null,
        hintText: "",
        hintError: false,
      },
      () => {
        this.updateMarkers(0);
      },
    );
  },
});
