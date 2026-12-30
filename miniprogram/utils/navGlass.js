// 液态玻璃底部导航的手势与几何计算（纯逻辑 + 可复用的 Page 手势方法）
// 参考 @thegw/liquidglass-vue GlassTabBar：按住拖动预览、松手切换；轻点仍由原有 bindtap 处理。
// 底部导航胶囊轨道内只有“首页 / 探索”两个主视图标签；“我的”在左侧独立圆形按钮上，不参与轨道拖动。
const NAV_ORDER = ["home", "explore"];
// 手指移动超过该像素才视为拖动（避免轻点/轻微抖动误触发）
const DRAG_START_PX = 8;
// 拖动切换后短暂屏蔽 tap，避免松手时合成 tap 触发第二次导航
const DRAG_SUPPRESS_MS = 320;
function navIndex(nav) {
  const index = NAV_ORDER.indexOf(nav);
  return index >= 0 ? index : 0;
}

function clampIndex(index, count) {
  const max = Math.max(0, (count || NAV_ORDER.length) - 1);
  const value = Number.isFinite(index) ? Math.round(index) : 0;
  return Math.min(max, Math.max(0, value));
}

// 根据拖动位移计算预览项：按单个标签宽度换算成索引并四舍五入
function previewIndex(startIndex, deltaX, itemWidth, count) {
  if (!(itemWidth > 0) || !(count > 0)) return clampIndex(startIndex, count);
  return clampIndex(startIndex + deltaX / itemWidth, count);
}

// 松手判定：没有真正拖动则保持原项；拖回原项也保持原项，只有预览项变化才切换
function resolveDrop(startIndex, preview, dragging) {
  const start = clampIndex(startIndex, NAV_ORDER.length);
  const target = clampIndex(preview, NAV_ORDER.length);
  if (!dragging) return { commit: false, index: start };
  return { commit: target !== start, index: target };
}

// 由 .nav-track 实测宽度（px）换算单个标签宽度；测量失败时按屏宽估算
// 注意：.nav-track 自身 padding 为 0，实测宽度即轨道内容宽度，直接按标签数等分（透镜宽度同为一个标签宽）
function navItemWidthFromTrack(trackWidth, windowWidth) {
  const width = windowWidth > 0 ? windowWidth : 375;
  const measured = trackWidth > 0 ? trackWidth / NAV_ORDER.length : 0;
  if (measured > 0) return measured;
  // 首帧测量前的兜底：屏宽减去面板左右内边距（48rpx）、两侧圆形按钮（2×88rpx）、间距（2×16rpx）与胶囊内边距（24rpx）
  const padding = (48 + 176 + 32 + 24) * width / 750;
  return Math.max(40, (width - padding) / NAV_ORDER.length);
}

function currentWindowWidth() {
  try {
    const info =
      (typeof wx !== "undefined" &&
        ((typeof wx.getWindowInfo === "function" && wx.getWindowInfo()) ||
          (typeof wx.getSystemInfoSync === "function" && wx.getSystemInfoSync()))) ||
      {};
    return Number(info.windowWidth) || 375;
  } catch (err) {
    return 375;
  }
}

// ===== 指南针（液态玻璃罗盘，真实设备方向 + 地图旋转） =====
// 指针角度 = 设备朝向（wx.onCompassChange 的 res.direction，相对磁北顺时针）+ 地图旋转（<map> rotate）
// 约定：direction = 0 表示手机顶端朝北，指针也指北（0°）；手机顺时针转到东（90°）时，指针顺时针转到 90° 指向画面上方对应的真实北方；
// 地图旋转 rotate 是“地图正北与设备 y 轴的夹角”，地图顺时针转 rotate 时指针需反向（-rotate）回到北向（2D 下 rotate 恒为 0）。
// 若真机/开发者工具方向相反，只需把 COMPASS_ROTATE_SIGN 改为 1（影响地图旋转部分）。
const COMPASS_ROTATE_SIGN = -1;
// 设备方向是否有效（回退到仅地图旋转时 compassSensor=false）
const COMPASS_SENSOR_MIN_ACCURACY_IGNORE = -1000;

function normalizeDegrees(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return ((n % 360) + 360) % 360;
}

function compassAngle(mapRotate, deviceDirection) {
  const rotate = Number.isFinite(Number(mapRotate)) ? Number(mapRotate) : 0;
  const direction = normalizeDegrees(deviceDirection);
  const angle = direction + rotate * COMPASS_ROTATE_SIGN;
  return Math.round(normalizeDegrees(angle) * 10) / 10;
}

// 兼容旧调用：只有地图旋转（无设备方向）时的回退换算
function compassAngleFromMapRotate(mapRotate) {
  return compassAngle(mapRotate, 0);
}

// 8 个方位的中文名（北/东北/东/东南/南/西南/西/西北）
const COMPASS_DIRECTIONS = ["北", "东北", "东", "东南", "南", "西南", "西", "西北"];

// 由“指针角度（= 设备朝向 + 地图旋转修正）”换算方位文案：
// 指针指向画面上方（0°）即手机顶端朝北 → “北”；指针 45° 指向东北 → “东北”，以此类推。
function compassDirectionFromAngle(angle) {
  const normalized = normalizeDegrees(angle);
  const index = Math.round(normalized / 45) % COMPASS_DIRECTIONS.length;
  return COMPASS_DIRECTIONS[index];
}

// 兼容旧调用：由地图旋转角得到“地图当前朝上方向”的方位文案（无设备方向时的回退）
function compassDirectionFromMapRotate(mapRotate) {
  return compassDirectionFromAngle(compassAngleFromMapRotate(mapRotate));
}

// 页面接入导航所需的最小状态：玻璃透镜索引（0 首页 / 1 探索）+ 拖动中标志
function createNavState(nav) {
  const index = navIndex(nav);
  return {
    navLensIndex: index,
    navDragging: false,
    navSettling: false,
    navPressedIndex: -1,
  };
}

// 单个标签宽度（px）：优先用实测的 .nav-track 宽度，失败时按屏宽估算
function itemWidthOf(page) {
  const width = page && page.navTrackWidth > 0 ? page.navTrackWidth : 0;
  const windowWidth = page && page.navWindowWidth > 0 ? page.navWindowWidth : currentWindowWidth();
  return navItemWidthFromTrack(width, windowWidth);
}

// 手势方法混入 Page：
// 页面需提供 navCommit(nav)（执行切换/跳转）
const navGestures = {
  navTouchStart(e) {
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    const startIndex = Number(this.data.navLensIndex) || 0;
    this._navDrag = {
      startX: touch.clientX,
      startY: touch.clientY,
      startIndex,
      preview: startIndex,
      dragging: false,
    };
    // 按住即让该标签对应位置预亮（松手仍在原项则回弹，与 GlassTabBar 的按住预览一致）
    this.setData({ navPressedIndex: startIndex });
  },

  navTouchMove(e) {
    const drag = this._navDrag;
    if (!drag) return;
    const touch = e.touches && e.touches[0];
    if (!touch) return;
    const dx = touch.clientX - drag.startX;
    const dy = touch.clientY - drag.startY;
    if (!drag.dragging) {
      // 位移不足或主要是纵向移动：不进入拖动
      if (Math.abs(dx) < DRAG_START_PX || Math.abs(dx) < Math.abs(dy)) return;
      drag.dragging = true;
    }
    const preview = previewIndex(drag.startIndex, dx, itemWidthOf(this), NAV_ORDER.length);
    if (preview !== drag.preview || !this.data.navDragging) {
      drag.preview = preview;
      this.setData({ navDragging: true, navLensIndex: preview });
    }
  },

  navTouchEnd() {
    const drag = this._navDrag;
    this._navDrag = null;
    if (!drag || !drag.dragging) {
      // 只是按住/轻点：收起重亮，轻点交由 bindtap 处理
      if (drag) this.setData({ navPressedIndex: -1 });
      return;
    }
    this._navSuppressTapUntil = Date.now() + DRAG_SUPPRESS_MS;
    const drop = resolveDrop(drag.startIndex, drag.preview, drag.dragging);
    this.setData({ navDragging: false, navLensIndex: drop.index, navPressedIndex: -1 });
    if (drop.commit) {
      this.navPulseSettle();
      this.navCommit(NAV_ORDER[drop.index]);
    }
  },

  navTouchCancel() {
    const drag = this._navDrag;
    this._navDrag = null;
    if (!drag) return;
    if (!drag.dragging) {
      this.setData({ navPressedIndex: -1 });
      return;
    }
    this.setData({ navDragging: false, navLensIndex: drag.startIndex, navPressedIndex: -1 });
  },

  navTapSuppressed() {
    return !!this._navSuppressTapUntil && Date.now() < this._navSuppressTapUntil;
  },

  // 切换完成后短暂加 .nav-settling：让透镜落位时播放一次轻微“凝聚”动画并自动清除
  navPulseSettle() {
    if (this._navSettleTimer) clearTimeout(this._navSettleTimer);
    this.setData({ navSettling: true });
    this._navSettleTimer = setTimeout(() => {
      this._navSettleTimer = null;
      this.setData({ navSettling: false });
    }, 360);
  },

  // 指南针点击：切换回正（把地图旋转归零；3D 下同时把俯仰归零）
  onCompassTap() {
    if (this.data.activeNav !== "home") return;
    if (typeof this.onResetCompass === "function") this.onResetCompass();
  },

  // 实测 .nav-track 宽度，供拖动换算单个标签宽度（失败时用屏宽估算兜底）
  measureNavTrack() {
    this.navWindowWidth = currentWindowWidth();
    if (typeof this.createSelectorQuery !== "function") return;
    this.createSelectorQuery()
      .select(".nav-track")
      .boundingClientRect((rect) => {
        const width = Number(rect && rect.width);
        if (Number.isFinite(width) && width > 0) this.navTrackWidth = width;
      })
      .exec();
  },
};

module.exports = {
  NAV_ORDER,
  DRAG_START_PX,
  DRAG_SUPPRESS_MS,
  navIndex,
  clampIndex,
  previewIndex,
  resolveDrop,
  navItemWidthFromTrack,
  currentWindowWidth,
  createNavState,
  COMPASS_ROTATE_SIGN,
  COMPASS_DIRECTIONS,
  COMPASS_SENSOR_MIN_ACCURACY_IGNORE,
  compassAngle,
  compassAngleFromMapRotate,
  compassDirectionFromAngle,
  compassDirectionFromMapRotate,
  navGestures,
};
