<template>
  <div id="app-main" :class="{ revealed: appReady }">
    <router-view />
  </div>
</template>

<script setup>
import { useLocalMusicStore } from '@/stores/localMusicStore'
import { usePlayerStore } from '@/stores/playerStore'
import { ref, onMounted, onUnmounted, watch } from "vue";
import { isAutoReportEnabled, queueAutomaticReports } from '@/composables/useReportGenerator'
import { checkAndGenerateAuto, isWeeklyEnabled } from '@/composables/useWeeklyPlaylists'
import { initGlobalUiSound, playCursorSound, preloadSfx, CLICKABLE_SELECTOR } from '@/composables/useSound'
import { getReportRangeStart } from '@/utils/report'
import { flushListeningTime } from '@/utils/listening-time'
import { usePerfLogger } from '@/composables/usePerfLogger'

const appReady = ref(false)

// 诊断用性能采样：longtask + FPS，输出经 renderer console → main 落盘
usePerfLogger('app')
const playerStore = usePlayerStore()
let localStoreRef = null
let reportTimer = null
let stopPrepareQuit
let reportQuitting = false
let playlistTimer
let playlistUpdateTimer

function updateAutoPlaylists() {
  if (reportQuitting || !localStoreRef?.loaded || localStoreRef.loading) return
  checkAndGenerateAuto(localStoreRef.songList)
}

// 跨日和每小时都会复查遗漏报告。
let lastReportDay = getReportRangeStart('daily')
let lastReportHour = Math.floor(Date.now() / 3600000)
function checkAutoReports() {
  const now = new Date()
  const day = getReportRangeStart('daily', now)
  const hour = Math.floor(now.getTime() / 3600000)
  const crossedDay = day !== lastReportDay
  const crossedHour = hour !== lastReportHour
  lastReportDay = day
  lastReportHour = hour
  if (reportQuitting || !isAutoReportEnabled() || (!crossedDay && !crossedHour)) return
  void queueAutomaticReports(localStoreRef?.songList)
}

// 光标悬停音效：未播放状态下，光标经过可交互元素播放 ui_cursor_29.wav（进入新元素即触发，不去重）
let lastHoverEl = null
function initCursorSound() {
  document.addEventListener('mouseover', (e) => {
    if (playerStore.isPlaying) return
    const el = e.target instanceof Element ? e.target.closest(CLICKABLE_SELECTOR) : null
    if (el && el !== lastHoverEl) {
      lastHoverEl = el
      playCursorSound()
    } else if (!el) {
      lastHoverEl = null
    }
  })
}

// 启动动画退场：必须在 onMounted 里「任何 await 之前」同步调用。
// #app-main 初始 opacity:0，只有 appReady=true 才可见；若退场逻辑被 await 阻塞
// （例如启动时曲库还在加载），splash 动画播完后
// 就是一个长时间的全黑窗口。
function startSplashExit() {
  const splash = document.getElementById('rhizome-splash')
  if (!splash) {
    // 无 splash（二次进入等场景），直接显示
    appReady.value = true
    window.dispatchEvent(new CustomEvent('splash-done'))
    return
  }
  const elapsed = performance.now()
  const minShow = 1650
  const delay = Math.max(0, minShow - elapsed)
  setTimeout(() => {
    // 开始倒放
    splash.classList.add('reversing')
    // 倒放 ~0.7s 后隐藏并显示主界面
    setTimeout(() => {
      splash.classList.add('hidden')
      appReady.value = true
      window.dispatchEvent(new CustomEvent('splash-done'))
    }, 750)
  }, delay)
}

onMounted(() => {
  const T0 = performance.now()
  const el = () => Math.round(performance.now() - T0)
  const localStore = useLocalMusicStore()
  localStoreRef = localStore
  watch([() => localStore.loaded, () => localStore.loading, () => localStore.songList,
    () => localStore.songList.length, () => playerStore.playHistoryRevision], () => {
    clearTimeout(playlistUpdateTimer)
    if (isWeeklyEnabled()) playlistUpdateTimer = window.setTimeout(updateAutoPlaylists, 250)
  }, { immediate: true })
  playlistTimer = window.setInterval(updateAutoPlaylists, 30 * 60 * 1000)
  stopPrepareQuit = window.electron?.onPrepareQuit?.(async () => {
    reportQuitting = true
    flushListeningTime()
    if (reportTimer !== null) window.clearInterval(reportTimer)
    try {
      await queueAutomaticReports(localStore.songList, { finalPass: true })
    } finally {
      window.electron?.sendQuitReady?.()
    }
  })
  let shellMs
  watch(appReady, ready => {
    if (ready) shellMs = Math.round(performance.now())
  }, { flush: 'post' })
  watch(() => appReady.value && localStore.loaded, ready => {
    if (!ready) return
    requestAnimationFrame(() => requestAnimationFrame(() => {
      window.electron?.reportLibraryVisible?.({
        shellMs,
        libraryMs: Math.round(performance.now()),
      })
    }))
  }, { flush: 'post', once: true })

  // ⚠️ 先启动 splash 退场，再跑（可能很慢的）数据初始化
  startSplashExit()

  console.log('[timing] mount start @0ms')
  initApp(localStore, el)
})

// 数据初始化（异步；不得阻塞 splash 退场）
async function initApp(localStore, el) {
  await localStore.initFromStorage()
  console.log(`[timing] initFromStorage done @${el()}ms loaded=${localStore.loaded} songs=${localStore.songList.length}`)

  // 全局 UI 音效：点击任意可交互元素播放通用音效
  initGlobalUiSound()
  // 预加载常用音效（Web Audio）
  preloadSfx()
  // 光标悬停音效（未播放状态）
  initCursorSound()

  // 报告：启动补遗漏 + 生成当前周期
  if (!reportQuitting) {
    void queueAutomaticReports(localStore.songList)
    reportTimer = window.setInterval(checkAutoReports, 60 * 1000)
  }

  // 隐藏启动动画（见 startSplashExit：已在 onMounted 同步段启动，此处不再处理）
}

onUnmounted(() => {
  if (reportTimer !== null) window.clearInterval(reportTimer)
  window.clearInterval(playlistTimer)
  window.clearTimeout(playlistUpdateTimer)
  stopPrepareQuit?.()
})
</script>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

html, body, #app {
  width: 100vw;
  height: 100vh;
  overflow: hidden;
  background-color: #121212;
  color: #fff;
  font-family: "Microsoft YaHei", sans-serif;
}
/* 统一全局：Element 弹窗样式 → 直角黑白硬朗风格 */
.rc-modal {
  border-radius: 0 !important;
  border: 2px solid var(--border-color) !important;
  backdrop-filter: blur(10px) saturate(1.2) !important;
  -webkit-backdrop-filter: blur(10px) saturate(1.2) !important;
  color: var(--text-primary) !important;
}

/* 弹窗标题 */
.rc-modal .el-message-box__header {
  border-bottom: 2px solid var(--border-color) !important;
  color: var(--text-primary) !important;
}
.rc-modal .el-message-box__title {
  color: var(--text-primary) !important;
  font-weight: 700 !important;
}

/* 弹窗内容 */
.rc-modal .el-message-box__content {
  color: var(--text-primary) !important;
}

/* 按钮区域 */
.rc-modal .el-message-box__btns {
  display: flex;
  gap: 8px;
}

/* 按钮全部直角 + 粗边框 */
.rc-modal .el-button {
  border-radius: 0 !important;
  border: 2px solid var(--border-color) !important;
  font-weight: 600 !important;
  transition: all var(--motion-duration-normal) !important;
}

/* 确认按钮 */
.rc-modal .el-button--primary {
  background: var(--border-color) !important;
  color: var(--bg-primary) !important;
}

/* 取消按钮 */
.rc-modal .el-button:not(.el-button--primary) {
  background: transparent !important;
  color: var(--text-primary) !important;
}

/* 按钮 hover 动效 */
.rc-modal .el-button:hover {
  background: var(--btn-hover-bg) !important;
  color: var(--btn-hover-text) !important;
}

* {
  scrollbar-width: none; /* Firefox */
  -ms-overflow-style: none; /* IE */
}
*::-webkit-scrollbar {
  display: none !important; /* Chrome / Edge / Safari */
}

/* 主界面：splash 结束后与入场动效同步淡入 */
#app-main {
  opacity: 0;
  transition: opacity var(--motion-duration-slower) var(--motion-easing-ease);
}
#app-main.revealed {
  opacity: 1;
}

/* 播放次数档位竖条（各歌曲列表 song-item 左侧） */
.pc-bar {
  position: absolute;
  left: 0;
  top: 0;
  bottom: 0;
  width: 3px;
  pointer-events: none;
  z-index: 1;
}
</style>
