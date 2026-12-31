# CLAUDE.md

本文件为在本仓库工作的 Agent 提供上下文与必须遵循的约束。项目使用说明、协作流程与预览方式见 `README.md`，本文不重复其全部内容。

## 项目概览与结构

- 项目：微信小程序“浙经贸拍照地图”（浙江经贸职业技术学院），基于原生 `<map>` 组件实现校园 2D/3D 地图。
- 现有功能（均在唯一页面 `pages/index` 内）：
  - 地图视图：楼栋 pin 与常驻地名注记、高德风矢量叠加层（`campusGeometry.js`）、点击标记/底部宫格/搜索定位放大、楼栋与参考地标信息卡、地点搜索（别名/拼音首字母）、2D/3D 视角切换（`is3D` 控制 `enable-3D`/`enable-overlooking`/`enable-rotate` 与受控 `rotate`/`skew`；原生 `show-compass` 关闭，改用左上角自定义液态玻璃真实指南针 `.map-compass`：`onShow` 时 `startCompassWatch()` 注册 `wx.onCompassChange` 并 `wx.startCompass`，`onHide` 暂停、`onUnload` 停止；`compassStateFor(mapRotate, deviceDirection)` 用 `compassAngle`（设备方向 + 地图旋转修正）与 `compassDirectionFromAngle` 计算指针角和八方位文案，设备方向不可用时回退为基于 `mapRotate` 的 `compassAngleFromMapRotate/compassDirectionFromMapRotate`；点击 `onCompassTap → onResetCompass` 把 `rotate/skew` 归零；设备方向变化 <1° 忽略以降低 setData 频率；`wx.startCompass` 失败/无 `wx.onCompassChange` 时静默回退，不弹错误提示；3D 下隐藏注记并过滤平面楼栋轮廓层，另有“回正”按钮与“全部地标”复位）、`wx.getLocation` 用户定位蓝点、长按新建/删除目标点（`longPressTarget` 开关，默认开）。
  - 页内探索视图（`activeNav === 'explore'`，原 `pages/explore` 已合并入首页并删除独立页面）：分类筛选 + 两列瀑布流照片画廊（`.photo-masonry` → 两个 `.photo-masonry-col` → `.photo-card`）+ `van-uploader` 选图/拍照上传（`van-popup` 弹层），照片仅存本地临时路径（`explorePhotosV1` 缓存），**未接入云存储/后端**。瀑布流：`config/explore.js` 每个机位带 `ratio`（高/宽，>1 竖图、<1 横图）；`utils/exploreStore.js` 的 `thumbMetricsFor(ratio)` 换算 `thumbHeight`（rpx，限幅）+ `orientation`，`splitColumns(items)` 按高度贪心分到左右两列；`slotsFor` 输出 `ratio/thumbHeight/orientation`；已上传照片用真实宽高比（`normalizePicked` 取 `width/height`，缺省 `fillMissingRatios` 用 `wx.getImageInfo` 兜底）并 `mode="widthFix"` 显示封面；卡片 `wx:key="uid"`，底部滚动（`onExploreScroll` / `onSheetBodyScroll`，`lower-threshold=260`）触底自动追加一轮（`exploreLoops` / `recommendedLoops` + `repeatSlots` 生成唯一 `uid`），列表循环浏览不终止。
  - 首页底部可拖拽抽屉 `.home-panel`（`sheetSnap`：`collapsed` / `half` / `expanded` 三档）：顶部 `.sheet-handle` 把手上滑/下滑拖动（`onSheetTouchStart/Move/End/Cancel`，越界带橡皮筋阻尼）松手 `nearestSnap` 吸附，轻点 `onSheetHandleTap` 循环切档；`measureSheet` 实测 `#sheetHandle` + `#sheetHeader` 高度（注意 SelectorQuery 不能链式 `.select()`，必须同一 query 分别 select 后 `exec()`）；`applySheetSnap` 写 `sheetHeight`、`mapPageStyle`（`--home-h`）与 `cardLiftStyle` 并刷新 `applyCenterOffset`；展开档显示“校园拍照推荐”两列瀑布流（`recommendedColumns`，数据来自 `slotsFor('all')`，触底循环追加 `recommendedLoops`）。
  - 底部液态玻璃停靠栏 `.nav-dock`（始终保留）：左侧独立圆形“我的”按钮（打开抽屉，`mineActive`/`sheetOpen`/`sheetClosing`）；中间玻璃胶囊 `.bottom-nav` 只含“首页 / 探索”两个视图标签（`.nav-lens` 透镜宽 50%，`navLensIndex` 0/1），支持按住拖动预览、松手切换（`utils/navGlass.js`）；右侧独立圆形搜索按钮（`onOpenSearch` 展开 `.search-layer` 全宽搜索面板）。`.bottom-nav` 为透明液态玻璃底（`background: transparent` + `backdrop-filter` + 顶部高光/边缘色散/白边/阴影，仅激活透镜 `.nav-lens` 为亮玻璃），未激活标签用 `--lg-text-2` + 白色 `text-shadow` 保证在任意底图上可读；探索列表下滑时胶囊收起为仅图标（`navCompact`），内边距/间距/标签 `max-height`/透明度与图标 `transform` 均有 `0.24s var(--lg-ease-out)` 过渡。
  - 其他：底部导航与“我的”抽屉（微信登录为本地 `wx.login` 演示态）、统一反馈 `feedback.js`。
- 默认主题为白色 / 中性白（强调色深墨 `#1c1d21`，浅灰表面与中性阴影，语义色红/绿/橙保留）；`--lg-*` 令牌定义在 `pages/index/index.wxss` 的 `page` 选择器。
- 尚未实现：拍照地点推荐数据与算法、打卡签到、云开发（`app.js` 未调用 `wx.cloud.init`，`cloudfunctions/quickstartFunctions` 为模板残留）、真实登录换取 openid、目标点/照片的持久化、网络请求。
- 页面不再限制地图可拖动范围（原 `enforceBounds` 已移除，`MAP_BOUNDS` 仅作校园范围描述常量）；原自定义标注（`onToggleAnnotate`/`onMapTap` 等）与旧缩放处理函数（`onZoomIn`/`onZoomOut`/`changeScale`）已清理，模板也不再绑定 `onMapTap`。

```
miniprogram/
├── app.js / app.json / app.wxss   # 入口与全局配置（已声明 scope.userLocation / getLocation；未调用 wx.cloud）
├── config/
│   ├── campus.js                  # CAMPUS（中心点、缩放参数）、BUILDINGS（楼栋）、LANDMARKS（参考地标）、MAP_BOUNDS
│   ├── campusGeometry.js          # 矢量叠加层轮廓；OVERLAY_AREAS 中楼栋层带 layer: "buildings"，3D 下过滤
│   ├── mapLabels.js               # 常驻地名注记
│   ├── explore.js                 # 探索视图分类与机位占位清单（每个机位含构图 ratio 高/宽）
│   └── features.js                # FEATURE_FLAGS 功能开关
├── utils/
│   ├── map.js                     # buildMarkers / buildLandmarkMarker / buildLabelMarkers / buildOverlay（含轮廓规整）
│   ├── placeSearch.js             # 本地搜索索引
│   ├── targets.js                 # 长按目标点（含坐标校验 isWithinBounds）
│   ├── navGlass.js                # 液态玻璃导航手势与几何（NAV_ORDER = home/explore，拖动预览/落位判定）
│   ├── exploreStore.js            # 页内探索视图数据（照片缓存、机位卡片、上传归一化、thumbMetricsFor/splitColumns、repeatSlots 循环拼接）
│   ├── scaleBar.js                # 米/像素换算
│   └── feedback.js                # 统一 toast/confirm
├── components/vant/               # 本地引入的 vant-weapp 组件
├── images/                        # 品牌、地图 pin、注记、UI 图标
└── pages/
    └── index/                     # 唯一页面（地图视图 + 页内探索视图 + 液态玻璃停靠栏 + 搜索面板 + 我的抽屉）
cloudfunctions/quickstartFunctions # 云开发模板残留，当前未配置环境、未被页面调用
```

约定：

- `miniprogram/config/campus.js` 中坐标为 GCJ-02（高德 z18 栅格量取 + 校方地图校准），上线前建议现场复核；`BUILDINGS` 保持 `id` 1–8，marker id 分段约定见 `utils/map.js` 注释（楼栋 1–8 / 目标 20000+ / 定位 30001–30002 / 注记 40000+ / 地标高亮 50000）。
- **叠加层 zIndex 平台差异**：`config/campusGeometry.js` 的 `zIndex` 按开发者工具实测顺序“数值越小越靠上”编写（底色 50 最大、湖心岛 9 最小）；真机原生地图 SDK 为“数值越大越靠上”，`pages/index/index.js` 通过 `isDevtoolsPlatform()` 判定平台并让 `buildOverlay(..., { reverseZIndex: true })` 在真机上反转为 `100 - z`。调整层序时保持“底色最大、上层最小”的约定，不要按真机顺序改动配置数值；改动后需真机验证叠加层不被用地底色遮挡。
- 2D 默认体验不要改变：`is3D` 为 false 时 `rotate`/`skew` 恒为 0、注记与完整叠加层保持显示；3D 下由 `onRegionChange` 同步 `rotate/skew`，`onRecenter` 需同时归零角度。
- 后续扩展拍照地点/打卡功能时，优先在 `config/campus.js` 的楼栋数据上扩展字段，保持页面、配置、工具函数分层清晰。

## Git 分支与协作流程

- 远端：`origin` → `https://github.com/Be-a-Stone/econ-trade-checkin-landmark`（Public）。默认分支 `main`，远端只保留 `main`（原 `dev` 与历史特性分支已删除）。
- 当前工作流程：**一人负责开发，另一人只拉取 `main` 测试**。
- 开发人员：先 `git checkout main && git pull origin main`，修改并本地验证后直接提交、推送到 `main`，无需创建 PR。提交前必须执行 `git status` 检查改动，只 `git add` 本次相关的文件，不要使用 `git add -A` / `git add .` 盲目暂存。
- 测试人员：只需 `git checkout main && git pull origin main` 同步最新代码进行测试；发现问题通过 GitHub Issues 反馈，模板位于 `.github/ISSUE_TEMPLATE/`（Bug 报告、测试反馈、功能建议），需填写版本/commit、测试环境、复现步骤及截图或日志。开发者修复并推送后，测试人员重新拉取回归。
- 远端保护规则（已生效）：`main` 禁止强制推送、禁止删除分支，`enforce_admins=false`；已取消 PR 审核要求，具备写权限的成员可直接推送 `main`。
- 严禁重写历史、强制推送（`push --force`）或强制覆盖远端；遇到远端有新提交时先拉取并正常合并，不要用强制手段绕过。

## 团队协作与工作流程

团队为 2 人：一名开发者负责实现与推送，另一名测试人员负责拉取 `main` 测试与验收。不再把每项任务拆成两份并行开发任务，也不再使用长期协作分支与 PR 流程。

- **小步提交、保持主干可用**：提交按逻辑小步拆分，每次推送到 `main` 的代码都应可编译、可测试；未完成功能可用 feature flag 隐藏（参见 `miniprogram/config/features.js`）。
- **测试闭环**：测试人员发现的问题优先用 Bug 模板提交，整体验收使用测试反馈模板；开发者修复后推送到 `main`，测试人员拉取最新代码回归确认。
- **减少分支与合并成本**：远端只保留 `main`，本地如需临时分支，完成后及时合并并删除；不保留长期并行分支。
- **提交卫生**：不提交私有配置、无关文件；修改后至少执行 JS 语法检查（`node --check <file>`），并保留现有功能不被破坏。

## 私有配置与仓库卫生

- 不得提交已被 `.gitignore` 忽略的内容：`project.private.config.json`、`node_modules/`、`miniprogram_npm/`、日志、编辑器与系统文件（`.idea/`、`.vscode/`、`.DS_Store`、`Thumbs.db` 等）。
- `project.private.config.json` 仅保留在本地；不要把个人调试配置或无关的个人 AppID 改动误提交。`project.config.json` 中已有项目 AppID，正式开发由各成员在本地配置自己的 AppID（测试号仅用于本地预览）。
- 不要提交密钥、令牌或云环境敏感信息。

## 开发与验证要求

- 修改后至少执行 JS 语法检查：对改动的 JS 文件运行 `node --check <file>`；如涉及配置/数据转换，可通过 `node` 做最小加载校验。
- 必须保留现有功能不被破坏：楼栋标注与注记、点击/搜索/宫格定位放大、缩放与复位、楼栋/地标信息卡、2D/3D 视角切换与回正、长按目标点、定位蓝点、搜索面板、页内探索视图（分类/瀑布流画廊/循环加载/上传）、首页底部可拖拽三档吸附抽屉（展开推荐瀑布流）、液态玻璃停靠栏（首页/探索拖动切换、左侧“我的”抽屉、右侧搜索按钮）；真机与开发者工具均需确认叠加层压盖顺序正确；polyline 宽度必须为整数（TMap.PolylineStyle 对小数宽度报“width 属性无效”），polygon 已关闭描边（`strokeWidth: 0`，`strokeColor` 用 alpha=00 的 8 位 hex）；**`polygons`/`polyline` 颜色只能是 6/8 位 hex（`#RRGGBBAA`），不要传 `rgba()`**——真机原生地图 SDK 不解析 `rgba()` 会按黑色绘制，校园片区整片变黑（开发者工具不重现），`utils/map.js` 的 `normalizeOverlayColor` 统一归一化为 8 位 hex；叠加层 `level` 必须为 `aboveroads`（不可用 `abovelabels`），否则道路/色块会盖住底图 POI 图标与地名；`OVERLAY_AREAS` 大面积底色/绿地用较淡的半透明 alpha（约 0x1c~0x2e）避免真机整块遮住腾讯底图，运动场 0x66~0x73、楼栋 0x80、水系 0x4d。
- 改动完成后，明确说明涉及的文件与验证结果。
- 除非用户明确要求，否则不要主动 `git commit` 或 `git push`。

## 预览与发布认知

- 预览方式见 `README.md`「多人开发协作与效果预览」：微信开发者工具本地编译预览、真机预览/真机调试、上传开发版本后在微信公众平台设为体验版供成员扫码查看。
- 测试号不支持上传体验版；上传体验版需要正式 AppID，并在微信公众平台配置体验成员。
- 当前版本已使用定位（`wx.getLocation`、`app.json` 已声明 `scope.userLocation` 与 `getLocation`）与本地选图（`wx.chooseMedia`），但未调用网络请求或云开发（照片仅本地临时路径），因此本地预览无需配置服务器域名；正式上线仍需自有 AppID、小程序备案、合适服务类目、《用户隐私保护指引》及用户信息/相册相关隐私声明等审核条件，并需现场复核楼栋坐标。
- 若后续加入网络请求、云开发、云存储或真实登录，需同步补充合法域名、权限、`wx.cloud.init` 与 `app.json` 相关声明。
- 3D 视角依赖原生 `<map>` 的 `enable-3D`/`enable-overlooking`/`enable-rotate`/`skew`/`rotate`（基础库 ≥ 2.5.0），无需高德 Key 或额外类目；高德仅用于制作静态轮廓/坐标数据。
- 探索视图已合并进 `pages/index`（`app.json` 仅注册 `pages/index/index`）；其余功能均为单页内视图/弹层，勿再引入对 `pages/explore/explore` 的跳转。
