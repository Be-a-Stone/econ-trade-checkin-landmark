// pages/index/index.js —— 校园 2D 地图主页
const { CAMPUS, BUILDINGS, MAP_BOUNDS } = require("../../config/campus");
const { buildMarkers } = require("../../utils/map");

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

const MAP_ID = "campusMap";
// 判定视口是否越界时允许的坐标误差（约 0.1 米）
const BOUNDS_EPSILON = 0.000001;
const ANNOTATE_HINT = "点击地图选择标注位置";
const OUT_OF_BOUNDS_HINT = "所选位置超出可标注范围，请在地图范围内重新选择";

Page({
  data: {
    campus: CAMPUS,
    buildings: BUILDINGS,
    markers: [],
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
  },

  onLoad() {
    this.setData({ customMarkerEnabled: isFeatureEnabled("customMarker") });
    this.updateMarkers(0);
  },

  onReady() {
    this.mapCtx = wx.createMapContext(MAP_ID, this);
  },

  updateMarkers(selectedId) {
    this.setData({
      selectedId,
      markers: [
        ...buildMarkers(BUILDINGS, selectedId),
        ...buildCustomMarkers(this.data.customPlaces, selectedId),
      ],
    });
  },

  // 点击地图上的标记：楼栋展示楼栋卡片，自定义标记展示自定义点卡片
  onMarkerTap(e) {
    const id = Number(e.detail.markerId);
    if (id === CUSTOM_MARKER_ID) {
      this.selectCustomPlace();
      return;
    }
    this.selectBuilding(id);
  },

  selectCustomPlace() {
    const place = this.data.customPlaces[0];
    if (!place) return;
    this.setData(
      {
        selectedBuilding: null,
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

  selectBuilding(id, focus) {
    const building = BUILDINGS.find((item) => item.id === id);
    if (!building) return;

    const patch = {
      selectedBuilding: building,
      selectedCustomPlace: null,
    };
    if (focus) {
      patch.latitude = building.latitude;
      patch.longitude = building.longitude;
      patch.scale = CAMPUS.focusScale;
    }
    this.setData(patch, () => {
      this.updateMarkers(id);
      if (focus && this.mapCtx) {
        this.mapCtx.moveToLocation({
          latitude: building.latitude,
          longitude: building.longitude,
        });
      }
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

  // 视口越界时计算边界内的中心点与缩放级别，自动回弹到允许范围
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
    let fitLatSpan = viewLatSpan;
    let fitLngSpan = viewLngSpan;
    if (overflowRatio > 1) {
      scale = Math.min(
        CAMPUS.maxScale,
        Math.ceil(currentScale + Math.log2(overflowRatio) + 0.001),
      );
      const zoomFactor = Math.pow(2, currentScale - scale);
      fitLatSpan = viewLatSpan * zoomFactor;
      fitLngSpan = viewLngSpan * zoomFactor;
    }

    // 将视口中心限制在边界内，保证四条边都不超出 MAP_BOUNDS
    const centerLat = (sw.latitude + ne.latitude) / 2;
    const centerLng = (sw.longitude + ne.longitude) / 2;
    const halfLat = fitLatSpan / 2;
    const halfLng = fitLngSpan / 2;
    const minLat = boundSW.latitude + halfLat;
    const maxLat = boundNE.latitude - halfLat;
    const minLng = boundSW.longitude + halfLng;
    const maxLng = boundNE.longitude - halfLng;
    const clampedLat =
      minLat <= maxLat
        ? Math.min(maxLat, Math.max(minLat, centerLat))
        : (boundSW.latitude + boundNE.latitude) / 2;
    const clampedLng =
      minLng <= maxLng
        ? Math.min(maxLng, Math.max(minLng, centerLng))
        : (boundSW.longitude + boundNE.longitude) / 2;

    // 仅在确实需要放大或把中心拉回边界内时才更新地图，避免重复触发
    const scaleChanged = scale !== currentScale;
    const centerChanged =
      Math.abs(clampedLat - centerLat) > BOUNDS_EPSILON ||
      Math.abs(clampedLng - centerLng) > BOUNDS_EPSILON;
    if (!scaleChanged && !centerChanged) return;

    this.setData({
      latitude: clampedLat,
      longitude: clampedLng,
      scale,
    });
  },

  onCloseCard() {
    this.setData({ selectedBuilding: null, selectedCustomPlace: null }, () => {
      this.updateMarkers(0);
    });
  },

  // 标注入口：功能开启后切换标注模式，并显示或收起提示条
  onToggleAnnotate() {
    if (!this.data.customMarkerEnabled) return;
    const annotating = !this.data.annotating;
    this.setData({
      annotating,
      hintText: annotating ? ANNOTATE_HINT : "",
      hintError: false,
      selectedBuilding: null,
    });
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
    this.setData(
      {
        latitude: CAMPUS.center.latitude,
        longitude: CAMPUS.center.longitude,
        scale: CAMPUS.defaultScale,
        selectedBuilding: null,
        selectedCustomPlace: null,
      },
      () => {
        this.updateMarkers(0);
        if (this.mapCtx) {
          this.mapCtx.moveToLocation(CAMPUS.center);
        }
      },
    );
  },
});
