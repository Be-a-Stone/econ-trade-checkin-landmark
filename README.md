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

代码托管在 GitHub 仓库 `Be-a-Stone/econ-trade-checkin-landmark`，默认分支为 `main`，协作分支为 `dev`。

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

```bash
git checkout main
git pull origin main                 # 拉取最新 main
git checkout -b feat/your-feature    # 基于 main 创建改动分支
# ... 开发并本地验证 ...
git add <修改的文件>
git commit -m "feat: 简要说明改动"
git push -u origin feat/your-feature # 推送到远端分支
```

推送后在 GitHub 上创建 Pull Request，目标分支选择 `main`，说明改动内容并请其他成员 Review，确认后再合并。合并后本地切回 `main` 并再次 `git pull` 同步。不要直接向 `main` 强推或强制覆盖远端历史。

### 3. 分支命名约定

- `feat/<简述>`：新功能开发
- `fix/<简述>`：问题修复
- `docs/<简述>`：文档修改
- `chore/<简述>`：工程配置、依赖或杂项维护

### 4. 其他人如何查看效果

- **本地编译预览**：在微信开发者工具中编译项目，在模拟器中查看地图页面。
- **真机预览 / 调试**：在开发者工具点击“预览”生成二维码，用微信扫码在手机上查看；点击“真机调试”可在手机上查看日志并断点调试。
- **体验版（给非开发成员查看）**：需要一个小程序 AppID（测试号不支持上传体验版）。在开发者工具点击“上传”，填写版本号与备注；登录 [微信公众平台](https://mp.weixin.qq.com/) 进入“管理 → 版本管理”，将该开发版本设为体验版，并在“成员管理”中添加体验成员。体验成员使用微信扫描体验版二维码即可查看，无需安装开发者工具。
