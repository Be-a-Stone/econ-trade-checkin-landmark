# 浙经贸拍照地图

用于发现浙江经贸职业技术学院周边适合拍照地点的小程序。

当前基于微信小程序原生 `<map>` 组件实现校园地图（对照腾讯地图底图，叠加按高德 z18 栅格量取并校色的矢量叠加层），主要能力：

- **地图主页** `pages/index`（唯一页面）：`<map>` 2D/3D 校园地图、左上角液态玻璃真实指南针（监听设备方向 `wx.onCompassChange`，指针角度 = 设备朝向 + 地图旋转，下方标签显示当前八方位，点击可把旋转/俯仰回正；传感器不可用时回退为仅按地图旋转指北）、楼栋 pin 与常驻地名注记、底栏地标宫格、点击/搜索/宫格定位放大、楼栋/参考地标信息卡、右下角独立圆形悬浮按钮（长按选点、定位“我的位置”、`2D/3D` 视角切换；3D 下支持俯仰、旋转、3D 楼块与“回正”按钮）、复位、“我的位置”蓝点定位、长按地图新建/删除目标点。
- **页内探索视图**（同在 `pages/index`，底栏“探索”标签内切换，不再跳转独立页面）：校园风景照分类画廊与机位占位卡，采用**两列瀑布流**布局——卡片宽度固定，缩略图高度按图片比例自适应（横图更矮、竖图更高），16 个机位在 `config/explore.js` 中各自配置了构图 `ratio`（高/宽），`utils/exploreStore.js` 的 `thumbMetricsFor`（比例→高度/朝向）与 `splitColumns`（按高度贪心分到左右两列）负责排版；上传照片时用 `wx.getImageInfo`/选择器宽高记录真实宽高比并按同一比例计算卡片高度，已上传封面用 `mode="widthFix"` 完整显示（不裁切）。滑到列表底部时自动追加一轮机位（循环加载，底部仅保留“继续下滑，循环浏览更多校园机位”提示），不会出现“到底即止”；支持 `van-uploader` 选图/拍照上传（仅保存在本机临时文件路径，尚未接入云存储）。
- **底部液态玻璃停靠栏**：左侧独立圆形“我的”（抽屉，微信登录为本地演示态）+ 中间透明液态玻璃胶囊（无白色背景填充，首页 / 探索两个主视图，支持按住拖动切换，探索列表下滑时平滑收起为仅图标）+ 右侧独立圆形搜索按钮（点击展开全宽搜索面板，支持楼栋官方名、别名、拼音首字母）。
- **底部可拖拽抽屉面板**（首页）：原品牌条 + 地标宫格面板改为顶部带把手的可上下拖拽抽屉，支持三档吸附——`collapsed`（收起，仅露把手，地图完整显示）/ `half`（半屏，品牌条 + 10 格地标宫格，默认）/ `expanded`（展开，在地标宫格下方显示“校园拍照推荐”两列瀑布流卡片，复用探索机位的 `recommendedColumns` 数据与 `onOpenUpload`/`onThumbError` 交互，可继续上传）；拖动把手超过阈值实时跟手（带橡皮筋阻尼），松手 `nearestSnap` 吸附最近档位，轻点把手在 collapsed→half→expanded→half 循环；推荐区滚动到底同样会循环追加；面板高度通过 `--home-h` 与 `cardLiftStyle` 驱动右侧圆形按钮、信息卡与地图中心偏移避让。
- **默认主题**：白色 / 中性白（强调色为深墨 `#1c1d21`，语义色保留），底部玻璃导航、搜索按钮、marker/目标点气泡均随主题中性化。
- **尚未实现**：真实的拍照地点推荐数据与算法、打卡签到、云开发/后端数据同步、真实登录换 openid、目标点/照片的云端持久化。

## 目录结构

```
miniprogram/
├── app.js / app.json / app.wxss   # 小程序入口与全局配置（已声明定位权限，未调用 wx.cloud）
├── config/
│   ├── campus.js                  # CAMPUS（中心点、缩放参数）、BUILDINGS（楼栋）、LANDMARKS（参考地标）、MAP_BOUNDS（校园范围参考）
│   ├── campusGeometry.js          # 校园矢量叠加层轮廓（用地/绿地/水系/楼栋/运动场/道路，含 layer 标记）
│   ├── mapLabels.js               # 常驻地名注记
│   ├── explore.js                 # 探索视图分类与机位占位清单（每个机位含构图 ratio 高/宽）
│   └── features.js                # 功能开关 FEATURE_FLAGS
├── utils/
│   ├── map.js                     # 楼栋/地标/注记 -> map markers、几何轮廓 -> polygons/polyline
│   ├── placeSearch.js             # 本地地点搜索索引与拼音首字母匹配
│   ├── targets.js                 # 长按新建目标点
│   ├── navGlass.js                # 液态玻璃导航手势与几何（拖动预览/落位判定/轨道测量）
│   ├── exploreStore.js            # 页内探索视图数据（照片本地缓存、机位卡片、上传归一化、thumbMetricsFor/splitColumns 瀑布流排版、repeatSlots 循环拼接）
│   ├── scaleBar.js                # 米/像素换算与比例尺
│   └── feedback.js                # 统一 toast/confirm（vant-notify / van-dialog）
├── components/vant/               # 本地引入的 vant-weapp 组件
├── images/                        # 品牌、地图 pin、注记、UI 图标
└── pages/
    └── index/                     # 唯一页面：地图主页 + 页内探索视图 + 液态玻璃停靠栏 + 搜索面板 + 我的抽屉 + 长按选点
cloudfunctions/                    # 预留云函数目录（quickstartFunctions 为模板残留，未被调用）
```

## 多人开发协作与效果预览

代码托管在 GitHub 仓库 `Be-a-Stone/econ-trade-checkin-landmark`，默认分支为 `main`，远端只保留 `main` 分支。当前采用“**一人负责开发，另一人拉取代码并测试**”的工作流程。

### 1. 新成员获取项目

```bash
git clone https://github.com/Be-a-Stone/econ-trade-checkin-landmark.git
cd econ-trade-checkin-landmark
```

1. 打开微信开发者工具，选择“导入项目”，目录选择仓库根目录（包含 `project.config.json` 的目录）。
2. 填写自己的小程序 AppID；暂时没有 AppID 时可在导入界面选择“测试号”。
3. 编译后进入 `pages/index/index` 即可看到校园 2D 地图：可双指缩放/拖动，点击底部楼栋标签或右下角圆形搜索按钮可放大定位到具体楼栋并查看信息卡；右侧三个独立圆形按钮分别用于长按选点、定位“我的位置”、切换 `3D` 视角（3D 下出现 `回正` 按钮归零俯仰与旋转）。底部液态玻璃停靠栏中间是“首页 / 探索”两个页内视图（可按住拖动切换），左侧圆形“我的”打开抽屉，右侧圆形按钮打开搜索面板。首页底部抽屉面板可上下拖动并在收起 / 半屏 / 展开三档间吸附，展开后显示两列瀑布流拍照推荐并支持循环加载。

> 楼栋坐标为按高德 z18 栅格量取并校准的 GCJ-02 坐标，上线前建议现场复核；初次定位需在微信中授权位置权限（`app.json` 已声明 `scope.userLocation` / `getLocation`）。
>
> 3D 视角依赖原生 `<map>` 的 `enable-3D` / `enable-overlooking` / `enable-rotate` / `skew` / `rotate` 能力（基础库 ≥ 2.5.0），3D 楼块由腾讯底图提供，实际观感以真机为准。
>
> 矢量叠加层在开发者工具与真机上的 polygons 压盖顺序相反：配置 `config/campusGeometry.js` 按开发者工具顺序（数值越小越靠上）编写，真机由 `utils/map.js` 的 `buildOverlay` 自动反转 `zIndex`；如需调整叠加层配色/层序，请保持“底色 zIndex 最大、上层最小”的约定。
>
> 叠加层渲染约束：polyline 的 `width`/`borderWidth` 必须为整数（原生 `TMap.PolylineStyle` 不接受小数，否则开发者工具 Console 会刷出 `width属性无效` 渲染错误），`buildOverlay` 已统一取整；所有叠加层（polygon/polyline）`level` 统一为 `aboveroads`（压在底图道路之上、楼块/POI 图标与文字之下），避免遮挡底图地名与图标；polygon 已关闭描边（`strokeWidth: 0`，`strokeColor` 为 alpha=00 的透明 hex），大面积底色/绿地使用较淡的半透明 alpha（`#dceaf01c`、`#cfe8c42e`，运动场 `0x66~0x73`、楼栋 `0x80`、水系 `0x4d`）以免真机整块遮住底图；**所有 `polygons`/`polyline` 颜色必须用 6/8 位十六进制（`#RRGGBBAA`）**——真机原生地图 SDK 不解析 `rgba()`，无法解析会按黑色填充，导致校园片区整片变黑（开发者工具容错不重现）；`buildOverlay` 的 `normalizeOverlayColor` 会把 3/6/8 位 hex 与 `rgb()/rgba()` 统一转成 8 位 hex，不要绕过它直接向 `<map>` 传 `rgba()` 字符串。
>
> 真实指南针使用 `wx.startCompass` / `wx.onCompassChange`（无需额外授权 scope，`app.json` 无需声明）；传感器不可用或调用失败时静默回退为基于 `mapRotate` 的指北展示。

**不要提交私有配置**：`project.private.config.json`、`node_modules/`、`miniprogram_npm/` 等已在 `.gitignore` 中忽略。开发者工具产生的个人调试设置只保留在本地，提交前请用 `git status` 检查，不要把私有配置或无关文件加入提交。

### 2. 日常协作流程

- **开发人员**：基于最新 `main` 修改代码，本地验证后直接推送到 `main`。

```bash
git checkout main
git pull origin main                 # 拉取最新 main
# ... 开发并本地验证 ...
git status                           # 检查改动
git add <修改的文件>
git commit -m "feat: 简要说明改动"
git push origin main
```

- **测试人员**：无需修改代码，只需拉取最新 `main` 并测试；发现问题通过 GitHub Issues 反馈。

```bash
git checkout main
git pull origin main                 # 同步最新代码
```

测试时请记录版本/commit、设备与微信版本等环境信息，并按 Issue 模板提交：

- **Bug 报告 / 问题反馈**：功能异常、界面错误、兼容性问题或崩溃
- **测试反馈 / 验收记录**：某次版本的整体测试结论与验收结果
- **功能建议 / 体验优化**：新功能、交互改进或体验优化建议

Issue 模板位于 `.github/ISSUE_TEMPLATE/`。开发者修复并推送 `main` 后，测试人员重新拉取并回归验证。

### 3. 提交与分支约定

- 远端只保留 `main`，具备写权限的成员可直接推送；**禁止强推、重写历史或删除 `main`**。
- 提交前先 `git pull origin main`；若远端已有新提交，先拉取合并后再推送。
- 提交保持小步、聚焦，只提交本次相关文件，不提交私有配置或无关文件。
- 如需在本地临时建分支，可沿用 `feat/<简述>`（新功能）、`fix/<简述>`（问题修复）、`docs/<简述>`（文档修改）、`chore/<简述>`（工程配置/杂项），完成后及时合并并删除，不在远端保留长期协作分支。

### 4. 测试人员如何查看效果

- **本地编译预览**：在微信开发者工具中编译项目，在模拟器中查看地图页面（3D 视角、定位与上传建议在真机体验；模拟器定位需在开发者工具中设置模拟位置）。
- **真机预览 / 调试**：在开发者工具点击“预览”生成二维码，用微信扫码在手机上查看；点击“真机调试”可在手机上查看日志并断点调试。
- **体验版**：需要一个小程序 AppID（测试号不支持上传体验版）。在开发者工具点击“上传”，填写版本号与备注；登录 [微信公众平台](https://mp.weixin.qq.com/) 进入“管理 → 版本管理”，将该开发版本设为体验版，并在“成员管理”中添加体验成员。体验成员使用微信扫描体验版二维码即可查看，无需安装开发者工具。
