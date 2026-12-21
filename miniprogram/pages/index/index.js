// pages/index/index.js —— 校园 2D 地图主页
const { CAMPUS, BUILDINGS } = require("../../config/campus");
const { buildMarkers } = require("../../utils/map");

const MAP_ID = "campusMap";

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

  // 手势缩放后同步内部缩放值，保证 +/− 按钮从当前缩放级别继续
  onRegionChange(e) {
    if (e.type !== "end" || !this.mapCtx) return;
    this.mapCtx.getScale({
      success: (res) => {
        this.data.scale = res.scale;
      },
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
