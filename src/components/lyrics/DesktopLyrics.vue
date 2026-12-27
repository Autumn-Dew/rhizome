<!-- src/components/lyrics/DesktopLyrics.vue -->
<template>
  <div class="desktop-lyrics" :class="[themeClass, { 'show-bounds': showBounds }]" :data-theme="themeId"
       :style="rootStyle" @contextmenu.prevent>
    <div class="lyric-line" :style="{ '--lyric-progress': smoothProgress }">
      <span>{{ displayText }}</span>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { isThemeColor } from '../../../electron/lib/theme-pack.mjs'

const displayText = ref('Rhizome · 音乐播放器')
const smoothProgress = ref(0)
const themeClass = ref('theme-dark')
const themeId = ref('dark')
const fontSize = ref(14)
const align = ref('center')
const bgOpacity = ref(1)
const themeColors = ref(null)
// ---- 窗口锁定状态（锁定时隐藏边界背景） ----
const locked = ref(false)
const showBounds = computed(() => !locked.value)

// 本地 RAF 插值用的时间基准
let lineStartTime = 0
let lineEndTime = 0
let localRefTime = 0
let dataElapsed = 0

let rafId = null
let unsubscribeUpdate
let unsubscribeLock

// ---- 对齐方式 ----
const alignFlexMap = { left: 'flex-start', center: 'center', right: 'flex-end' }
const alignTextMap = { left: 'left', center: 'center', right: 'right' }

// ---- 居中显示 ----
const rootStyle = computed(() => ({
  fontSize: (fontSize.value + 1) + 'px',
  justifyContent: alignFlexMap[align.value] || 'center',
  textAlign: alignTextMap[align.value] || 'center',
  '--bg-alpha': bgOpacity.value,
  ...(isThemeColor(themeColors.value?.background) ? { '--dl-hover-bg': themeColors.value.background } : {}),
  ...(isThemeColor(themeColors.value?.foreground) ? { '--dl-hover-text': themeColors.value.foreground } : {}),
  ...(isThemeColor(themeColors.value?.border) ? { '--dl-border': themeColors.value.border } : {}),
}))

// ---- 本地 RAF 平滑动画 ----
function runLocalRAF() {
  rafId = requestAnimationFrame(runLocalRAF)
  if (lineEndTime <= lineStartTime) { smoothProgress.value = 0; return }
  const elapsed = dataElapsed + (performance.now() - localRefTime) / 1000
  const dur = lineEndTime - lineStartTime
  smoothProgress.value = Math.max(0, Math.min(1, elapsed / dur))
}

function startRAF() { stopRAF(); runLocalRAF() }
function stopRAF() { if (rafId) { cancelAnimationFrame(rafId); rafId = null } }

// ---- IPC 数据接收 ----
function applyUpdate(data) {
  if (!data) return
  if (data.text !== undefined) displayText.value = data.text || 'Rhizome · 音乐播放器'
  if (data.themeClass) themeClass.value = data.themeClass
  if (data.themeId) themeId.value = data.themeId
  themeColors.value = data.themeColors || null
  if (data.fontSize) fontSize.value = data.fontSize
  if (data.align) align.value = data.align
  if (data.bgOpacity !== undefined) bgOpacity.value = data.bgOpacity

  if (data.lineStartTime !== undefined && data.lineEndTime !== undefined) {
    lineStartTime = data.lineStartTime
    lineEndTime = data.lineEndTime
    dataElapsed = data.elapsed || 0
    localRefTime = performance.now()
    if (data.paused) {
      stopRAF()
      const duration = lineEndTime - lineStartTime
      smoothProgress.value = duration > 0 ? Math.max(0, Math.min(1, dataElapsed / duration)) : 0
    } else {
      startRAF()
    }
  }
}

onMounted(() => {
  unsubscribeUpdate = window.electron?.onDesktopLyricsUpdate?.(applyUpdate)
  unsubscribeLock = window.electron?.onDesktopLyricsLockChanged?.((isLocked) => { locked.value = !!isLocked })
  window.electron?.desktopLyricsReady?.()
})

onUnmounted(() => {
  stopRAF()
  unsubscribeUpdate?.()
  unsubscribeLock?.()
})
</script>

<style>
html, body, #lyrics-app {
  margin: 0; padding: 0;
  width: 100%; height: 100%;
  background: transparent !important;
  user-select: none;
}
</style>

<style scoped>
/* ========== Theme variables ========== */
.desktop-lyrics.theme-white {
  --dl-border: #000000;
  --dl-hover-bg: #000000;
  --dl-hover-text: #ffffff;
}
.desktop-lyrics.theme-dark {
  --dl-border: #ffffff;
  --dl-hover-bg: #ffffff;
  --dl-hover-text: #000000;
}
/* 终末地：反色块 + 信号绿取景框（与主窗口一致：纸面浅色 / 夜班深色） */
.desktop-lyrics.theme-endfield-light {
  --dl-border: #161616;
  --dl-hover-bg: #161616;
  --dl-hover-text: #f4f4f2;
}
.desktop-lyrics.theme-endfield-dark {
  --dl-border: #b8ff3d;
  --dl-hover-bg: #ededed;
  --dl-hover-text: #161616;
}
.desktop-lyrics.theme-cockpit-light {
  --dl-border: #176b64;
  --dl-hover-bg: #12635e;
  --dl-hover-text: #f0fffa;
}
.desktop-lyrics.theme-cockpit-dark {
  --dl-border: #51c6ba;
  --dl-hover-bg: #173d38;
  --dl-hover-text: #e1fff7;
}
.desktop-lyrics[data-theme="ornate-light"] {
  --dl-border: #74869b;
  --dl-hover-bg: #465569;
  --dl-hover-text: #f5f8fc;
}
.desktop-lyrics[data-theme="ornate-dark"] {
  --dl-border: #b8c7da;
  --dl-hover-bg: #c6d2e0;
  --dl-hover-text: #1e2936;
}
.desktop-lyrics[data-theme^="ornate-"] .lyric-line {
  font-family: Baskerville, "Palatino Linotype", Georgia, "Songti SC", SimSun, serif;
}
.desktop-lyrics[data-theme^="endfield-"] .lyric-line {
  font-family: Bahnschrift, "Segoe UI", "Microsoft YaHei", sans-serif;
}
.desktop-lyrics[data-theme^="cockpit-"] .lyric-line {
  font-family: "Cascadia Mono", Consolas, "Microsoft YaHei", monospace;
}

.desktop-lyrics {
  width: 100%; height: 100%;
  display: flex;
  align-items: center;
  /* justify-content / text-align 由 JS inline style 控制 */
  background: transparent;
  -webkit-app-region: drag;
  overflow: hidden;
  transition: background var(--motion-duration-slow);
  padding: 16px;
  box-sizing: border-box;
}

/* 解锁时显示窗口边界（锁定时 .show-bounds 不生效，完全透明） */
.desktop-lyrics.show-bounds {
  background: rgba(128, 128, 128, 0.18);
}
.desktop-lyrics.show-bounds:is([data-theme^="ornate-"], [data-theme^="endfield-"],
    [data-theme^="cockpit-"]) {
  background: color-mix(in srgb, var(--dl-border) 18%, transparent);
}

/* ========== Lyric line — 1:1 SongDetail active ========== */
.lyric-line {
  position: relative;
  display: inline-block;
  font-size: inherit;
  line-height: 1.4;
  font-weight: 600;
  color: var(--dl-hover-text);
  padding: 6px 64px;
  white-space: pre-line;
  word-break: break-word;
  overflow-wrap: break-word;
  max-width: 100%;
  box-sizing: border-box;
  transform: scale(1.02);
  flex-shrink: 0;
}

/* 反色背景 — 透明度可调 */
.lyric-line::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--dl-hover-bg);
  transform: scaleX(1);
  transform-origin: center;
  opacity: var(--bg-alpha, 1);
}
.desktop-lyrics[data-theme^="ornate-"] .lyric-line::before {
  box-shadow: inset 0 0 0 1px var(--dl-border);
}
.desktop-lyrics[data-theme^="endfield-"] .lyric-line::before {
  clip-path: polygon(0 0, 100% 0, 100% calc(100% - 7px), calc(100% - 7px) 100%, 0 100%);
}
.desktop-lyrics[data-theme^="cockpit-"] .lyric-line::before {
  box-shadow: inset 0 -2px 0 var(--dl-border);
}

/* 取景框四角 — 与 SongDetail 完全一致 */
.lyric-line::after {
  content: '';
  position: absolute;
  inset: -4px;
  pointer-events: none;
  background:
    linear-gradient(to right, var(--dl-border) 10px, transparent 0) 0 0 / 100% 2px no-repeat,
    linear-gradient(to bottom, var(--dl-border) 10px, transparent 0) 0 0 / 2px 100% no-repeat,
    linear-gradient(to left, var(--dl-border) 10px, transparent 0) 100% 0 / 100% 2px no-repeat,
    linear-gradient(to bottom, var(--dl-border) 10px, transparent 0) 100% 0 / 2px 100% no-repeat,
    linear-gradient(to right, var(--dl-border) 10px, transparent 0) 0 100% / 100% 2px no-repeat,
    linear-gradient(to top, var(--dl-border) 10px, transparent 0) 0 100% / 2px 100% no-repeat,
    linear-gradient(to left, var(--dl-border) 10px, transparent 0) 100% 100% / 100% 2px no-repeat,
    linear-gradient(to top, var(--dl-border) 10px, transparent 0) 100% 100% / 2px 100% no-repeat;
}

/* 左右消逝线（进度条） */
.lyric-line span { position: static; }

.lyric-line span::before {
  content: '';
  position: absolute;
  left: 12px; top: 50%;
  width: 48px; height: 2px;
  background: var(--dl-hover-text);
  transform: translateY(-50%) scaleX(calc(1 - var(--lyric-progress, 0)));
  transform-origin: right center;
  opacity: 1;
}

.lyric-line span::after {
  content: '';
  position: absolute;
  right: 12px; top: 50%;
  width: 48px; height: 2px;
  background: var(--dl-hover-text);
  transform: translateY(-50%) scaleX(calc(1 - var(--lyric-progress, 0)));
  transform-origin: left center;
  opacity: 1;
}
</style>
