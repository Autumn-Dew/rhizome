<template>
  <div class="rc-player-container" :class="[themeClass]">
    <div class="rc-sub-sidebar">
      <div class="rc-sub-func-group">
        <button
            v-for="item in playerSubFuncList"
            :key="item.key"
            class="rc-sub-func-btn"
            :class="{ active: activeSubFunc === item.key }"
            @click="switchSubFunc(item.key)"
        >
          <svg class="rc-sub-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path :d="item.iconPath" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </button>
      </div>

      <div class="rc-sub-bottom-group">
        <div class="rc-sub-divider-wrapper">
          <div class="rc-sub-divider"></div>
        </div>
        <button class="rc-sub-func-btn" @click="toggleTheme">
          <svg class="rc-sub-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path :d="themeIcon" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <button class="rc-sub-func-btn" :class="{ active: isSettingsActive }" @click="goSettings" data-demo-trigger>
          <svg class="rc-sub-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z" stroke-width="2"/>
            <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" stroke-width="2"/>
          </svg>
        </button>
      </div>
    </div>

    <div ref="playerContent" class="rc-player-content">
      <router-view v-slot="{ Component }">
        <keep-alive :include="['LocalMusic']">
          <component :is="Component" />
        </keep-alive>
      </router-view>
    </div>

    <Teleport to="body">
      <div v-if="entrance" :key="entrance.id" class="route-entrance"
           :class="'route-entrance--' + entrance.style" :style="entrance.bounds"
           aria-hidden="true">
        <PageEntranceArtwork :theme="entrance.style" :regions="entrance.regions"
                             :data-entrance-id="entrance.id" @animationend.self="finishEntrance" />
      </div>
    </Teleport>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { themeArtworkStyle, themePageDuration } from '@/constants/themes'
import PageEntranceArtwork from '@/components/player/PageEntranceArtwork.vue'

const router = useRouter()
const route = useRoute()
const { themeClass, themeId, isDark, toggleTheme } = useGlobalTheme()
const playerContent = ref(null)
const entrance = ref(null)
let entranceId = 0
let entranceTimer

const entranceTargets = [
  '.local-header, .playlist-header, .history-header, .stats-header, .diary-header, .tl-header, .detail-header, .sp-header',
  '.local-toolbar, .playlist-toolbar, .history-toolbar, .diary-toolbar, .tl-toolbar, .detail-toolbar, .sp-tabs, .player-controls',
  '.song-list, .playlist-list, .view-grid, .diary-cards, .sp-panel-card, .lyrics-frame',
]

function mapEntranceRegions(content, bounds) {
  const clamp = (value, limit) => Math.round(Math.min(limit, Math.max(0, value)))
  return entranceTargets.flatMap(selector => {
    const rect = content.querySelector(selector)?.getBoundingClientRect()
    if (!rect) return []
    const x = clamp((rect.left - bounds.left) / bounds.width * 1000, 1000)
    const y = clamp((rect.top - bounds.top) / bounds.height * 600, 600)
    const right = clamp((rect.right - bounds.left) / bounds.width * 1000, 1000)
    const bottom = clamp((rect.bottom - bounds.top) / bounds.height * 600, 600)
    if (right - x < 20 || bottom - y < 8) return []
    const middle = Math.round((y + bottom) / 2)
    return [{
      x, y: middle,
      frame: `M${x} ${y + 6}V${y}H${right}V${bottom}H${x}V${bottom - 6}`,
      link: `M${x} ${middle}H${Math.round((x + 500) / 2)}L500 300`,
    }]
  })
}

function playEntrance() {
  const content = playerContent.value
  if (!content || !document.getElementById('app-main')?.classList.contains('revealed') ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const bounds = content.getBoundingClientRect()
  const { left, top, width, height } = bounds
  if (!width || !height) return
  cancelEntrance()
  const style = themeArtworkStyle(themeId.value, 'page')
  const duration = themePageDuration(themeId.value)
  entrance.value = {
    id: ++entranceId,
    style,
    regions: style === 'ornate' ? [] : mapEntranceRegions(content, bounds),
    bounds: { left: left + 'px', top: top + 'px', width: width + 'px', height: height + 'px', '--entrance-time': duration + 'ms' },
  }
  entranceTimer = setTimeout(cancelEntrance, duration + 32)
}

function finishEntrance(event) {
  if (entrance.value?.id === Number(event.currentTarget.dataset.entranceId)) {
    cancelEntrance()
  }
}

function cancelEntrance() {
  clearTimeout(entranceTimer)
  entrance.value = null
}

function onSplashDone() {
  requestAnimationFrame(playEntrance)
}

watch(() => route.path, playEntrance, { flush: 'post' })
onMounted(() => {
  window.addEventListener('splash-done', onSplashDone)
  window.addEventListener('resize', cancelEntrance)
  playEntrance()
})
onUnmounted(() => {
  cancelEntrance()
  window.removeEventListener('splash-done', onSplashDone)
  window.removeEventListener('resize', cancelEntrance)
})

const isSettingsActive = computed(() => route.path === '/player/settings')

function goSettings() {
  router.push('/player/settings')
}

const themeIcon = 'M12 3v1 M12 20v1 M3 12h1 M20 12h1 M5.64 5.64l.7.7 M17.66 17.66l.7.7 M5.64 18.36l.7-.7 M17.66 6.34l.7-.7 M12 7a5 5 0 1 0 5 5'

const playerSubFuncList = [
  {
    key: 'local',
    label: '本地音乐',
    iconPath: 'M12 3v18M8 7v10M16 7v10M4 11v2M20 11v2',
    path: '/player/local',
  },
  {
    key: 'playlist',
    label: '我的歌单',
    iconPath: 'M4 4h16v16H4V4z M8 8h8M8 12h6M8 16h4',
    path: '/player/playlist',
  },
  {
    key: 'history',
    label: '播放历史',
    iconPath: 'M12 8v4l3 3M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z',
    path: '/player/history',
  },
  {
    key: 'stats',
    label: '听歌统计',
    iconPath: 'M3 3v16a2 2 0 0 0 2 2h16M7 14l3-3 3 3 4-4',
    path: '/player/stats',
  },
]

const activeSubFunc = ref('local')

const updateActiveFromRoute = () => {
  const path = route.path
  if (path === '/player/settings') { activeSubFunc.value = ''; return }
  if (path.startsWith('/player/playlist-detail/') || path.startsWith('/player/detail')) return

  const currentItem = playerSubFuncList.find(
      item => path === item.path || path.startsWith(item.path + '/')
  )
  activeSubFunc.value = currentItem ? currentItem.key : 'local'
}

const switchSubFunc = (key) => {
  const item = playerSubFuncList.find(i => i.key === key)
  if (!item) return
  activeSubFunc.value = key
  router.push(item.path)
}

onMounted(updateActiveFromRoute)
watch(() => route.path, updateActiveFromRoute)
</script>

<style scoped>
.rc-player-container {
  width: 100%;
  height: 100%;
  display: flex;
  min-height: 0;
  background: var(--bg-primary);
}

.rc-sub-sidebar {
  width: 60px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: space-between;
  padding: 12px 0;
  background: var(--bg-sidebar);
  border-right: 2px solid var(--border-color);
  flex-shrink: 0;
}

.rc-sub-func-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
}

.rc-sub-bottom-group {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  width: 100%;
  padding-bottom: 12px;
}

.rc-sub-divider-wrapper {
  width: 70%;
  display: flex;
  justify-content: center;
  margin: 4px 0;
}

.rc-sub-divider {
  width: 80%;
  height: 2px;
  background: var(--border-color);
}

.rc-sub-func-btn {
  width: 40px;
  height: 40px;
  border: 2px solid var(--border-color);
  background: var(--bg-secondary);
  color: var(--text-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  transition: var(--motion-btn-hover) var(--motion-easing-ease);
  cursor: pointer;
  border-radius: 0;
  flex-shrink: 0;
}

.rc-sub-func-btn:hover,
.rc-sub-func-btn.active {
  background: var(--btn-hover-bg);
  color: var(--btn-hover-text);
}

.rc-sub-icon {
  width: 20px;
  height: 20px;
  stroke: currentColor;
  fill: none;
}

html[data-theme^="endfield-"] .rc-sub-func-btn {
  background-image: linear-gradient(90deg, var(--btn-hover-bg), var(--btn-hover-bg));
  background-position: left center;
  background-repeat: no-repeat;
  background-size: 0 100%;
}

html[data-theme^="endfield-"] .rc-sub-func-btn:hover,
html[data-theme^="endfield-"] .rc-sub-func-btn.active {
  background-size: 100% 100%;
}


.rc-player-content {
  flex: 1;
  overflow: auto;
  scrollbar-width: none;
  -ms-overflow-style: none;
}

.rc-player-content::-webkit-scrollbar {
  display: none;
}

.route-entrance {
  position: fixed;
  z-index: 20;
  overflow: hidden;
  contain: strict;
  pointer-events: none;
}
@media (prefers-reduced-motion: reduce) {
  .route-entrance { visibility: hidden; }
}

/* ── Ornate：侧边栏功能按钮——四边 currentColor 延展（hover 反色沿用 classic） ── */
html[data-theme^="ornate-"] .rc-sub-func-btn::before {
  content: '';
  position: absolute; inset: 1px;
  pointer-events: none;
  background:
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat,
    linear-gradient(currentColor, currentColor) left top no-repeat,
    linear-gradient(currentColor, currentColor) left bottom no-repeat,
    linear-gradient(currentColor, currentColor) right top no-repeat,
    linear-gradient(currentColor, currentColor) right bottom no-repeat;
  background-size: 0 2px, 0 2px, 0 2px, 0 2px, 2px 0, 2px 0, 2px 0, 2px 0;
  transition: background-size var(--motion-time-interaction) var(--motion-easing-standard);
}
html[data-theme^="ornate-"] .rc-sub-func-btn:hover::before {
  background-size: 45% 2px, 45% 2px, 45% 2px, 45% 2px, 2px 45%, 2px 45%, 2px 45%, 2px 45%;
}
</style>
