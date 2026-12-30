// 统一反馈封装：轻提示优先用 vant Notify（顶部彩色通知条），确认弹窗用 vant Dialog；
// 在组件未挂载 / 非页面环境（单元测试、页面尚未 ready）时自动退回原生 wx.showToast / wx.showModal，保证不报错。

// 读取 vant 的 Dialog / Notify 方法对象（兼容 CJS 默认导出）
function vantDefault(mod) {
  if (!mod) return null;
  if (typeof mod === "function") return mod;
  if (typeof mod.default === "function") return mod.default;
  if (typeof mod.default === "object" && mod.default) return mod.default;
  return null;
}

// 取页面实例上已挂载的 van-notify / van-dialog 组件实例；不存在返回 null
function pickComponent(page, selector) {
  if (!page || typeof page.selectComponent !== "function") return null;
  try {
    return page.selectComponent(selector) || null;
  } catch (err) {
    return null;
  }
}

function fallbackToast(title) {
  if (typeof wx.showToast === "function") {
    wx.showToast({ title, icon: "none" });
  }
}

// Vant Notify 的主题色（与液态玻璃 · 中性白设计令牌 --lg-* 对应：主色为深墨，语义色保留）
const NOTIFY_STYLE = {
  success: { type: "success", color: "#ffffff", background: "#1f9d5c" },
  error: { type: "danger", color: "#ffffff", background: "#e5484d" },
  warning: { type: "warning", color: "#ffffff", background: "#f59e0b" },
  info: { type: "primary", color: "#ffffff", background: "#1c1d21" },
};
const DIALOG_ACCENT = "#1c1d21";
const DIALOG_CANCEL = "#55585e";

// 轻提示：type ∈ success | error | warning | info；默认 info
function toast(page, message, type) {
  const text = String(message || "");
  if (!text) return;
  const notify = pickComponent(page, "#van-notify");
  if (notify && typeof notify.setData === "function" && typeof notify.show === "function") {
    const style = NOTIFY_STYLE[type] || NOTIFY_STYLE.info;
    notify.setData({
      message: text,
      type: style.type,
      color: style.color,
      background: style.background,
      duration: 2400,
      top: 12,
      // 轻提示需盖在 van-popup（探索页上传弹层 z-index 200）与 van-dialog（3000）之上
      zIndex: 5000,
      safeAreaInsetTop: true,
    });
    notify.show();
    return;
  }
  fallbackToast(text);
}

// 确认弹窗：返回 Promise<boolean>（确定 true / 取消或遮罩关闭 false）。
// 组件不存在时退回 wx.showModal。
function confirm(page, options) {
  const opts = options || {};
  const title = String(opts.title || "确认操作");
  const message = String(opts.message || "");
  const confirmText = String(opts.confirmText || "确认");
  const cancelText = String(opts.cancelText || "取消");
  const danger = opts.danger === true;

  return new Promise((resolve) => {
    const dialog = pickComponent(page, "#van-dialog");
    const Dialog = vantDefault(require("../components/vant/dialog/dialog"));
    if (dialog && Dialog && typeof dialog.setData === "function") {
      Dialog({
        context: page,
        selector: "#van-dialog",
        title,
        message,
        showCancelButton: opts.showCancelButton !== false,
        confirmButtonText: confirmText,
        cancelButtonText: cancelText,
        confirmButtonColor: danger ? "#e5484d" : DIALOG_ACCENT,
        cancelButtonColor: DIALOG_CANCEL,
        confirmButtonOpenType: "",
        asyncClose: false,
        closeOnClickOverlay: opts.closeOnClickOverlay !== false,
        transition: "scale",
        zIndex: 3000,
      })
        .then(() => resolve(true))
        .catch(() => resolve(false));
      return;
    }
    if (typeof wx.showModal === "function") {
      wx.showModal({
        title,
        content: message,
        confirmText,
        cancelText,
        confirmColor: DIALOG_ACCENT,
        success: (res) => resolve(!!(res && res.confirm)),
        fail: () => resolve(false),
      });
      return;
    }
    resolve(false);
  });
}

// 仅提示（无取消按钮）
function alert(page, options) {
  const opts = Object.assign({}, options, { showCancelButton: false });
  return confirm(page, opts);
}

module.exports = {
  toast,
  confirm,
  alert,
};
