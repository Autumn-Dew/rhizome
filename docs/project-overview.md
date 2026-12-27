# Rhizome 项目概览

Rhizome v1.1.0 是面向 Windows 的本地音乐播放器，也是项目的第二个正式版。作者为 AutumnDew，使用 MIT 许可证。

## 当前实现

- **曲库**使用本机文件，支持批量导入、分批加载、文件夹／专辑／艺人浏览与旧格式迁移。曲库路径和文件夹名单存于 Electron 的 `userData/data`，常见路径为 `%APPDATA%/Rhizome/data`。歌曲元数据和封面另有本地缓存。
- **本地偏好与记录**通过渲染进程存储。歌单、历史、偏好和曲库信息可导出到 JSON，恢复时先校验备份，文件写入失败时尝试回滚。
- **播放**由 Pinia 的 `playerStore` 管理，使用单个媒体元素、Media Session 和系统音频设备选择。独立频谱采样供播放界面与沉浸模式使用。
- **歌词**覆盖歌曲详情页、沉浸页和独立桌面窗口。桌面歌词支持锁定、点击穿透、屏幕中线定位、偏移读数和可调吸附距离。
- **外观**包括经典基线、三个内置主题包和可导入的自定义主题包。主题包可定义深浅配色、控件样式、页面入场与沉浸动效。主题包格式和 CSS 作用域见[主题编写规范](theme-packs/authoring.md)。

完整用户功能见 [1.1.0 发布说明](../.release-notes.md)。

## 技术栈与命令

Electron 41、Vue 3.5、Pinia 3、Vue Router 4、Element Plus 2、Vite 8、Vitest 5 和 electron-builder 24。

| 命令 | 用途 |
| --- | --- |
| `npm ci` | 按锁文件安装依赖 |
| `npm run electron:dev` | 启动 Vite（9000 端口）与 Electron |
| `npm test` | 运行自动化测试 |
| `npx vite build` | 构建主窗口和桌面歌词渲染入口 |
| `npm run build` | 构建渲染进程并生成 Windows NSIS 安装包到 `dist_electron` |

## 文档索引

- [项目当前状态](../.ai/current-state.md)记录当前版本、已验证范围及后续发布检查。
- [架构](architecture.md)、[Electron](electron.md)和 [IPC](ipc.md)介绍实现与历史审计基线。
- [手工冒烟清单](smoke-checklist.md)列出发版前的验证场景。
- [重构总纲](refactoring/master-plan.md)和[架构决策](decisions/ADR-001-lightweight-layering.md)记录重构目标与约束。
