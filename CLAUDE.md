# CLAUDE.md

本文件为在本仓库工作的 Agent 提供上下文与必须遵循的约束。项目使用说明、协作流程与预览方式见 `README.md`，本文不重复其全部内容。

## 项目概览与结构

- 项目：微信小程序“浙经贸拍照地图”（浙江经贸职业技术学院），当前阶段仅实现原生 `<map>` 组件的 2D 校园地图。
- 现有功能：楼栋 marker 标注、点击楼栋标签放大定位、+/− 缩放、复位、楼栋信息卡、手势结束后将视口自动限制在 `MAP_BOUNDS` 内。拍照地点推荐、打卡、用户定位、云开发能力均**尚未实现**。

```
miniprogram/
├── app.js / app.json / app.wxss   # 小程序入口与全局配置（当前未调用 wx.cloud）
├── config/campus.js               # CAMPUS（中心点、缩放参数）、BUILDINGS（楼栋数据）、MAP_BOUNDS（可浏览边界）
├── utils/map.js                   # buildMarkers：楼栋数据 -> <map> markers 配置
├── images/map/                    # 地图标记图标
└── pages/index/                   # 唯一的页面：2D 地图主页
cloudfunctions/quickstartFunctions # 云开发模板残留，当前未配置环境、未被页面调用
```

约定：

- `miniprogram/config/campus.js` 中的楼栋坐标为估算值，上线前需按实际位置校准；新增或修改楼栋时同步确认其落在 `MAP_BOUNDS` 内。
- 地图可拖动/缩放范围由 `MAP_BOUNDS` 配置，由 `pages/index/index.js` 的 `enforceBounds` 在 `regionchange` 结束时回弹限制；不要移除该限制。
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
- `project.private.config.json` 仅保留在本地；不要把个人调试配置或无关的个人 AppID 改动误提交。`project.config.json` 中的 `appid` 目前仍是模板默认值，正式开发由各成员在本地配置自己的 AppID（测试号仅用于本地预览）。
- 不要提交密钥、令牌或云环境敏感信息。

## 开发与验证要求

- 修改后至少执行 JS 语法检查：对改动的 JS 文件运行 `node --check <file>`；如涉及配置/数据转换，可通过 `node` 做最小加载校验。
- 必须保留现有功能不被破坏：楼栋标注、点击楼栋放大定位、+/− 缩放、复位按钮、楼栋信息卡、地图边界限制。
- 改动完成后，明确说明涉及的文件与验证结果。
- 除非用户明确要求，否则不要主动 `git commit` 或 `git push`。

## 预览与发布认知

- 预览方式见 `README.md`「多人开发协作与效果预览」：微信开发者工具本地编译预览、真机预览/真机调试、上传开发版本后在微信公众平台设为体验版供成员扫码查看。
- 测试号不支持上传体验版；上传体验版需要正式 AppID，并在微信公众平台配置体验成员。
- 当前版本未调用定位、网络请求或云开发，因此本地预览无需配置服务器域名；正式上线仍需自有 AppID、小程序备案、合适服务类目、《用户隐私保护指引》等审核条件，并需先校准楼栋坐标。
- 若后续加入定位、网络请求、云开发或拍照上传，需同步补充合法域名、权限与 `app.json` 相关声明。
