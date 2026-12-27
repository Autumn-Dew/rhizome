# Rhizome 主题编写规范

面向为 Rhizome 编写主题的 Agent。外部主题交付 UTF-8 编码的 `.rhizome-theme.json`。在「设置 → 外观」底部可导入主题和下载本文。主题卡片右下角可下载白银、终末地、舱仪预设，或导出已导入的主题。经典提供默认基线。预设文件引用应用内置样式，跨版本使用时以目标版本的基线为准。

主题卡片上的删除按钮会隐藏内置主题，保留至少一个内置主题用于回退。外观页底部可逐个恢复。删除自定义主题需按按钮上的倒计数连续点击，完成后会移除已安装的配置。原始主题包可以重新导入。删除当前主题时，应用切换至可用的内置主题并保留深浅模式。

## 工作流

1. 选择基线，确认控件和装饰符合目标。可选 `classic`（经典）、`ornate`（白银）、`endfield`（终末地）、`cockpit`（舱仪）。需要独立动效时配置 `artwork`。
2. 按参考表为深浅两版配色。正文、图标、悬停文字、当前行、焦点环和禁用状态均可辨认后再继续；普通正文建议达到 4.5∶1 对比度。
3. 导入并切换深浅，退出再启动。检查本地音乐、专辑、艺人、歌单、详情页、沉浸页、选曲墙、桌面歌词、设置和报告。切回其他主题检查覆写已退出，导出后重新导入检查配色和动效设置一致。
4. 修改主题规范或映射时，同步校验器、CSS 映射与本文。调整内置包时，沿本文的文件地图定位负责选择器。运行 `npm test` 和 Vite 构建，并实测所改页面及窗口。

## 文件格式

```json
{
  "schemaVersion": 1,
  "kind": "rhizome-theme",
  "id": "night-harbor",
  "label": "夜港",
  "base": "cockpit",
  "artwork": {
    "page": "archive",
    "immersiveTransition": "archive",
    "coverEdge": "archive"
  },
  "variants": {
    "light": {
      "palette": {
        "page": "#eff6f6", "panel": "#ffffff", "text": "#182d31",
        "highlight": "#215963", "highlightText": "#ffffff", "accent": "#27767c"
      },
      "surfaces": {
        "lyrics": { "background": "#e4eeee", "foreground": "#284548", "border": "#27767c" },
        "desktopLyrics": { "background": "#215963", "foreground": "#ffffff", "border": "#9dcbd0" }
      },
      "motion": { "pageMs": 420, "interactionMs": 180 }
    },
    "dark": {
      "palette": {
        "page": "#101d22", "panel": "#192b30", "text": "#e9f8f5",
        "highlight": "#b6e0dd", "highlightText": "#112428", "accent": "#8cd1d0"
      },
      "surfaces": {
        "lyrics": { "background": "#17282e", "foreground": "#c4e0df", "border": "#8cd1d0" },
        "desktopLyrics": { "background": "#153f49", "foreground": "#f0ffff", "border": "#8cd1d0" }
      },
      "motion": { "pageMs": 420, "interactionMs": 180 }
    }
  }
}
```

| 字段 | 约束与作用 |
|---|---|
| `schemaVersion`、`kind` | 固定为 `1` 和 `rhizome-theme` |
| `id` | 1–32 个小写 ASCII 字母、数字或连字符，以字母开头。同 ID 重新导入时，在外观页连续点击「替换已安装主题」 |
| `label` | 1–40 个可见字符，在外观列表显示 |
| `base` | 基线提供缺省配色、字体、装饰、页面入场和沉浸过场 |
| `artwork` | 可选对象。浅色、深色共用动效图形，分别从各自的配色读取强调色 |
| `variants.light`、`variants.dark` | 两个对象均必填。写 `{}` 可完全继承对应基线变体 |
| `palette`、`surfaces`、`motion` | 可省略。仅写需要覆盖的字段 |
| 颜色 | `#RRGGBB`，仅 `wash` 还支持 `#RRGGBBAA` |
| 数量与体积 | 单份 JSON 最大 32 KiB，最多安装 16 个自定义主题 |

导入只接受下表中的声明式字段。应用生成选择器和属性值。样式表、资源路径、链接、脚本、未知字段与其他版本会被拒绝。页面布局、控件尺寸、歌词同步、播放功能和入场图形继续由应用维护。

## 配色字段和 CSS 变量

| 字段 | CSS 变量 | 作用位置 |
|---|---|---|
| `page` | `--bg-primary` | 主页面、标题栏和屏保底色，部分反色按钮文字及 PNG 报告底色 |
| `panel` | `--bg-secondary` | 面板、抽屉、卡片、按钮和输入框的常态底色，PNG 报告面板 |
| `sidebar` | `--bg-sidebar` | 侧栏底色 |
| `text` | `--text-primary`、`--skin-ink` | 标题、正文、曲名、控件与报告默认文字 |
| `border` | `--border-color`、`--skin-edge`、`--skin-detail-rule` | 列表分隔、控件轮廓、歌词角标、详情装饰和屏保边饰 |
| `highlight` | `--btn-hover-bg`、`--skin-highlight` | 通用悬停和反色状态底色 |
| `highlightText` | `--btn-hover-text`、`--skin-highlight-ink` | 悬停和反色状态文字与图标 |
| `tooltip` | `--tooltip-bg` | 按钮提示、进度时间和音量气泡的底色 |
| `tooltipText` | `--tooltip-text` | 上述气泡文字 |
| `track` | `--progress-bg` | 播放与音量轨道的未填充部分 |
| `progress` | `--progress-fill` | 轨道和主题强调的默认填充色 |
| `accent` | `--skin-accent`、`--ef-trace`、`--ornate-gilt`、`--hud-trace` | 当前项强调、轨道填充、入场线流、沉浸频谱和部分基线装饰 |
| `focus` | `--skin-focus` | 键盘焦点、输入框焦点、选曲墙选中描边 |
| `disabled` | `--disabled-bg` | 禁用按钮底色 |
| `disabledText` | `--disabled-text` | 禁用按钮文字与图标 |
| `disabledBorder` | `--disabled-border` | 禁用按钮边框 |
| `wash` | `--immersive-wash` | 沉浸封面柔化层，可用 Alpha 通道控制透明度 |

旧组件的兼容别名由应用一并设置：`page` → `--bg`，`panel` → `--skin-control`、`--light`、`--btn`，`text` → `--text`，`border` → `--border`，`highlight` → `--btn-hover`，`highlightText` → `--btn-text`。

终末地基线还有以下兼容别名。控件和页面沿用这些变量绘制背景、文本及装饰。

| 字段 | 终末地变量和作用 |
|---|---|
| `page`、`panel` | `--ef-paper` 页面底色，`--ef-panel` 面板，`--ef-chip` 输入框与控件 |
| `border` | `--ef-rule`、`--ef-rule-soft` 分隔线及装饰 |
| `highlight`、`highlightText` | `--ef-signal`、`--ef-on-signal` 状态底色与文字，`--ef-light-hover`、`--ef-light-hover-text` 浅色控件的悬停底色与文字 |
| `tooltip` | `--ef-tooltip-surface` 按钮提示底色 |
| `focus` | `--ef-focus` 控件和输入框的键盘焦点线 |
| `highlight`、`accent`、`focus` | `--ef-tri-a/b/c` 和 `--ef-player-tri-a/b/c`，分别设置标题栏和播放器三段边饰 |

## 页面部件和 CSS 选择器

所有部件接受可选的 `background`、`foreground`、`border`，默认分别生成 `background-color`、`color`、`border-color`。主窗口的部件颜色限定在当前主题变体内，优先于基线的常规声明，支持启动时恢复和稍后加载的页面。

| 部件 | 底色、文字和边线的目标 |
|---|---|
| `titleBar` | `.rc-title-bar` 的栏面、标题与边缘。窗口按钮悬停使用全局高亮配色 |
| `sidebar` | `.rc-sub-sidebar` 的栏面、继承文字与边线。终末地的静止导航图标同时使用 `--ef-nav-ink` |
| `player` | `.rc-global-player` 的栏面、继承文字与边线。音量与进度通过轨道配色设置 |
| `list` | 静止的 `.song-item`、`.playlist-item` 和 `.rc-select-item` 的底色、文字和边线。选中、播放中、悬停和键盘焦点状态沿用基线 |
| `cards` | `.view-card`、`.stat-card`、`.diary-card`、`.sp-panel-card` 的常态表面 |
| `detail` | `.song-detail` 页面的底色、`.song-title` 与 `.song-artist` 的文字、`.album-cover` 的边框 |
| `lyrics` | `.lyrics-frame` 的底色、普通歌词行的文字，歌词框的 `--border` 四角装饰 |
| `activeLyric` | `.lyrics-container p.active::before` 的高亮底色，当前行文字及用于当前行角标的 `--border` |
| `dialog` | `.rc-select-drawer`、`.about-modal`、`.modal-content`、`.playlist-select-popup`、`.rc-action-panel`，包括播放队列、关于窗口和右键操作面板 |
| `immersive` | `.spectrum-overlay` 的底色、歌词和标题前景色，律动和封面外缘的强调色。封面柔化单独使用 `palette.wash` |
| `songPicker` | `.song-picker::before` 的背景、选曲墙默认文字和 `--picker-edge` 卡片边线 |
| `screensaver` | `.ss-root` 的背景、`.ss-logo` 和 `.ss-sub` 的文字，边框与圆环通过 `--border-color` 配色 |
| `desktopLyrics` | 独立窗口使用的 `--dl-hover-bg`、`--dl-hover-text`、`--dl-border`。缺省时优先使用外部配色的 `highlight`、`highlightText`、`border`，其次沿用基线。窗口透明度由播放器设置控制 |
| `report` | 设置页 `.report-card`，以及 PNG 报告的面板、文字和边框 |

## 动效字段

| 字段 | 允许值 | 作用位置 |
|---|---|---|
| `pageMs` | 120–500 ms 整数 | `--entrance-time`，控制播放器页面入场与外观卡片的同一预览 |
| `interactionMs` | 0–500 ms 整数 | `--motion-duration-normal` 与 `--motion-time-interaction`，控制引用这些令牌的按钮反馈、颜色变化和短边饰动画 |

主题包顶层的 `artwork` 可独立指定三个位置的实现。每个字段接受 `classic`、`ornate`、`endfield`、`cockpit`、`archive`。省略的字段沿用 `base`。动效由应用内置实现，文件仅填写名称。

| 字段 | 作用位置 | `archive` 的视觉效果 |
|---|---|---|
| `page` | 页面入场和外观卡片预览 | 编组线流汇入中心，三层档案页对齐并落印 |
| `immersiveTransition` | 详情页与沉浸页双向切换 | 封面共享元素移动时，档案叠片和索引标记聚合或展开 |
| `coverEdge` | 沉浸页封面外侧、悬停标记与节奏响应 | 四边错位索引轨道随音乐浮现，短标记沿轨道移动 |

选曲墙进出仍沿用基线。系统的减少动效设置优先。

## 仓库 CSS 地图

| 文件 | 负责区域 |
|---|---|
| `src/assets/css/reset.css`、`global.css` | 公共重置和基础样式 |
| `src/assets/css/global-theme.css` | 经典配色、通用提示、禁用和确认状态 |
| `src/assets/css/motion-tokens.css` | 动效令牌、缓动、关键帧、各主题公共动效与减少动效 |
| `src/assets/css/theme-surfaces.css` | 消费 `--skin-*` 的按钮、滑块、抽屉、列表、歌词、详情页和沉浸页共享表面 |
| `src/assets/css/ui-geometry.css` | 正方角约束，主窗口和桌面歌词窗口公用 |
| `src/theme-packs/styles.css` | 三个内置样式的打包入口；外部主题从运行时映射接入 |
| `src/theme-packs/ornate/theme.css` | 白银的深浅调色板、银饰、边框纹样、栏面、列表悬停和排版 |
| `src/theme-packs/endfield/theme.css` | 终末地的浅色纸面、深色面板、信号色、条纹刻度与机械按钮反馈 |
| `src/theme-packs/cockpit/theme.css` | 舱仪的深浅调色板、青色仪表线、琥珀强调、栏面和卡片标记 |
| `src/views/player/*.vue`、`src/views/MainLayout.vue` | 各页面独有的标题、窗口栏、列表、工具栏和装饰。用部件类名和 `html[data-theme…]` 定位 |
| `src/components/player/PageEntranceArtwork.vue`、`ThemeFlow.vue` | 页面入场的图形和跨面板复用的流线 |
| `src/components/player/SpectrumTransition.vue`、`SpectrumOverlay.vue`、`ImmersiveSongPicker.vue` | 封面过场、沉浸背景和歌词、律动、选曲墙 |
| `src/components/lyrics/DesktopLyrics.vue`、`src/components/splash/SplashOverlay.vue` | 独立歌词窗口及屏保自己的 CSS |
| `src/theme-packs/external-css.js` | 外部字段到 CSS 变量、选择器和属性的映射 |
| `electron/lib/theme-pack.mjs`、`src/constants/themes.js` | 格式校验、风格与深浅配对、基线继承、预设导出和运行时主题 ID |

排查时先读 DOM 的 `data-theme`（基线变体）和 `data-theme-pack`（导入变体），再按类名定位表中的样式文件。对于页面入场，用同一配色比较外观预览与实际切页。对于独立歌词和 PNG 报告，到对应窗口或导出文件检查颜色，主窗口的计算样式不能代表它们。
