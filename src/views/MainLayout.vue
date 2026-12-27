<template>
  <SplashOverlay :visible="showScreensaver || demoSplashVisible" :theme-class="themeClass" @dismiss="onSplashDismiss" />
  <div class="rc-main-container" :class="[themeClass]">
    <div class="rc-title-bar" :class="{ 'demo-active-bar': demoActive }">
      <h2>{{ demoActive ? 'Rhizome · 演示模式' : 'Rhizome · 音乐播放器' }}</h2>
      <div class="rc-window-controls">
        <button type="button" aria-label="最小化" @click="minimize">─</button>
        <button type="button" :aria-label="isMaximized ? '还原窗口' : '最大化'"
                @click="maximize">{{ isMaximized ? '❐' : '□' }}</button>
        <button type="button" aria-label="关闭窗口" @click="closeWindow">×</button>
      </div>
    </div>

    <div class="rc-content-page">
      <div class="page-scroller">
        <router-view/>
      </div>

      <GlobalPlayer
          :current-song="playerStore.currentSong"
          :is-playing="playerStore.isPlaying"
          :current-time="playerStore.currentTime"
          :duration="playerStore.duration"
          :play-mode="playerStore.playMode"
          :volume="volume"
          :desktop-lyrics-visible="desktopLyricsVisible"
          :desktop-lyrics-locked="desktopLyricsLocked"
          :loop-a="playerStore.loopA"
          :loop-b="playerStore.loopB"
          :ab-loop="playerStore.abLoop"
          @prev="playerStore.prevSong"
          @next="playerStore.nextSong"
          @toggle-play="playerStore.togglePlay"
          @seek="onSeek"
          @toggle-mode="playerStore.toggleMode"
          @open-playlist="openPlaylist = true"
          @go-to-detail="goToSongDetail"
          @update:volume="onVolumeUpdate"
          @toggle-desktop-lyrics="onToggleDesktopLyrics"
          @toggle-lyric-lock="onToggleLyricLock"
          @setABPoint="onSetABPoint"
      />
    </div>

    <SelectModal
        v-model:visible="openPlaylist"
        title="播放队列"
        position="right"
        half-width
        max-height="100vh"
        :items="queueRows"
        :model-value="currentPlaylistSong"
        key-field="queueKey"
        :show-count="true"
        :show-index="true"
        :searchable="true"
        :title-field="'name'"
        :subtitle-field="'singer'"
        :show-footer="true"
        :is-active-fn="isCurrentPlaylistSong"
        @select="onPlaylistSelect"
    >
      <template #item-content="{ item }">
        <div class="queue-track-copy">
          <span class="queue-track-title" :title="item.name">{{ item.name }}</span>
          <span v-if="item.priority || item.singer" class="queue-track-meta">
            <span v-if="item.priority" class="queue-priority">优先播放</span>{{ item.singer }}
          </span>
        </div>
      </template>
      <template #item-extra="{ item }">
        <div class="queue-row-tools">
          <button class="rc-action-btn rc-action-icon rc-global-btn" type="button" aria-label="上移" title="上移" :disabled="item.position === 0"
                  @click.stop="playerStore.editQueue(item.priority, item.position, -1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 14 6-6 6 6"/></svg>
          </button>
          <button class="rc-action-btn rc-action-icon rc-global-btn" type="button" aria-label="下移" title="下移" :disabled="item.last"
                  @click.stop="playerStore.editQueue(item.priority, item.position, 1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 10 6 6 6-6"/></svg>
          </button>
          <button class="rc-action-btn rc-action-icon rc-global-btn" type="button" aria-label="从队列移除" title="移除"
                  @click.stop="playerStore.editQueue(item.priority, item.position)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg>
          </button>
        </div>
      </template>
      <template #footer>
        <button class="rc-action-btn rc-global-btn" type="button" :disabled="!queueRows.length" @click="playerStore.clearQueue">清空队列</button>
        <button class="rc-action-btn rc-global-btn" type="button" :disabled="!playerStore.queueUndo" @click="playerStore.undoQueueEdit">撤销</button>
      </template>
    </SelectModal>
  </div>

  <!-- 演示模式 -->
  <DemoOverlay
    :active="demoActive"
    :masked="demoMasked"
    :caption="demoCaption"
    :caption-visible="demoCaptionVisible"
    :trigger-count="demoTriggerCount"
  />
</template>

<script setup>
import {computed, onMounted, onUnmounted, ref, watch} from 'vue'
import {useRouter, useRoute} from 'vue-router'
import {useGlobalTheme} from '@/composables/useGlobalTheme'
import {usePlayerStore} from '@/stores/playerStore'
import {useLocalMusicStore} from '@/stores/localMusicStore'
import {useShortcuts} from '@/composables/useShortcuts'
import {useActionChain, syncActionChainShortcuts} from '@/composables/useActionChain'
import {useLyricOffset} from '@/composables/useLyricOffset'
import {useDemoMode, useDemoTrigger} from '@/composables/useDemoMode'
import { findTimedLyricIndex } from '@/utils/lyrics'
import { K_VOLUME, K_LYRIC_SIZE, K_LYRIC_ALIGN, K_DESKTOP_LYRICS_VIS, K_DESKTOP_LYRICS_LCK, K_PLAYER_STATE, K_DESKTOP_LYRICS_BG, K_DESKTOP_LYRICS_SNAP } from '@/constants/storage-keys'
import { lyricsSnapDistance } from '../../electron/lib/lyrics-position.mjs'

import GlobalPlayer from '@/components/player/GlobalPlayer.vue'
import SelectModal from '@/components/common/SelectModal.vue'
import DemoOverlay from '@/components/demo/DemoOverlay.vue'
import SplashOverlay from '@/components/splash/SplashOverlay.vue'
import { useIdle } from '@/composables/useIdle'
import { idleTimeoutSec, screensaverEnabled, screensaverSuppressed } from '@/composables/useIdleTimeout'
import { playShortcutSound } from '@/composables/useSound'
import { useAudioDevice } from '@/composables/useAudioDevice'

const router = useRouter()
const route = useRoute()
const { themeClass, theme, appearanceId, toggleTheme, isDark } = useGlobalTheme()
const playerStore = usePlayerStore()
const { offsetSeconds, lyricsFor } = useLyricOffset()
const audioDevice = useAudioDevice()
// 音频设备热插拔：接入新设备自动切换，当前设备断开回退系统默认
const onDeviceChange = () => audioDevice.syncDeviceChange(() => playerStore.audio)
const openPlaylist = ref(false)
const isMaximized = ref(false)

// ========== 演示模式 ==========
const demo = useDemoMode()
const demoActive = computed(() => demo.active.value)
const demoCaption = computed(() => demo.caption.value)
const demoCaptionVisible = computed(() => demo.captionVisible.value)
const demoSplashVisible = computed(() => demo.splashVisible.value)
const demoMasked = computed(() => demo.masked.value)
const demoTriggerCount = computed(() => demo.triggerCount.value)

useDemoTrigger(() => demo.start())

// ========== 屏保 ==========
const showScreensaver = ref(false)
const idleTimeoutMs = computed(() => idleTimeoutSec.value * 1000)
const { resetTimer: resetIdle } = useIdle({
  timeout: idleTimeoutMs,
  onIdle: () => { if (screensaverEnabled.value && !screensaverSuppressed.value) showScreensaver.value = true },
  onActive: () => {}
})
function dismissScreensaver() {
  showScreensaver.value = false
  resetIdle()
}
watch(screensaverEnabled, dismissScreensaver)

// 统一 Splash dismiss 处理（屏保 or Demo 开场/结束）
function onSplashDismiss() {
  if (showScreensaver.value) {
    dismissScreensaver()
  }
  // Demo splash 由 useDemoMode 内部定时器控制 visible，这里不需要额外处理
}

// ========== 桌面歌词状态 ==========
const desktopLyricsVisible = ref(localStorage.getItem(K_DESKTOP_LYRICS_VIS) === 'true')
const desktopLyricsLocked = ref(false)  // 初始值，onMounted 中异步校正

// 演示依赖（须在 desktopLyricsVisible 定义之后）
demo.configure({
  router,
  player: playerStore,
  toggleTheme,
  showLyrics: () => {
    if (desktopLyricsVisible.value) return
    desktopLyricsVisible.value = true
    localStorage.setItem(K_DESKTOP_LYRICS_VIS, 'true')
    window.electron?.showDesktopLyrics?.()
    sendLyricsTiming()
    if (playerStore.isPlaying) startSyncTimer()
  },
  hideLyrics: () => {
    if (!desktopLyricsVisible.value) return
    desktopLyricsVisible.value = false
    localStorage.setItem(K_DESKTOP_LYRICS_VIS, 'false')
    window.electron?.hideDesktopLyrics?.()
    stopSyncTimer()
  },
  lockLyrics: locked => {
    desktopLyricsLocked.value = locked
    localStorage.setItem(K_DESKTOP_LYRICS_LCK, locked.toString())
    window.electron?.setDesktopLyricsLock?.(locked)
  },
})

const volume = ref(1.0)

// 同步 store → 本地 ref（动作链 / IPC 等外部修改 store 后 UI 能响应）
watch(() => playerStore.volume, (val) => { volume.value = val })

const minimize = () => window.electron?.minimize()
const maximize = () => window.electron?.maximize()
const closeWindow = () => {
  playerStore.savePlayerState()
  window.electron?.close()
}

const onSeek = (value) => {
  playerStore.seekTo(value)
}

const onSetABPoint = ({ time }) => {
  if (playerStore.loopA != null && playerStore.loopB != null) {
    // 第三次右键：AB 都已有 → 清除
    playerStore.loopA = undefined
    playerStore.loopB = undefined
    playerStore.abLoop = false
  } else if (playerStore.loopA == null) {
    // 第一次右键：设 A 点
    playerStore.loopA = time
  } else {
    // 第二次右键：设 B 点并开启循环
    playerStore.loopB = time
    playerStore.abLoop = true
    playerStore.seekTo(playerStore.loopA)
  }
}

const onVolumeUpdate = (val) => {
  volume.value = val
  playerStore.setAudioVolume(val)
}

// ========== 桌面歌词：按钮事件 ==========
const onToggleDesktopLyrics = () => {
  desktopLyricsVisible.value = !desktopLyricsVisible.value
  localStorage.setItem(K_DESKTOP_LYRICS_VIS, desktopLyricsVisible.value.toString())
  if (desktopLyricsVisible.value) {
    window.electron?.showDesktopLyrics?.()
    sendLyricsTiming()
    if (playerStore.isPlaying) {
      startSyncTimer()
    }
  } else {
    window.electron?.hideDesktopLyrics?.()
    stopSyncTimer()
  }
}

const onToggleLyricLock = () => {
  desktopLyricsLocked.value = !desktopLyricsLocked.value
  localStorage.setItem(K_DESKTOP_LYRICS_LCK, desktopLyricsLocked.value.toString())
  window.electron?.setDesktopLyricsLock?.(desktopLyricsLocked.value)
}

// ========== 桌面歌词：推送（发送行时间信息，歌词窗口本地插值） ==========
const desktopLines = computed(() => lyricsFor(playerStore.currentSong).filter(line => line.time < 999999))
const desktopOffset = computed(() => offsetSeconds(playerStore.currentSong?.path))
const desktopTime = computed(() => playerStore.currentTime + desktopOffset.value)
const desktopLineIndex = computed(() => findTimedLyricIndex(desktopLines.value, desktopTime.value))

function getCurrentLineInfo() {
  const list = desktopLines.value
  const idx = desktopLineIndex.value
  if (idx < 0) return null
  const line = list[idx]
  const start = line.time
  const end = idx + 1 < list.length ? list[idx + 1].time : (playerStore.duration || start + 5)
  const elapsed = Math.max(0, desktopTime.value - start)
  return { text: line.text || '', start, end, elapsed }
}

function sendLyricsTiming() {
  if (!desktopLyricsVisible.value) return
  const info = getCurrentLineInfo()
  window.electron?.updateDesktopLyrics?.({
    text: info?.text || '',
    lineStartTime: info?.start ?? 0,
    lineEndTime: info?.end ?? 0,
    elapsed: info?.elapsed ?? 0,
    paused: !info || !playerStore.isPlaying,
    themeClass: themeClass.value,
    themeId: appearanceId.value,
    themeColors: {
      background: theme.value.surfaces?.desktopLyrics?.background ?? theme.value.palette?.highlight,
      foreground: theme.value.surfaces?.desktopLyrics?.foreground ?? theme.value.palette?.highlightText,
      border: theme.value.surfaces?.desktopLyrics?.border ?? theme.value.palette?.border,
    },
    fontSize: Number(localStorage.getItem(K_LYRIC_SIZE) || 14),
    align: localStorage.getItem(K_LYRIC_ALIGN) || 'center',
    bgOpacity: Number(localStorage.getItem(K_DESKTOP_LYRICS_BG) || 100) / 100,
  })
}

// 周期性同步定时器（防止时钟漂移）
let syncTimer = null
function startSyncTimer() {
  stopSyncTimer()
  syncTimer = setInterval(() => {
    if (desktopLyricsVisible.value && playerStore.isPlaying) {
      sendLyricsTiming()
    }
  }, 2000)
}
function stopSyncTimer() {
  if (syncTimer) { clearInterval(syncTimer); syncTimer = null }
}

watch([desktopLines, desktopLineIndex, desktopOffset, theme], sendLyricsTiming)
watch(() => playerStore.audio, (audio, _, onCleanup) => {
  audio?.addEventListener('seeked', sendLyricsTiming)
  onCleanup(() => audio?.removeEventListener('seeked', sendLyricsTiming))
})

// 启停控制
watch(() => playerStore.isPlaying, (playing) => {
  if (!desktopLyricsVisible.value) return
  sendLyricsTiming()
  if (playing) startSyncTimer()
  else stopSyncTimer()
})

// 桌面歌词背景透明度变化时立即同步
onMounted(() => window.addEventListener('lyric-settings-changed', sendLyricsTiming))
onUnmounted(() => window.removeEventListener('lyric-settings-changed', sendLyricsTiming))

useShortcuts({
  togglePlay: () => playerStore.togglePlay(),
  prevSong:   () => playerStore.prevSong(),
  nextSong:   () => playerStore.nextSong(),
  volUp:      () => {
    volume.value = Math.min(1, volume.value + 0.05)
    playerStore.setAudioVolume(volume.value)
  },
  volDown:    () => {
    volume.value = Math.max(0, volume.value - 0.05)
    playerStore.setAudioVolume(volume.value)
  },
  toggleDesktopLyrics: () => onToggleDesktopLyrics(),
})

onMounted(() => {
  // 恢复歌词字号
  const savedSize = localStorage.getItem(K_LYRIC_SIZE) || '14'
  document.documentElement.style.setProperty('--lyric-font-size', savedSize + 'px')

  const saved = localStorage.getItem(K_VOLUME)
  if (saved !== null) {
    volume.value = Number(saved)
    playerStore.setAudioVolume(volume.value)
  }

  // 音频设备热插拔：接入新设备自动切换，当前设备断开回退系统默认
  navigator.mediaDevices?.addEventListener?.('devicechange', onDeviceChange)
  audioDevice.syncDeviceChange(() => playerStore.audio)

  // 拖拽文件/文件夹导入

  // 窗口最大化状态同步
  if (window.electron?.onWindowMaximized) {
    window.electron.onWindowMaximized((state) => { isMaximized.value = state })
  }

  // 恢复桌面歌词状态 —— 等 splash 结束后再显示
  window.electron?.setDesktopLyricsSnapDistance?.(lyricsSnapDistance(localStorage.getItem(K_DESKTOP_LYRICS_SNAP)))
  const restoreDesktopLyrics = () => {
    if (!desktopLyricsVisible.value) {
      window.electron?.hideDesktopLyrics?.()
      return
    }
    window.electron?.showDesktopLyrics?.()
    if (desktopLyricsLocked.value) {
      window.electron?.setDesktopLyricsLock?.(true)
    }
    sendLyricsTiming()
    if (playerStore.isPlaying) startSyncTimer()
  }
  // 从文件同步锁定状态（优先级高于 localStorage）
  const storedLock = localStorage.getItem(K_DESKTOP_LYRICS_LCK)
  const legacyLock = storedLock === null ? undefined : storedLock === 'true'
  Promise.resolve(window.electron?.getDesktopLyricsLock?.(legacyLock)).then(locked => {
    if (locked !== null && locked !== undefined) {
      desktopLyricsLocked.value = !!locked
      localStorage.setItem(K_DESKTOP_LYRICS_LCK, String(!!locked))
    } else {
      // IPC 不可用时回退 localStorage
      desktopLyricsLocked.value = localStorage.getItem(K_DESKTOP_LYRICS_LCK) === 'true'
    }
  }).catch(error => {
    console.warn('[lyrics] 无法读取歌词锁定状态', error)
    desktopLyricsLocked.value = legacyLock === true
  }).finally(() => {
    // 无论是否读到文件，都要继续恢复流程
    const splash = document.getElementById('rhizome-splash')
    if (!splash || splash.classList.contains('hidden')) {
      restoreDesktopLyrics()
    } else {
      window.addEventListener('splash-done', restoreDesktopLyrics, { once: true })
    }
  })

  // 恢复上次播放状态
  if (localStorage.getItem(K_PLAYER_STATE) && !playerStore.currentSong) {
    const localStore = useLocalMusicStore()
    const restoreSong = () => {
      try {
        const state = JSON.parse(localStorage.getItem(K_PLAYER_STATE))
        if (!state || playerStore.currentSong) return
        const song = localStore.songList.find(s => s.path === state.songPath)
        // 恢复歌单和播放模式
        const byPath = new Map(localStore.songList.filter(item => item.exists !== false).map(item => [item.path, item]))
        const list = Array.isArray(state.playlistPaths)
          ? state.playlistPaths.map(path => byPath.get(path)).filter(Boolean) : []
        playerStore.setPlayList(Array.isArray(state.playlistPaths) ? list : [...byPath.values()])
        if (state.playMode) playerStore.setPlayMode(state.playMode)
        playerStore.setAudioVolume(state.volume ?? 1)
        playerStore.restoreQueue(Array.isArray(state.nextPaths) ? state.nextPaths.map(path => byPath.get(path)).filter(Boolean) : [],
          state.queueAnchorPath)
        if (song && song.exists !== false) {
          playerStore.playGlobalSong(song, { autoplay: false, startAt: state.currentTime, keepQueueAnchor: true, index: state.queueIndex })
        }
      } catch {}
    }
    if (localStore.loaded) restoreSong()
    else {
      const unwatch = watch(() => localStore.loaded, (v) => { if (v) { restoreSong(); unwatch() } })
    }
  }
})

const { execute: acExec, chains: acList } = useActionChain()
let removeActionChainListener
onMounted(() => {
  removeActionChainListener = window.electron?.onActionChainExecute?.(id => {
    const chain = acList.value.find(item => item.id === id)
    if (chain) { playShortcutSound(); acExec(chain) }
  })
  void syncActionChainShortcuts()
})

onUnmounted(() => {
  removeActionChainListener?.()
  stopSyncTimer()
  navigator.mediaDevices?.removeEventListener?.('devicechange', onDeviceChange)
})

watch(volume, (val) => {
  localStorage.setItem(K_VOLUME, val.toString())
})

const currentPlaylistSong = computed(() => playerStore.currentSong)
const queueRows = computed(() => [
  ...playerStore.nextQueue.map((track, position, queue) => ({
    ...track, track, position, priority: true, last: position === queue.length - 1, queueKey: `next-${position}-${track.path}`,
  })),
  ...playerStore.playList.map((track, position, queue) => ({
    ...track, track, position, priority: false, last: position === queue.length - 1, queueKey: `list-${position}-${track.path}`,
  })),
])
const showQueue = () => { openPlaylist.value = true }
onMounted(() => window.addEventListener('open-play-queue', showQueue))
onUnmounted(() => window.removeEventListener('open-play-queue', showQueue))

const isCurrentPlaylistSong = (item, selectedValue) => {
  if (!selectedValue) return false
  if (item.id && selectedValue.id) return item.id === selectedValue.id
  return item.path === selectedValue.path
}

const onPlaylistSelect = (song) => {
  if (song.priority) playerStore.playQueuedTrack(song.position)
  else playerStore.playSongInList(song.track, song.position)
}

const goToSongDetail = () => {
  if (!playerStore.currentSong) return
  if (route.path === '/player/detail') router.back()
  else router.push('/player/detail')
}
</script>

<style scoped>
.queue-track-copy { display: grid; align-content: center; gap: 2px; min-width: 0; }
.queue-track-title, .queue-track-meta { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.queue-track-title { font-size: 12px; line-height: 1.4; }
.queue-track-meta { font-size: 10px; line-height: 1.4; opacity: .72; }
.queue-priority { padding-inline-end: 6px; margin-inline-end: 6px; border-inline-end: 1px solid currentColor; }
.queue-row-tools { display: flex; gap: 3px; }
.queue-row-tools .rc-action-icon { inline-size: 24px; block-size: 24px; min-block-size: 24px; }
.queue-row-tools svg { inline-size: 13px; block-size: 13px; }
.rc-main-container {
  width: 100vw;
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--bg-primary);
  color: var(--text-primary);
}

.rc-title-bar {
  position: relative;
  height: 32px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 13px;
  -webkit-app-region: drag;
  background: var(--bg-primary);
  border-bottom: 2px solid var(--border-color);
}

.rc-title-bar h2 {
  margin: 0;
  font-size: 13px;
}

.theme-endfield-light .rc-title-bar,
.theme-endfield-dark .rc-title-bar {
  background: #161616;
  border-bottom: 2px solid #161616;
  color: #ededed;
}

.theme-endfield-light .rc-title-bar::before,
.theme-endfield-dark .rc-title-bar::before {
  content: '';
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  height: 4px;
  background: var(--ef-strip);
  pointer-events: none;
}

.theme-endfield-light .rc-title-bar h2,
.theme-endfield-dark .rc-title-bar h2 {
  letter-spacing: 0.14em;
  text-transform: uppercase;
}

.theme-endfield-light .rc-title-bar h2::before,
.theme-endfield-dark .rc-title-bar h2::before {
  content: '// ';
  color: var(--ef-signal);
  font-family: "Cascadia Mono", "Consolas", monospace;
  letter-spacing: 0;
}

.rc-window-controls {
  position: absolute;
  right: 0;
  top: 0;
  display: flex;
  height: 32px;
  -webkit-app-region: no-drag;
}

.rc-title-bar .rc-window-controls > button {
  all: unset;
  width: 32px;
  height: 100%;
  color: inherit;
  background-color: transparent;
  -webkit-app-region: no-drag;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  transition: background-color var(--motion-duration-fast) var(--motion-easing-standard),
              color var(--motion-duration-fast) var(--motion-easing-standard);
}

.rc-title-bar .rc-window-controls > button:is(:hover, :focus-visible) {
  background-color: var(--skin-highlight, var(--btn-hover-bg));
  color: var(--skin-highlight-ink, var(--btn-hover-text));
}

@media (prefers-reduced-motion: reduce) {
  .rc-title-bar .rc-window-controls > button { transition: none; }
}

.rc-content-page {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.page-scroller {
  flex: 1;
  overflow-y: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.page-scroller::-webkit-scrollbar {
  display: none;
}

/* ════════════════════════ Demo Overlay ════════════════════════ */
.demo-overlay {
  position: fixed; inset: 0; z-index: 99980;
  pointer-events: none;
}

/* ── 暗角遮罩 ── */
.demo-vignette {
  position: absolute; inset: 0;
  background: radial-gradient(ellipse at center, transparent 55%, rgba(0,0,0,0.18) 100%);
  animation: vignette-in 0.6s var(--motion-easing-standard);
  transition: background 0.5s var(--motion-easing-standard);
}
/* outro 蒙版：深色半透明，遮挡后方内容 */
.demo-outro-vignette {
  background: rgba(0,0,0,0.55);
}
@keyframes vignette-in {
  from { opacity: 0; }
  to   { opacity: 1; }
}

/* 标题栏 demo 标识 */
.rc-title-bar.demo-active-bar {
  background: color-mix(in srgb, var(--border-color) 8%, var(--bg-primary));
  transition: background 0.4s var(--motion-easing-standard);
}
.rc-title-bar.demo-active-bar h2 {
  letter-spacing: 1px;
}

/* ── 字幕 ── */
.demo-caption-box {
  position: absolute; top: 46%; left: 50%; transform: translate(-50%, -50%);
  text-align: center; pointer-events: none;
  will-change: transform, opacity, filter;
}

.demo-caption-main {
  font-size: 52px; font-weight: 700; letter-spacing: 7px;
  color: var(--text-primary);
  text-shadow:
    0 0 60px var(--c40, rgba(255,255,255,0.12)),
    0 0 120px var(--c20, rgba(255,255,255,0.05));
}

.demo-caption-sub {
  margin-top: 14px; font-size: 22px; opacity: 0.55; letter-spacing: 4px;
  color: var(--text-primary);
}

/* 字幕过渡：缩放 + 模糊 + 淡入 */
.demo-cap-enter-active {
  transition: opacity 0.4s var(--motion-easing-standard),
              transform 0.45s var(--motion-easing-enter),
              filter 0.4s var(--motion-easing-standard);
}
.demo-cap-leave-active {
  transition: opacity 0.35s var(--motion-easing-standard),
              transform 0.3s var(--motion-easing-leave),
              filter 0.3s var(--motion-easing-standard);
}
.demo-cap-enter-from {
  opacity: 0;
  transform: translate(-50%, -50%) scale(0.92);
  filter: blur(6px);
}
.demo-cap-leave-to {
  opacity: 0;
  transform: translate(-50%, -50%) scale(1.04);
  filter: blur(3px);
}

/* ── 5连击提示 ── */
.demo-click-hint {
  position: absolute; bottom: 60px; left: 50%; transform: translateX(-50%);
  font-size: 13px; letter-spacing: 2px; color: var(--text-primary);
  opacity: 0.6; padding: 6px 16px;
  border: 1px solid var(--c25, var(--border-color));
  background: var(--bg-secondary);
  animation: hint-pop 0.3s var(--motion-easing-spring);
}
@keyframes hint-pop {
  from { opacity: 0; transform: translateX(-50%) translateY(6px) scale(0.95); }
  to   { opacity: 0.6; transform: translateX(-50%) translateY(0) scale(1); }
}

</style>
