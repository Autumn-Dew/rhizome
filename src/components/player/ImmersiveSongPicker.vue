<template>
  <dialog ref="dialog" class="song-picker" :class="{ 'song-picker--leaving': leaving }" aria-label="沉浸选曲"
          @cancel.prevent="queueTarget ? closeQueueActions() : leave()" @wheel.prevent="onWheel">
    <div ref="wall" class="cover-wall" :style="wallStyle" role="group" tabindex="0"
         aria-label="用滚轮或方向键选曲，回车播放，点击正在播放的歌曲返回沉浸页"
         @keydown="onWallKey">
      <div v-for="lane in lanes" :key="lane.offset" class="wall-lane"
           :style="{ '--lane-entry': `${lane.direction * 18}px`, '--lane-delay': `${Math.min(60, Math.max(0, lane.offset) * 24)}ms` }">
        <div class="wall-lane__tiles" :data-direction="lane.direction">
          <button v-for="track in lane.tracks" :key="track.path" type="button" class="wall-tile"
                  :class="{
                    'wall-tile--artwork': track.coverUrl,
                    'wall-tile--selected': track.path === selected?.path,
                    'wall-tile--current': track.path === current?.path,
                  }"
                  :aria-current="track.path === current?.path ? 'true' : undefined"
                  :title="track.name"
                  @contextmenu.prevent="showQueueActions(track, $event)"
                  @click="activate(track, $event.currentTarget)">
            <img v-if="track.coverUrl" :key="track.coverUrl" class="wall-tile__artwork"
                 :src="track.coverUrl" alt="" decoding="async"
                 @vue:mounted="revealWarmedArtwork($event.el, track.coverUrl)" @load="revealArtwork">
            <span class="tile-placeholder" aria-hidden="true">♪</span>
            <span class="tile-copy">
              <span v-if="track.path === current?.path" class="tile-status">{{ player.isPlaying ? '正在播放' : '当前歌曲' }}</span>
              <strong>{{ track.name || '未知歌曲' }}</strong>
              <span class="tile-artist">{{ track.singer || '未知歌手' }}</span>
            </span>
            <span v-if="track.path === selected?.path && track.path === current?.path && activeLyric" class="current-lyrics">
              <span>{{ activeLyric }}</span>
              <span v-if="nextLyric">{{ nextLyric }}</span>
            </span>
            <progress v-if="track.path === current?.path" :value="player.currentTime || 0"
                      :max="player.duration || 1" aria-label="播放进度"></progress>
          </button>
        </div>
      </div>
      <span class="picker-announcement" aria-live="polite">{{ selected?.name }}</span>
    </div>
    <TrackActions v-if="queueTarget" class="picker-queue-actions" :style="queueAnchor"
                  :song="queueTarget" :current="queueTarget.path === current?.path"
                  @queue="enqueueTarget" @close="closeQueueActions" @wheel.stop />
    <ThemeFlow :key="leaving ? 'leaving' : 'entering'" class="picker-flow" :reverse="leaving" />
    <img v-if="flight" ref="flightImage" class="picker-flight" :src="flight.url" :style="flight.startStyle" alt="">
  </dialog>
</template>

<script setup>
import { computed, nextTick, onMounted, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { usePlayerStore } from '@/stores/playerStore'
import { useLocalMusicStore } from '@/stores/localMusicStore'
import ThemeFlow from './ThemeFlow.vue'
import TrackActions from '@/components/common/TrackActions.vue'
import { buildPickerLayout } from '@/utils/picker-lanes'

const props = defineProps({
  activeLyric: { type: String, default: '' },
  nextLyric: { type: String, default: '' },
  coverTarget: { type: Object, default: null },
})
const emit = defineEmits(['dismiss', 'transfer'])
const player = usePlayerStore()
const library = useLocalMusicStore()
const dialog = ref(null)
const wall = ref(null)
const leaving = ref(false)
const flight = shallowRef(null)
const flightImage = ref(null)
const current = computed(() => player.currentSong)
const queueTarget = ref(null)
const queueAnchor = ref({})
let queueTrigger

function showQueueActions(track, event) {
  queueTrigger = event.currentTarget
  const tile = queueTrigger.getBoundingClientRect()
  const x = event.clientX || tile.left + tile.width / 2
  const y = event.clientY || tile.top + tile.height / 2
  queueAnchor.value = {
    left: `${Math.max(12, Math.min(x, window.innerWidth - 272))}px`,
    top: `${Math.max(12, Math.min(y, window.innerHeight - 164))}px`,
  }
  queueTarget.value = track
}

function closeQueueActions() {
  queueTarget.value = null
  queueTrigger?.focus({ preventScroll: true })
}

function enqueueTarget(next) {
  player.queueTrack(queueTarget.value, next)
  closeQueueActions()
}
const useQueue = player.playList.some(track => track.path && track.path !== current.value?.path && track.exists !== false)
const selectedPath = ref(current.value?.path)
const viewport = shallowRef({ width: 0, height: 0 })
let observer
const pixelsPerTrack = 100
let scrollAmount = 0
let pendingWheelSteps = 0
let wheelFrame = null
let laneAnimations = []
let leaveTimer
let preloadTimer
let flightAnimation
const warmedArtwork = new Map()
const preloadLimit = 8
let preloadDirection = 1
let forwardPreload = 5
const handoffDuration = 245
const leaveDuration = 185
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

const availableTracks = computed(() => {
  const list = useQueue ? player.playList : library.songList
  const paths = new Set()
  return list.filter(track => {
    if (!track.path || track.exists === false || paths.has(track.path)) return false
    paths.add(track.path)
    return true
  })
})

const tracks = computed(() => {
  const list = availableTracks.value
  if (!current.value || list.some(track => track.path === current.value.path)) return list
  return [current.value, ...list]
})
const selectedIndex = computed(() => Math.max(0, tracks.value.findIndex(track => track.path === selectedPath.value)))
const selected = computed(() => tracks.value[selectedIndex.value])

const layout = computed(() => buildPickerLayout(tracks.value, selectedIndex.value, viewport.value.width, viewport.value.height))
const lanes = computed(() => layout.value.lanes)
const wallStyle = computed(() => ({
  '--tile-size': `${layout.value.tileSize}px`,
  gridTemplateRows: lanes.value.length ? `repeat(${lanes.value.length}, var(--tile-size))` : '',
}))

async function revealArtwork(event) {
  const image = event.currentTarget
  try {
    await image.decode()
    if (image.isConnected) image.classList.add('is-ready')
  } catch {
    // A missing or invalid cover leaves the themed placeholder visible.
  }
}

function revealWarmedArtwork(image, url) {
  if (warmedArtwork.get(url)?.ready && image.complete && image.naturalWidth) image.classList.add('is-ready')
}

function preloadNearbyArtwork() {
  preloadTimer = undefined
  const list = tracks.value
  const visibleTracks = lanes.value.flatMap(lane => lane.tracks)
  const visible = new Set(visibleTracks.map(track => track.coverUrl))
  const next = new Set()
  const maxDistance = Math.min(Math.floor(list.length / 2), Math.ceil(visibleTracks.length / 2) + preloadLimit)
  for (const [direction, count] of [[preloadDirection, forwardPreload], [-preloadDirection, preloadLimit]]) {
    for (let distance = 1; distance <= maxDistance && next.size < count; distance++) {
      const url = list[(selectedIndex.value + distance * direction + list.length) % list.length]?.coverUrl
      if (url && !visible.has(url)) next.add(url)
    }
  }
  for (const [url, entry] of warmedArtwork) {
    if (next.has(url) || visible.has(url)) continue
    entry.image.removeAttribute('src')
    warmedArtwork.delete(url)
  }
  for (const url of next) {
    if (warmedArtwork.has(url)) continue
    const image = new Image()
    const entry = { image, ready: false }
    image.fetchPriority = 'low'
    image.src = url
    void image.decode().then(() => { entry.ready = true }).catch(() => {})
    warmedArtwork.set(url, entry)
  }
}

function schedulePreload() {
  if (!leaving.value && preloadTimer === undefined) preloadTimer = setTimeout(preloadNearbyArtwork, 16)
}

watch(lanes, schedulePreload, { flush: 'post' })

function selectIndex(index, direction) {
  const track = tracks.value[index]
  if (!track || track.path === selected.value?.path) return
  selectedPath.value = track.path
  if (reducedMotion.matches) return
  const tiles = wall.value.querySelectorAll('.wall-lane__tiles')
  const style = getComputedStyle(dialog.value)
  const duration = parseFloat(style.getPropertyValue('--picker-duration')) || 260
  const easing = style.getPropertyValue('--picker-easing').trim() || 'ease-out'
  for (const animation of laneAnimations) animation.cancel()
  laneAnimations = Array.from(tiles, row => {
    const distance = direction * Number(row.dataset.direction) * Math.min(72, row.clientWidth * 0.08)
    return row.animate(
      [{ transform: `translateX(${distance}px)`, opacity: 0.68 }, { transform: 'translateX(0)', opacity: 1 }],
      { duration, easing }
    )
  })
}

function moveSelection(steps) {
  const count = tracks.value.length
  if (count > 1) {
    preloadDirection = Math.sign(steps)
    forwardPreload = Math.abs(steps) > 1 ? 7 : 5
    selectIndex((selectedIndex.value + (steps % count) + count) % count, preloadDirection)
  }
}

function onWheel(event) {
  if (leaving.value) return
  if (queueTarget.value) closeQueueActions()
  const delta = event.deltaY * (event.deltaMode === 1 ? pixelsPerTrack / 3 : event.deltaMode === 2 ? pixelsPerTrack : 1)
  if (!delta) return
  if (Math.sign(delta) !== Math.sign(scrollAmount)) scrollAmount = 0
  scrollAmount += delta
  const steps = Math.trunc(scrollAmount / pixelsPerTrack)
  if (!steps) return
  scrollAmount -= steps * pixelsPerTrack
  pendingWheelSteps += steps
  if (wheelFrame !== null) return
  wheelFrame = requestAnimationFrame(() => {
    wheelFrame = null
    const queuedSteps = pendingWheelSteps
    pendingWheelSteps = 0
    if (queuedSteps) moveSelection(queuedSteps)
  })
}

function onWallKey(event) {
  if (leaving.value) return
  if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp'].includes(event.key)) {
    event.preventDefault()
    moveSelection(['ArrowRight', 'ArrowDown'].includes(event.key) ? 1 : -1)
    wall.value.focus({ preventScroll: true })
  } else if (event.key === 'Enter' && event.target === wall.value && selected.value) {
    event.preventDefault()
    activate(selected.value, wall.value.querySelector('.wall-tile--selected'))
  }
}

function activate(track, tile) {
  if (leaving.value) return
  let cover = null
  if (track.path !== current.value?.path) {
    const artwork = tile?.querySelector('.wall-tile__artwork.is-ready')
    if (artwork && props.coverTarget && !reducedMotion.matches) {
      const from = artwork.getBoundingClientRect()
      const to = props.coverTarget.getBoundingClientRect()
      if (from.width && from.height && to.width && to.height) cover = { url: track.coverUrl, from, to }
    }
    if (!useQueue) player.setPlayList(availableTracks.value)
    player.playSongInList(track)
  }
  leave(cover)
}

async function leave(cover = null) {
  if (leaving.value) return
  queueTarget.value = null
  if (reducedMotion.matches) {
    emit('dismiss')
    return
  }
  leaving.value = true
  clearTimeout(preloadTimer)
  if (wheelFrame !== null) {
    cancelAnimationFrame(wheelFrame)
    wheelFrame = null
  }
  leaveTimer = setTimeout(() => emit('dismiss'), cover ? handoffDuration : leaveDuration)
  if (!cover) return

  const { url, from, to } = cover
  const rectStyle = rect => ({
    transform: `translate(${rect.left}px, ${rect.top}px)`,
    width: `${rect.width}px`,
    height: `${rect.height}px`,
  })
  flight.value = { url, startStyle: rectStyle(from) }
  emit('transfer')
  await nextTick()
  flightAnimation = flightImage.value?.animate([rectStyle(from), rectStyle(to)], {
    duration: handoffDuration - 12,
    easing: 'cubic-bezier(0.22, 0.75, 0.24, 1)',
    fill: 'forwards',
  })
}

function updateWallSize() {
  if (!wall.value) return
  const { clientWidth: width, clientHeight: height } = wall.value
  if (width !== viewport.value.width || height !== viewport.value.height) viewport.value = { width, height }
}

onMounted(() => {
  dialog.value.showModal()
  updateWallSize()
  observer = new ResizeObserver(updateWallSize)
  observer.observe(wall.value)
  wall.value.focus({ preventScroll: true })
  schedulePreload()
})
onBeforeUnmount(() => {
  observer?.disconnect()
  if (wheelFrame !== null) cancelAnimationFrame(wheelFrame)
  clearTimeout(leaveTimer)
  clearTimeout(preloadTimer)
  flightAnimation?.cancel()
  for (const { image } of warmedArtwork.values()) image.removeAttribute('src')
  for (const animation of laneAnimations) animation.cancel()
  dialog.value?.close()
})
</script>

<style scoped>
.picker-queue-actions {
  position: absolute;
  z-index: 5;
}
.song-picker {
  --flow-time: var(--picker-duration);
  --picker-accent: var(--skin-focus, var(--text-primary));
  --picker-edge: var(--skin-line, var(--border-color));
  --picker-art: var(--skin-dialog-art, none);
  --picker-easing: cubic-bezier(0.22, 1, 0.36, 1);
  --picker-duration: 260ms;
  position: fixed;
  isolation: isolate;
  inset: 0;
  box-sizing: border-box;
  width: 100%;
  height: 100%;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: 0;
  overflow: hidden;
  color: var(--text-primary);
  background: transparent;
}
.song-picker[open] { display: grid; grid-template-rows: minmax(0, 1fr); }
.song-picker::backdrop { background: transparent; }
.song-picker::before {
  content: '';
  position: absolute;
  inset: 0;
  z-index: -1;
  background: var(--picker-art) var(--bg-primary);
  animation: picker-surface-in 185ms var(--picker-easing) both;
  transition: opacity 175ms var(--picker-easing);
  pointer-events: none;
}
.song-picker--leaving::before {
  animation: none;
  opacity: 0;
}
html[data-theme^="ornate-"] .song-picker {
  --picker-art: radial-gradient(ellipse at 50% 0%, color-mix(in srgb, var(--ornate-gilt) 24%, transparent), transparent 72%);
  --picker-duration: 320ms;
  font-family: Georgia, "Songti SC", SimSun, serif;
}
html[data-theme^="endfield-"] .song-picker {
  --picker-accent: var(--ef-trace);
  --picker-art: linear-gradient(135deg, var(--bg-secondary), transparent 42%);
  --picker-duration: 210ms;
  font-family: Bahnschrift, "Segoe UI", sans-serif;
}
html[data-theme^="cockpit-"] .song-picker {
  --picker-art: radial-gradient(ellipse at 8% 90%, color-mix(in srgb, var(--hud-trace) 16%, transparent), transparent 66%);
  --picker-duration: 240ms;
  font-family: "Segoe UI", sans-serif;
}
.song-picker :focus-visible { outline: 2px solid var(--picker-accent); outline-offset: -2px; }

.cover-wall {
  display: grid;
  align-content: center;
  gap: 4px;
  padding: 4px;
  min-height: 0;
  outline-offset: -3px;
  transition: opacity 175ms var(--picker-easing);
}
.song-picker--leaving .cover-wall { opacity: 0; pointer-events: none; }
.picker-flow { z-index: 1; }
.song-picker--leaving .picker-flow { --flow-time: 185ms; }
.wall-lane {
  overflow: hidden;
  min-height: 0;
  animation: picker-lane-in var(--picker-duration) var(--picker-easing) both;
  animation-delay: var(--lane-delay, 0ms);
}
.wall-lane__tiles { display: flex; justify-content: center; gap: 4px; width: 100%; height: 100%; }
.picker-flight {
  position: fixed;
  inset: 0 auto auto 0;
  z-index: 2;
  object-fit: cover;
  contain: strict;
  pointer-events: none;
}
@keyframes picker-surface-in { from { opacity: 0; } }
@keyframes picker-lane-in { from { opacity: 0; translate: var(--lane-entry) 0; } }
.wall-tile {
  position: relative;
  isolation: isolate;
  display: flex;
  align-items: end;
  flex: 0 0 var(--tile-size);
  inline-size: var(--tile-size);
  block-size: var(--tile-size);
  box-sizing: border-box;
  aspect-ratio: 1;
  padding: clamp(8px, 1.25vw, 22px);
  overflow: hidden;
  cursor: pointer;
  text-align: start;
  color: inherit;
  font: inherit;
  border: 1px solid var(--picker-edge);
  border-radius: 0;
  background: var(--bg-secondary);
}
.wall-tile--artwork:has(.is-ready) { color: #f3f6fa; }
.wall-tile img, .wall-tile::after, .tile-placeholder { position: absolute; inset: 0; }
.wall-tile img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  object-position: center 42%;
  z-index: -2;
  opacity: 0;
}
.wall-tile__artwork.is-ready { opacity: 1; }
.wall-tile--artwork:has(.is-ready)::after {
  content: '';
  z-index: -1;
  background: linear-gradient(180deg, rgb(0 0 0 / 16%), rgb(0 0 0 / 83%) 94%), rgb(0 0 0 / 22%);
  transition: opacity 140ms var(--picker-easing);
  pointer-events: none;
}
.wall-tile:is(:hover, :focus-visible)::after { opacity: 0.78; }
.wall-tile:is(:hover, .wall-tile--current, .wall-tile--selected) { border-color: var(--picker-accent); }
.wall-tile--selected { box-shadow: inset 0 0 0 1px var(--picker-accent); }
.tile-placeholder { display: grid; place-items: center; font-size: 2.4rem; opacity: 0.35; z-index: -2; }
.wall-tile:has(.is-ready) .tile-placeholder { visibility: hidden; }
.tile-copy { display: grid; gap: 4px; min-width: 0; }
.tile-copy strong, .tile-artist { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tile-copy strong { font-size: clamp(0.85rem, 1.35vw, 1.3rem); line-height: 1.2; }
.wall-tile--selected .tile-copy strong { font-size: clamp(0.95rem, 1.6vw, 1.65rem); }
.tile-artist { opacity: 0.85; font-size: 0.78rem; }
.tile-status { color: var(--picker-accent); font-size: 0.75rem; }
.wall-tile--artwork:has(.is-ready) .tile-status { color: inherit; }
.current-lyrics {
  position: absolute;
  top: 13%;
  left: 7%;
  right: 7%;
  max-height: min(40%, max(0px, calc(var(--tile-size) * 0.75 - 64px)));
  display: grid;
  gap: 6px;
  overflow: hidden;
  font-size: clamp(0.85rem, 1.6vw, 1.5rem);
  line-height: 1.28;
}
.wall-tile--artwork:has(.is-ready) .current-lyrics { text-shadow: 0 1px 5px #000; }
.current-lyrics span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; overflow: hidden; }
.current-lyrics span + span { opacity: 0.82; font-size: 0.76em; }
.wall-tile progress {
  position: absolute;
  inset: auto 0 0;
  width: 100%;
  height: 2px;
  border: 0;
  accent-color: var(--picker-accent);
}
.picker-announcement { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
@media (max-height: 390px) { .current-lyrics { display: none; } }
@media (prefers-reduced-motion: reduce) {
  .song-picker::before, .wall-lane { animation: none; }
  .cover-wall, .wall-tile::after { transition: none; }
}
</style>
