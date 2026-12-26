# 浙经贸拍照地图

用于发现浙江经贸职业技术学院周边适合拍照地点的小程序。

当前为第一阶段：基于微信小程序原生 `<map>` 组件的 2D 校园地图，支持缩放、楼栋标注、点击楼栋定位与信息展示。后续可在此基础上扩展拍照地点推荐、打卡与云开发能力。

## 目录结构

```
miniprogram/
├── app.js / app.json / app.wxss   # 小程序入口与全局配置
├── config/
│   └── campus.js                  # 校园中心坐标、缩放参数、楼栋标注数据
├── utils/
│   └── map.js                     # 楼栋数据 -> map markers 转换
├── images/map/                    # 地图标记图标
└── pages/index/                   # 2D 地图主页
cloudfunctions/                    # 预留云函数目录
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
3. 编译后进入 `pages/index/index` 即可看到校园 2D 地图：可双指缩放或使用右侧 +/− 按钮，点击底部楼栋标签可放大定位到具体楼栋。

> 楼栋坐标为估算值，上线前请在 `miniprogram/config/campus.js` 中按实际位置校准。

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

- **本地编译预览**：在微信开发者工具中编译项目，在模拟器中查看地图页面。
- **真机预览 / 调试**：在开发者工具点击“预览”生成二维码，用微信扫码在手机上查看；点击“真机调试”可在手机上查看日志并断点调试。
- **体验版**：需要一个小程序 AppID（测试号不支持上传体验版）。在开发者工具点击“上传”，填写版本号与备注；登录 [微信公众平台](https://mp.weixin.qq.com/) 进入“管理 → 版本管理”，将该开发版本设为体验版，并在“成员管理”中添加体验成员。体验成员使用微信扫描体验版二维码即可查看，无需安装开发者工具。
