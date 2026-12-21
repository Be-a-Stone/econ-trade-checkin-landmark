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

## 本地预览

1. 使用微信开发者工具导入项目根目录（配置好 `project.config.json` 中的 AppID）。
2. 编译后进入 `pages/index/index`，即可看到校园 2D 地图。
3. 可双指缩放，或使用右侧 +/− 按钮；点击底部楼栋标签可放大定位到具体楼栋。

> 楼栋坐标为估算值，上线前请在 `miniprogram/config/campus.js` 中按实际位置校准。
