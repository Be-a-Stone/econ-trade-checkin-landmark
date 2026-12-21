// pages/index/index.js —— 校园 2D 地图主页
const { CAMPUS, BUILDINGS, MAP_BOUNDS } = require("../../config/campus");
const { buildMarkers } = require("../../utils/map");

const MAP_ID = "campusMap";
// 判定视口是否越界时允许的坐标误差（约 0.1 米）
const BOUNDS_EPSILON = 0.000001;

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
  },

  onLoad() {
    this.updateMarkers(0);
  },

  onReady() {
    this.mapCtx = wx.createMapContext(MAP_ID, this);
  },

  updateMarkers(selectedId) {
    this.setData({
      selectedId,
      markers: buildMarkers(BUILDINGS, selectedId),
    });
  },

  // 点击地图上的楼栋标记：仅选中并展示信息卡
  onMarkerTap(e) {
    const id = Number(e.detail.markerId);
    this.selectBuilding(id);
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
    this.setData({ selectedBuilding: null }, () => {
      this.updateMarkers(0);
    });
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
