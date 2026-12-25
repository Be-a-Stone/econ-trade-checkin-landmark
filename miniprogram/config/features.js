// 功能开关配置：未完成的功能默认关闭并通过开关隐藏，保证每个切片都能安全合入主干
const FEATURE_FLAGS = {
  customMarker: false,
  longPressTarget: false,
};

function isFeatureEnabled(name) {
  return FEATURE_FLAGS[name] === true;
}

module.exports = {
  FEATURE_FLAGS,
  isFeatureEnabled,
};
