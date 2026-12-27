<template>
  <Teleport to="body">
    <Transition name="sp-fade">
      <div
        v-if="visible"
        class="spectrum-overlay"
        :class="[themeClass, { 'picker-open': chooserOpen, 'picker-transfer': pickerTransfer }]"
        :data-cover-artwork="coverArtwork"
        :style="{ '--sp-fg': fgColor, '--sp-bar': barColor }"
      >
        <!-- 背景：封面放大 + 大半径模糊 + 极浅遮罩（浅色毛玻璃） -->
        <div class="bg-blur" :style="bgStyle"></div>
        <div class="bg-mask"></div>

        <canvas ref="orbitCanvas" class="cover-orbit" aria-hidden="true"></canvas>
        <svg ref="rhythmFrame" class="rhythm-frame" viewBox="0 0 100 100" aria-hidden="true">
          <g v-if="coverArtwork === 'archive'">
            <path class="archive-frame__rail" d="M2 29V8H8V2H33M71 2H92V8H98V33M98 71V92H92V98H67M29 98H8V92H2V67"/>
            <path class="archive-frame__rail" d="M36 2H62L66 6H80M98 36V62L94 66V80M64 98H38L34 94H20M2 64V38L6 34V20"/>
            <g class="rhythm-frame__response archive-frame__marks">
              <path d="M11 5H25M12 7H23M95 11V25M93 12V23M89 95H75M88 93H77M5 89V75M7 88V77"/>
            </g>
          </g>
          <g v-else-if="coverArtwork === 'ornate'">
            <path d="M3 22Q3 3 22 3M78 3Q97 3 97 22M97 78Q97 97 78 97M22 97Q3 97 3 78"/>
            <g class="rhythm-frame__response">
              <path d="M6 16Q6 6 16 6M84 6Q94 6 94 16M94 84Q94 94 84 94M16 94Q6 94 6 84"/>
              <circle cx="5" cy="5" r="2"/><circle cx="95" cy="5" r="2"/>
              <circle cx="95" cy="95" r="2"/><circle cx="5" cy="95" r="2"/>
            </g>
          </g>
          <g v-else-if="coverArtwork === 'endfield'">
            <path d="M2 26V8L8 2H26M74 2H92L98 8V26M98 74V92L92 98H74M26 98H8L2 92V74"/>
            <path class="rhythm-frame__response" d="M3 35V48M3 52V65M97 35V48M97 52V65M35 3H65M35 97H65"/>
          </g>
          <g v-else-if="coverArtwork === 'cockpit'">
            <path d="M3 26V10L10 3H26M74 3H90L97 10V26M97 74V90L90 97H74M26 97H10L3 90V74"/>
            <path class="rhythm-frame__response" d="M1 40V47M1 53V60M99 40V47M99 53V60M43 2H57M43 98H57"/>
          </g>
          <g v-else>
            <path d="M2 18V2H18M82 2H98V18M98 82V98H82M18 98H2V82"/>
            <path class="rhythm-frame__response" d="M2 43V57M98 43V57M43 2H57M43 98H57"/>
          </g>
        </svg>

        <!-- 停留打开选曲，点击回到歌曲详情。 -->
        <button ref="coverButton" class="cover" type="button" aria-label="返回歌曲详情"
                @pointerenter="scheduleChooser" @pointerleave="cancelChooser"
                @click="close">
          <img v-if="displayCover" :key="displaySong.path || 'cover'" :src="displayCover" alt="" />
          <svg v-else key="cover-placeholder" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <circle cx="12" cy="12" r="10" stroke-width="2" />
            <circle cx="12" cy="12" r="3" stroke-width="2" />
          </svg>
          <!-- hover：大蝙蝠剪影（内联 SVG，渲染最可靠） -->
          <svg class="cover-bat" viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="coverArtwork === 'archive'" fill-rule="evenodd"
                  d="M2 5H10L13 8H22V20H2ZM5 10V17H19V11H12L9 8H5ZM7 12H17V14H7Z"/>
            <path v-else-if="coverArtwork === 'ornate'" fill-rule="evenodd"
                  d="M12 2 21 12 12 22 3 12ZM12 5 6 12 12 19 18 12ZM12 9 15 12 12 15 9 12Z" />
            <path v-else-if="coverArtwork === 'endfield'"
                  d="M3 4H9V6H5V10H3ZM15 4H21V10H19V6H15ZM3 14H5V18H9V20H3ZM19 14H21V20H15V18H19ZM11 10H13V14H11Z" />
            <path v-else d="M12 3C11 5 9 6 7 6 5 6 3 5 2 4 3 7 4 10 7 11 5 12 3 12 1 11 3 14 6 16 10 16L11 10 12 10 13 10 14 16C18 16 21 14 23 11 21 12 19 12 17 11 20 10 21 7 22 4 21 5 19 6 17 6 15 6 13 5 12 3Z" />
          </svg>
          <!-- 边框：四条边各分两段，分别从四个角出发向该边中点延展，最后合并成完整边框 -->
          <span class="cf cf-tl"></span><span class="cf cf-tr"></span>
          <span class="cf cf-bl"></span><span class="cf cf-br"></span>
          <span class="cf cf-lt"></span><span class="cf cf-lb"></span>
          <span class="cf cf-rt"></span><span class="cf cf-rb"></span>
          <svg v-if="hoverArmed" class="cover-dwell" viewBox="0 0 100 100" aria-hidden="true">
            <rect x="1" y="1" width="98" height="98" pathLength="1" />
          </svg>
        </button>

        <!-- 封面上方（与歌词中心对称）：歌名 | 歌手；切歌时淡入 -->
        <div class="song-info" :key="displaySong.path || 'info'">{{ displaySong.name }}<span class="sep">|</span>{{ displaySong.singer }}</div>

        <div class="lyrics" v-if="timedLyrics.length">
          <div class="lyric-current">
            <Transition name="lyric-line">
              <p v-if="activeLyric" :key="(displaySong.path || '') + ':' + activeLyric.time"
                 class="lyric">{{ activeLyric.text }}</p>
            </Transition>
          </div>
          <p v-if="nextLyric" class="lyric-next">{{ nextLyric.text }}</p>
        </div>
        <ImmersiveSongPicker
          v-if="chooserOpen"
          :active-lyric="activeLyric?.text"
          :next-lyric="nextLyric?.text"
          :cover-target="coverButton"
          @transfer="pickerTransfer = true"
          @dismiss="closeChooser"
        />
      </div>
    </Transition>
  </Teleport>
</template>

<script setup>
import { ref, computed, watch, onMounted, onUnmounted, nextTick } from 'vue'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { usePlayerStore } from '@/stores/playerStore'
import { useSpectrumEngine } from '@/composables/useSpectrumEngine'
import { useLyricOffset } from '@/composables/useLyricOffset'
import { extractPalette } from '@/composables/useColorExtractor'
import { findTimedLyricIndex } from '@/utils/lyrics'
import { themeArtworkStyle } from '@/constants/themes'
import { createThemeFlow, fillFlowMarker, strokeFlow } from '@/utils/theme-flow'
import { setScreensaverSuppressed } from '@/composables/useIdleTimeout'
import { playUiSound, playShortcutSound } from '@/composables/useSound'
import ImmersiveSongPicker from './ImmersiveSongPicker.vue'

const props = defineProps({
  visible: { type: Boolean, default: false },
  coverUrl: { type: String, default: '' },
  song: { type: Object, default: () => ({}) },
})
const emit = defineEmits(['close'])

const playerStore = usePlayerStore()
const { themeClass, themeId, theme, appearanceId } = useGlobalTheme()
const coverArtwork = computed(() => themeArtworkStyle(themeId.value, 'coverEdge'))
const { connect, disconnect, resume, analyser } = useSpectrumEngine()
const { offsetSeconds, lyricsFor } = useLyricOffset()
const displaySong = computed(() => playerStore.currentSong || props.song)
const displayCover = computed(() => playerStore.currentSong ? displaySong.value.coverUrl : props.coverUrl)
const bgStyle = computed(() => displayCover.value ? { backgroundImage: `url("${displayCover.value}")` } : {})

// 颜色随背景：提取封面主色，按叠加白遮罩后的亮度选对比色
const palette = ref(null)
watch(displayCover, async (url, _previous, onCleanup) => {
  let stale = false
  onCleanup(() => { stale = true })
  palette.value = null
  try {
    const result = await extractPalette(url)
    if (!stale) palette.value = result
  } catch { /* 默认调色板仍可用。 */ }
}, { immediate: true })

function maskLumOf(primary) {
  const m = (primary || '').match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (!m) return null
  const lum = 0.299 * (+m[1]) + 0.587 * (+m[2]) + 0.114 * (+m[3])
  return lum * 0.45 + 255 * 0.55 // 叠加 55% 白遮罩后的实际亮度
}
const fgColor = computed(() => {
  if (theme.value.surfaces?.immersive?.foreground) return theme.value.surfaces.immersive.foreground
  if (appearanceId.value === 'dark') return '#f1f1f4'
  if (appearanceId.value === 'cockpit-dark') return '#e0f2ec'
  if (appearanceId.value === 'endfield-dark') return '#ededed'
  if (appearanceId.value === 'ornate-dark') return '#e8edf5'
  const l = maskLumOf(palette.value?.primary)
  return l === null ? '#111111' : (l > 140 ? '#111111' : '#f5f5f5')
})
const barColor = computed(() => {
  const accent = theme.value.surfaces?.immersive?.border ?? theme.value.palette?.accent
  if (accent) return accent
  if (appearanceId.value.startsWith('cockpit-')) return appearanceId.value === 'cockpit-dark' ? '#51c6ba' : '#176b64'
  if (appearanceId.value.startsWith('ornate-')) return appearanceId.value === 'ornate-dark' ? '#c6d2e0' : '#49596d'
  if (appearanceId.value.startsWith('endfield-')) return appearanceId.value === 'endfield-dark' ? '#b8ff3d' : '#161616'
  const m = (palette.value?.primary || '').match(/rgb\((\d+),\s*(\d+),\s*(\d+)\)/)
  if (appearanceId.value === 'dark') {
    if (!m) return 'rgba(224,225,231,0.88)'
    const tint = (channel) => Math.round(Number(channel) * 0.38 + 255 * 0.62)
    return `rgba(${m.slice(1).map(tint).join(',')},0.9)`
  }
  if (!m) return 'rgba(60,60,60,0.75)'
  const r = +m[1], g = +m[2], b = +m[3]
  const l = maskLumOf(palette.value?.primary)
  if (l === null) return 'rgba(60,60,60,0.75)'
  if (l > 140) {
    // 背景偏浅 → 柱色深一点点（主色压暗）
    const k = 0.5
    return `rgba(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)},0.85)`
  }
  // 背景偏暗 → 柱色浅一点点（主色提亮）
  const k = 0.45
  const mix = (c) => Math.round(c * (1 - k) + 255 * k)
  return `rgba(${mix(r)},${mix(g)},${mix(b)},0.9)`
})

const timedLyrics = computed(() => props.visible ? lyricsFor(displaySong.value)
  .filter(line => Number.isFinite(line.time) && line.time < 999999 && line.text?.trim())
  .sort((a, b) => a.time - b.time) : [])
const currentLine = computed(() => findTimedLyricIndex(timedLyrics.value, playerStore.currentTime + offsetSeconds(displaySong.value?.path)))
const activeLyric = computed(() => timedLyrics.value[currentLine.value])
const nextLyric = computed(() => timedLyrics.value[currentLine.value + 1])

const coverButton = ref(null)
const chooserOpen = ref(false)
const hoverArmed = ref(false)
const pickerTransfer = ref(false)
let chooserTimer
let coverHoverLocked = false

function cancelChooser() {
  clearTimeout(chooserTimer)
  hoverArmed.value = false
}

function openChooser() {
  cancelChooser()
  if (!props.visible || chooserOpen.value) return
  coverHoverLocked = true
  chooserOpen.value = true
}

function scheduleChooser(event) {
  if (event.pointerType !== 'mouse' || chooserOpen.value || coverHoverLocked) return
  cancelChooser()
  hoverArmed.value = true
  chooserTimer = setTimeout(openChooser, 2000)
}

function releaseCoverHover(event) {
  if (coverHoverLocked && !chooserOpen.value && !coverButton.value?.contains(event.target)) {
    coverHoverLocked = false
  }
}

async function closeChooser() {
  chooserOpen.value = false
  pickerTransfer.value = false
  await nextTick()
  if (props.visible) coverButton.value?.focus({ preventScroll: true })
}

function handleEscape(event) {
  if (event.key !== 'Escape' || !props.visible || chooserOpen.value || event.defaultPrevented) return
  event.preventDefault()
  close()
}

const orbitCanvas = ref(null)
const rhythmFrame = ref(null)
let raf = null
let dpr = 1          // 与 canvas 物理尺寸同源的缩放比，避免渲染时尺寸不一致
let coverRadius = 0
let ro = null        // ResizeObserver：窗口/CSS 尺寸变化时重算几何
let bins = new Uint8Array(0)
let waveform = new Float32Array(0)
let levels = new Float32Array(0)
let bandEdges = new Uint16Array(0)
let bandHzPerBin = 0
let lastFrame = 0
let lastFrameResponse = -1
let flowPhase = 0
let flowEnergy = 0
let bassBaseline = 0
let orbitPulse = 0
let orbitActivity = 0
let orbitStreams = []
let flowGeometry = ''
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

function drawArchiveOrbit(ctx, center, coverEdge) {
  ctx.save()
  ctx.translate(center, center)
  const span = coverEdge * 2
  for (let side = 0; side < 4; side++) {
    ctx.save()
    ctx.rotate(side * Math.PI / 2)
    const level = levels[Math.floor((side + 0.5) * levels.length / 4)] * orbitActivity
    ctx.globalAlpha = 0.23 + level * 0.4
    ctx.lineWidth = 1
    for (let lane = 0; lane < 3; lane++) {
      const shift = 5 + lane * 3 + level * lane * 3
      const rail = coverEdge + shift
      const start = -coverEdge + span * (0.07 + lane * 0.095)
      const end = start + span * (0.54 - lane * 0.08)
      ctx.beginPath()
      ctx.moveTo(start, -rail)
      ctx.lineTo(end - 7, -rail)
      ctx.lineTo(end, -rail + 4)
      ctx.stroke()
      const travel = (flowPhase + side * 0.19 + lane * 0.1) % 1
      ctx.globalAlpha = Math.sin(Math.PI * travel) * orbitActivity
      ctx.fillRect(start + (end - start - 15) * travel, -rail - 1, 6 + lane * 2, 2)
      ctx.globalAlpha = 0.16 + level * 0.43
    }
    ctx.restore()
  }
  ctx.restore()
}

function renderOrbit() {
  const canvas = orbitCanvas.value
  const ctx = canvas?.getContext('2d')
  if (!ctx || !levels.length) return
  const width = canvas.width / dpr
  const center = width / 2
  const coverEdge = coverRadius
  const theme = coverArtwork.value
  const steps = 64
  const laneCount = theme === 'endfield' ? 4 : 2

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, width, width)
  ctx.strokeStyle = barColor.value
  ctx.fillStyle = barColor.value

  if (theme === 'archive') {
    drawArchiveOrbit(ctx, center, coverEdge)
    return
  }

  // Project onto the four sides so the artwork is never painted over.
  function point(step, lane) {
    const angle = step / steps * Math.PI * 2 - Math.PI / 2
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    const band = Math.floor(Math.acos(Math.cos(angle * 2)) / Math.PI * (levels.length - 1))
    const level = levels[band] * orbitActivity
    const laneGap = laneCount === 4 ? 2.6 : 4
    let distance = coverEdge + 9 + lane * laneGap
    if (theme === 'endfield') {
      const funnel = Math.sin(angle * 2) ** 2
      distance += lane * funnel * (1 + level * 1.1) + level * 4
    } else if (theme === 'ornate') {
      distance += Math.sin(angle * 8) * (1.4 + level * 4) + level * 5
    } else if (theme === 'cockpit') {
      distance += Math.round(level * 3) * 1.8
    } else {
      distance += level * (lane ? 9 : 5)
    }
    const edge = Math.min(center - 3, distance) / Math.max(Math.abs(x), Math.abs(y))
    return [center + x * edge, center + y * edge, level]
  }

  for (let lane = 0; lane < laneCount; lane++) {
    const opacity = lane === 0 ? 0.28 + orbitActivity * 0.43 : orbitActivity * (0.54 - lane * 0.09)
    if (opacity < 0.022) continue
    ctx.beginPath()
    ctx.globalAlpha = opacity
    ctx.lineWidth = lane ? 1 : 1 + orbitPulse * 0.5
    ctx.setLineDash(theme === 'cockpit' && lane ? [13, 5, 2, 5] : [])
    for (let i = 0; i <= steps; i++) {
      const [x, y] = point(i, lane)
      if (!i || (theme === 'cockpit' && i % 16 === 2)) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
    ctx.stroke()
  }
  ctx.setLineDash([])
  ctx.globalAlpha = 1
  if (orbitActivity < 0.20) return

  const geometry = `${theme}:${canvas.width}:${dpr}:${coverEdge}`
  if (flowGeometry !== geometry) {
    flowGeometry = geometry
    orbitStreams = createThemeFlow(theme, width, width, coverEdge + 5, coverEdge + 5)
  }
  ctx.save()
  // Prevent branches from entering the cover where curved strands bend close to a corner.
  ctx.beginPath()
  ctx.rect(0, 0, width, width)
  ctx.rect(center - coverEdge - 3, center - coverEdge - 3, (coverEdge + 3) * 2, (coverEdge + 3) * 2)
  ctx.clip('evenodd')
  ctx.lineWidth = 0.8
  const accent = theme === 'cockpit' ? (appearanceId.value === 'cockpit-dark' ? '#f7cc58' : '#755106') : barColor.value
  for (const stream of orbitStreams) {
    if (!stream.lead && orbitActivity < 0.44) continue
    ctx.globalAlpha = orbitActivity * (stream.lead ? 0.47 : 0.24)
    strokeFlow(ctx, stream)
    if (!stream.lead || orbitActivity < 0.26) continue
    const travel = (flowPhase + stream.lag * 2.9) % 1
    ctx.globalAlpha = Math.sin(Math.PI * travel) * Math.min(0.83, orbitActivity * 0.88)
    ctx.fillStyle = stream.direction > 0 ? accent : barColor.value
    fillFlowMarker(ctx, stream, stream.direction > 0 ? travel : 1 - travel, 0.9 + orbitPulse * 1.25)
  }
  ctx.restore()
}

function tick(now) {
  if (reducedMotion.matches || chooserOpen.value || document.hidden) {
    raf = null
    return
  }
  const an = analyser()
  const elapsed = lastFrame ? Math.min(Math.max(now - lastFrame, 1), 100) : 16
  lastFrame = now
  const audio = playerStore.audio
  const playing = !!an && !!audio && !audio.paused && !audio.ended
  const slowOrbit = coverArtwork.value !== 'ornate' && coverArtwork.value !== 'cockpit'
  let energy = 0
  let bass = 0
  if (playing) {
    if (bins.length !== an.frequencyBinCount) {
      bins = new Uint8Array(an.frequencyBinCount)
      bandEdges = new Uint16Array(0)
    }
    an.getByteFrequencyData(bins)
    if (waveform.length !== an.fftSize) waveform = new Float32Array(an.fftSize)
    an.getFloatTimeDomainData(waveform)
    for (let i = 0; i < waveform.length; i += 4) energy += waveform[i] ** 2
    energy = Math.min(1, Math.sqrt(energy / Math.ceil(waveform.length / 4)) * 3.1)
    const hzPerBin = an.context.sampleRate / an.fftSize
    const bassStart = Math.max(1, Math.ceil(45 / hzPerBin))
    const bassEnd = Math.min(bins.length, Math.floor(170 / hzPerBin) + 1)
    for (let i = bassStart; i < bassEnd; i++) bass += bins[i] / 255
    bass /= Math.max(1, bassEnd - bassStart)
    if (bandEdges.length !== levels.length + 1 || bandHzPerBin !== hzPerBin) {
      const upper = Math.min(12000, bins.length * hzPerBin)
      bandEdges = Uint16Array.from({ length: levels.length + 1 }, (_, i) =>
        Math.min(bins.length - 1, Math.floor(45 * (upper / 45) ** (i / Math.max(1, levels.length)) / hzPerBin)))
      bandHzPerBin = hzPerBin
    }
  }
  let tail = false
  for (let i = 0; i < levels.length; i++) {
    let target = 0
    if (playing && bins.length) {
      const low = bandEdges[i]
      const high = Math.max(low + 1, bandEdges[i + 1])
      let peak = 0
      for (let j = low; j < high; j++) peak = Math.max(peak, bins[j])
      const band = Math.max(0, (peak / 255 - 0.08) / 0.92)
      const pulse = energy * (1 - i / levels.length) * 0.3
      target = Math.min(1, band ** 1.5 * 0.88 + pulse)
    }
    const previous = levels[i]
    const time = (target > previous ? 34 : 210) * (slowOrbit ? 2.4 : 1)
    const value = previous + (target - previous) * (1 - Math.exp(-elapsed / time))
    levels[i] = value < 0.012 && target === 0 ? 0 : value
    tail ||= levels[i] >= 0.012
  }
  const targetEnergy = playing ? energy : 0
  flowEnergy += (targetEnergy - flowEnergy) * (1 - Math.exp(-elapsed / (slowOrbit ? 320 : 190)))
  // Compare the low band with its recent level so sustained bass settles and new hits stand out.
  const attack = playing ? Math.min(1, Math.max(0, bass - bassBaseline - 0.08) * 3.2) * Math.min(1, energy * 4) : 0
  bassBaseline += (bass - bassBaseline) * (1 - Math.exp(-elapsed / 850))
  orbitPulse += (attack - orbitPulse) * (1 - Math.exp(-elapsed / (attack > orbitPulse ? 58 : 395)))
  orbitActivity = Math.min(1, Math.max(0, flowEnergy - 0.08) * 0.78 + orbitPulse * 0.78)
  if (orbitActivity >= 0.26) {
    const speed = slowOrbit ? 0.11 : 0.65
    flowPhase = (flowPhase + elapsed * speed * (0.00024 + flowEnergy * 0.00068)) % 1
  }
  const response = Math.round(orbitActivity * 24) / 24
  // 继续监听下一次起音，弱段的静态轮廓只在状态变化时重绘。
  if (response !== 0 || lastFrameResponse !== 0) renderOrbit()
  if (rhythmFrame.value && response !== lastFrameResponse) {
    rhythmFrame.value.style.setProperty('--frame-response', String(response))
    lastFrameResponse = response
  }
  raf = playing || tail || flowEnergy >= 0.012 || orbitPulse >= 0.012 ? requestAnimationFrame(tick) : null
}

function scheduleSpectrum() {
  if (raf === null && props.visible && !chooserOpen.value && !reducedMotion.matches && !document.hidden) {
    lastFrame = 0
    raf = requestAnimationFrame(tick)
  }
}

function resizeCanvas() {
  const el = orbitCanvas.value
  if (!el) return
  const rect = el.getBoundingClientRect()
  // 布局未就绪（宽/高为 0）时跳过，避免把 canvas 设成 1×1 导致拉伸模糊
  if (!rect.width || !rect.height) return
  coverRadius = (coverButton.value?.offsetWidth || 0) / 2
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  const pw = Math.max(1, Math.round(rect.width * dpr))
  const ph = Math.max(1, Math.round(rect.height * dpr))
  if (el.width !== pw) el.width = pw
  if (el.height !== ph) el.height = ph
  const n = Math.max(10, Math.min(36, Math.floor(rect.width / 8)))
  if (levels.length !== n) levels = new Float32Array(n)
  lastFrameResponse = -1
  scheduleSpectrum()
}

function observeCanvas() {
  if (typeof ResizeObserver === 'undefined') return
  const el = orbitCanvas.value
  if (!el) return
  if (!ro) ro = new ResizeObserver(() => resizeCanvas())
  ro.disconnect()
  ro.observe(el)
}

function close() {
  cancelChooser()
  emit('close')
}

async function start() {
  await nextTick()          // 等 v-if 内容插入并完成布局后再测量
  if (!props.visible || !orbitCanvas.value) return
  observeCanvas()
  resizeCanvas()
  setScreensaverSuppressed(true) // 显示期间禁用屏保
  scheduleSpectrum()
}
function stop() {
  disconnect()
  cancelChooser()
  chooserOpen.value = false
  pickerTransfer.value = false
  coverHoverLocked = false
  if (raf !== null) { cancelAnimationFrame(raf); raf = null }
  levels.fill(0)
  flowEnergy = 0
  flowPhase = 0
  bassBaseline = 0
  orbitPulse = 0
  orbitActivity = 0
  lastFrameResponse = -1
  if (ro) ro.disconnect()
  setScreensaverSuppressed(false) // 关闭后恢复屏保
}

// 监听实际的 HTMLAudioElement。状态已切到播放但仍在等媒体缓冲时，
// 由 playing 事件重新启动画布，避免首帧看到 paused 后停在静态轨道。
watch([() => props.visible, () => playerStore.audio], ([visible, audio], _old, onCleanup) => {
  if (!visible || !audio) return
  const onPlaying = () => {
    if (connect(audio)) resume()
    scheduleSpectrum()
  }
  const onPaused = () => {
    disconnect()
    scheduleSpectrum()
  }
  audio.addEventListener('playing', onPlaying)
  audio.addEventListener('pause', onPaused)
  audio.addEventListener('ended', onPaused)
  onCleanup(() => {
    audio.removeEventListener('playing', onPlaying)
    audio.removeEventListener('pause', onPaused)
    audio.removeEventListener('ended', onPaused)
    disconnect()
  })
  if (!audio.paused && !audio.ended) onPlaying()
}, { immediate: true })

watch(() => props.visible, (v) => {
  if (v) { start(); playShortcutSound() }   // 进入该页面
  else { stop(); playUiSound() }            // 退出该页面
})

watch(chooserOpen, scheduleSpectrum)
watch(themeId, () => {
  lastFrameResponse = -1
  scheduleSpectrum()
})

onMounted(() => {
  window.addEventListener('resize', resizeCanvas)
  window.addEventListener('keydown', handleEscape)
  window.addEventListener('pointermove', releaseCoverHover)
  window.addEventListener('blur', cancelChooser)
  document.addEventListener('visibilitychange', scheduleSpectrum)
  reducedMotion.addEventListener('change', scheduleSpectrum)
  if (props.visible) start()
})
onUnmounted(() => {
  window.removeEventListener('resize', resizeCanvas)
  window.removeEventListener('keydown', handleEscape)
  window.removeEventListener('pointermove', releaseCoverHover)
  window.removeEventListener('blur', cancelChooser)
  document.removeEventListener('visibilitychange', scheduleSpectrum)
  reducedMotion.removeEventListener('change', scheduleSpectrum)
  if (ro) { ro.disconnect(); ro = null }
  stop()
})
</script>

<style scoped>
.spectrum-overlay {
  position: fixed;
  inset: 0;
  z-index: 4000;
  overflow: hidden;
  background: rgb(var(--immersive-surface-rgb, 233, 233, 236));
  --sp-fg: #111;
  --sp-bar: rgba(0, 0, 0, 0.55);
}
.spectrum-overlay.theme-cockpit-dark { background: #090b0c; }
.spectrum-overlay.theme-cockpit-light { background: #e6efed; }
.spectrum-overlay.theme-endfield-dark { background: #191919; }
html[data-theme="ornate-dark"] .spectrum-overlay { background: #1c232c; }
html[data-theme="dark"] .spectrum-overlay :is(.song-info, .lyrics) { text-shadow: 0 1px 6px #000; }
html[data-theme="ornate-dark"] .spectrum-overlay :is(.song-info, .lyrics) { text-shadow: 0 1px 6px #141c28; }
html[data-theme="cockpit-dark"] .spectrum-overlay :is(.song-info, .lyrics) { text-shadow: 0 1px 6px #000; }
html[data-theme="endfield-dark"] .spectrum-overlay :is(.song-info, .lyrics) { text-shadow: 0 1px 6px #000; }

.bg-blur {
  position: absolute;
  inset: -8%;
  background-size: cover;
  background-position: center;
  filter: blur(64px) brightness(var(--immersive-cover-brightness, 1.15)) saturate(1.25);
  transform: scale(1.12);
}
.bg-mask {
  position: absolute;
  inset: 0;
  background: var(--immersive-wash, rgba(255, 255, 255, 0.55));
}

.cover-orbit {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  z-index: 1;
  width: calc(min(44vh, 44vw) + min(64px, 12vh, 12vw));
  aspect-ratio: 1;
  pointer-events: none;
}

.cover:focus-visible { outline: 2px solid var(--sp-fg); outline-offset: 3px; }

.rhythm-frame {
  position: absolute;
  left: 50%;
  top: 50%;
  translate: -50% -50%;
  width: calc(min(44vh, 44vw) + 30px);
  height: calc(min(44vh, 44vw) + 30px);
  z-index: 1;
  pointer-events: none;
  fill: none;
  stroke: var(--sp-bar);
  stroke-width: 0.34;
  opacity: 0.55;
}
.rhythm-frame__response {
  opacity: calc(0.22 + var(--frame-response, 0) * 0.78);
}
[data-cover-artwork="ornate"] .rhythm-frame__response {
  fill: var(--sp-bar);
  transform-origin: center;
  scale: calc(1 + var(--frame-response, 0) * 0.024);
}
[data-cover-artwork="ornate"] .rhythm-frame__response path { fill: none; }
[data-cover-artwork="endfield"] .rhythm-frame__response { stroke-dasharray: 2 1.5; }
.archive-frame__rail { stroke-width: 0.52; }
.archive-frame__marks {
  stroke-width: 0.72;
  transition: opacity 260ms ease-out;
}

/* 封面：整个窗口的正中心 */
.cover {
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: min(44vh, 44vw);
  height: min(44vh, 44vw);
  z-index: 2;
  border: 0;
  border-radius: 0;
  padding: 0;
  background: rgba(255, 255, 255, 0.35);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  cursor: pointer;
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.28);
  transition: transform 0.2s var(--motion-easing-standard);
}
/* hover：整体略微放大（参考底部播放栏 .album-thumb:hover 的 transform 方案） */
.cover:hover { transform: translate(-50%, -50%) scale(1.05); }
/* hover：封面上浮现大蝙蝠剪影（内联 SVG；用 .cover .cover-bat 提高特定性，避免被 .cover svg 的 30% 尺寸覆盖） */
.cover .cover-bat {
  position: absolute; inset: 0;
  width: 100%; height: 100%;
  padding: 21%;
  box-sizing: border-box;
  fill: var(--sp-fg);
  stroke: none;
  opacity: 0;
  transform: scale(0.88);
  transition: opacity 0.25s var(--motion-easing-standard),
              transform 0.25s var(--motion-easing-standard);
  pointer-events: none;
  z-index: 1;
}
.cover:hover .cover-bat { opacity: 0.82; transform: scale(1); }
.cover img { width: 100%; height: 100%; object-fit: cover; transition: transform 0.2s var(--motion-easing-standard); }
/* hover：封面图本身也放大（与底部播放栏 .album-thumb 的缩放思路一致，双保险可见） */
.cover:hover img { transform: scale(1.06); }
.cover svg { width: 30%; height: 30%; stroke: var(--sp-fg); }
.picker-open .cover:hover { transform: translate(-50%, -50%); }
.picker-open .cover:hover img { transform: none; }
.picker-transfer .cover > :is(img, svg) { visibility: hidden; }
.cover .cover-dwell {
  position: absolute;
  inset: 0;
  z-index: 4;
  width: 100%;
  height: 100%;
  fill: none;
  stroke: var(--skin-focus, var(--sp-fg));
  filter: drop-shadow(0 0 2px var(--bg-primary));
  pointer-events: none;
  opacity: 0;
  animation: cover-dwell-show 120ms 500ms both;
}
.cover-dwell rect {
  stroke-width: 2px;
  vector-effect: non-scaling-stroke;
  stroke-dasharray: 1;
  animation: cover-dwell-fill 1500ms 500ms linear both;
}
@keyframes cover-dwell-show { to { opacity: 1; } }
@keyframes cover-dwell-fill { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }

/* 封面边框：四条边各分两段，分别从四个角出发向该边中点延展（scale 0→1），
   p=1 时四边在中间合并成完整边框。用真实元素 + transform 动画，最可靠。 */
.cf {
  position: absolute;
  background: var(--sp-fg);
  opacity: 0.9;
  pointer-events: none;
}
.cf-tl, .cf-tr, .cf-bl, .cf-br { height: 2px; width: 50%; }
.cf-lt, .cf-lb, .cf-rt, .cf-rb { width: 2px; height: 50%; }
.cf-tl { top: 0; left: 0; transform-origin: left center; animation: cf-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-tr { top: 0; right: 0; transform-origin: right center; animation: cf-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-bl { bottom: 0; left: 0; transform-origin: left center; animation: cf-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-br { bottom: 0; right: 0; transform-origin: right center; animation: cf-x 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-lt { left: 0; top: 0; transform-origin: center top; animation: cf-y 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-lb { left: 0; bottom: 0; transform-origin: center bottom; animation: cf-y 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-rt { right: 0; top: 0; transform-origin: center top; animation: cf-y 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
.cf-rb { right: 0; bottom: 0; transform-origin: center bottom; animation: cf-y 0.7s cubic-bezier(0.22, 1, 0.36, 1) 0.1s both; }
@keyframes cf-x { from { transform: scaleX(0); } to { transform: scaleX(1); } }
@keyframes cf-y { from { transform: scaleY(0); } to { transform: scaleY(1); } }

/* 歌曲信息：上区（0 → 封面上沿）正中心 */
.song-info {
  position: absolute;
  left: 50%;
  /* 封面尺寸 min(44vh,44vw)，封面上沿 = 50vh - 封面高/2；上区中心 = 其一半 */
  top: calc(25vh - min(11vh, 11vw));
  transform: translate(-50%, -50%);
  width: 70%;
  max-width: 760px;
  text-align: center;
  font-size: 20px;
  font-weight: 600;
  color: var(--sp-fg);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  text-shadow: 0 1px 6px rgba(255, 255, 255, 0.35);
  z-index: 2;
}
.song-info .sep { margin: 0 12px; opacity: 0.5; }

/* 歌曲信息 / 歌词：桌面歌词风格的「取景框四角」（仅歌曲信息保留） */
.song-info::after {
  content: '';
  position: absolute;
  inset: -6px -14px;
  pointer-events: none;
  background:
    linear-gradient(to right, var(--sp-fg) 12px, transparent 0) 0 0 / 100% 2px no-repeat,
    linear-gradient(to left, var(--sp-fg) 12px, transparent 0) 100% 0 / 100% 2px no-repeat,
    linear-gradient(to bottom, var(--sp-fg) 12px, transparent 0) 0 0 / 2px 100% no-repeat,
    linear-gradient(to bottom, var(--sp-fg) 12px, transparent 0) 100% 0 / 2px 100% no-repeat,
    linear-gradient(to right, var(--sp-fg) 12px, transparent 0) 0 100% / 100% 2px no-repeat,
    linear-gradient(to top, var(--sp-fg) 12px, transparent 0) 0 100% / 2px 100% no-repeat,
    linear-gradient(to left, var(--sp-fg) 12px, transparent 0) 100% 100% / 100% 2px no-repeat,
    linear-gradient(to top, var(--sp-fg) 12px, transparent 0) 100% 100% / 2px 100% no-repeat;
  opacity: 0.55;
}

/* 歌词：下区（封面下沿 → 窗口底部）正中心 */
.lyrics {
  position: absolute;
  left: 50%;
  /* 封面下沿 = 50vh + 封面高/2；下区中心 = (封面下沿 + 100vh) / 2 */
  top: calc(75vh + min(11vh, 11vw));
  transform: translate(-50%, -50%);
  width: 70%;
  max-width: 760px;
  text-align: center;
  color: var(--sp-fg);
  text-shadow: 0 1px 6px rgba(255, 255, 255, 0.35);
  z-index: 2;
}
.lyric-current { display: grid; min-height: 1.5em; }
.lyric {
  grid-area: 1 / 1;
  margin: 0;
  line-height: 1.45;
  font-size: clamp(17px, 3vh, 28px);
  font-weight: 700;
  white-space: pre-line;
  overflow-wrap: anywhere;
  text-wrap: balance;
  max-height: 4.35em;
  overflow: hidden;
}
.lyric-next {
  margin: 0.45em 0 0;
  font-size: clamp(13px, 2vh, 18px);
  opacity: 0.64;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.lyric-line-enter-active, .lyric-line-leave-active {
  transition: opacity 180ms var(--motion-easing-standard), translate 180ms var(--motion-easing-enter);
}
.lyric-line-enter-from { opacity: 0; translate: 0 5px; }
.lyric-line-leave-to { opacity: 0; translate: 0 -5px; }
html[data-theme^="ornate-"] .lyric { font-family: Georgia, "Songti SC", SimSun, serif; }
html[data-theme^="ornate-"] :is(.lyric-line-enter-active, .lyric-line-leave-active) { transition-duration: 260ms; }
html[data-theme^="endfield-"] .lyric { font-family: Bahnschrift, "Segoe UI", "Microsoft YaHei", sans-serif; }
html[data-theme^="endfield-"] .lyric-line-enter-from { translate: -5px 0; }
html[data-theme^="endfield-"] .lyric-line-leave-to { translate: 5px 0; }
html[data-theme^="endfield-"] :is(.lyric-line-enter-active, .lyric-line-leave-active) { transition-duration: 135ms; }

/* 进入动画用 CSS @keyframes（不依赖 Vue 的 enter 类管理 / rAF），
   即使过渡被延迟或中断，元素也不会停留在 opacity:0。退出仍用 Transition。 */
/* 频谱页整体、背景、封面都不再做入场动画：
   封面飞行与背景渐显已由过场完成，这里是静态接管，避免二次动画（尤其在被过场遮住时白播）。 */
@keyframes sp-in {
  from { opacity: 0; transform: scale(1.03); }
  to { opacity: 1; transform: none; }
}

/* 切歌：封面 / 歌曲信息 / 歌词 内容切换过渡（:key 变化触发新节点重挂载 → CSS 动画自动播放） */
.cover img, .song-info, .lyrics {
  animation: sp-fadein var(--motion-duration-slow, 0.25s) var(--motion-easing-standard, ease);
}
@keyframes sp-fadein { from { opacity: 0; } to { opacity: 1; } }

/* 封面落位后信息单次淡入，逐行换词由 lyric-line 管理。 */
.spectrum-overlay :is(.song-info, .lyrics) { animation: sp-fadein 230ms var(--motion-easing-standard) both; }

/* 退出该页面：淡出 */
.sp-fade-leave-active {
  transition: opacity var(--motion-duration-slow, 0.25s) var(--motion-easing-standard, ease);
}
.sp-fade-leave-to { opacity: 0; }

/* ══ Ornate：频谱页——克制的四边蕾丝内衬（不叠加花/蝙蝠，保持频谱视觉身份） ══ */
html[data-theme^="ornate-"] .spectrum-overlay::before {
  content: '';
  position: absolute; inset: 10px;
  pointer-events: none;
  z-index: 5;
  background-image:
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(90deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px),
    repeating-linear-gradient(0deg, var(--border-color) 0 1px, transparent 1px 7px);
  background-repeat: no-repeat;
  background-size: 100% 3px, 100% 3px, 3px 100%, 3px 100%;
  background-position: 0 0, 0 100%, 0 0, 100% 0;
  opacity: 0;
  transition: opacity 0.9s var(--motion-easing-standard) 0.3s;
}
html[data-theme^="ornate-"] .spectrum-overlay::before {
  background: none;
  border: 3px double var(--ornate-gilt);
  opacity: 0.55;
}

html[data-theme^="ornate-"] .spectrum-overlay :is(.song-info, .lyrics) {
  animation: sp-fadein 420ms cubic-bezier(0.22, 1, 0.36, 1) both;
}
html[data-theme^="endfield-"] .spectrum-overlay :is(.song-info, .lyrics) {
  animation: sp-fadein 170ms cubic-bezier(0.4, 0, 0.2, 1) both;
}

@media (prefers-reduced-motion: reduce) {
  :is(.rhythm-frame__response, .cover-orbit) { display: none; }
  :is(.cover, .cover img, .cover .cover-bat) { transition: none; }
  .cover:hover { transform: translate(-50%, -50%); }
  .cover:hover img, .cover:hover .cover-bat { transform: none; }
  .cover .cover-dwell { animation-duration: 1ms; }
  .cover-dwell rect { animation: none; }
  .spectrum-overlay :is(.song-info, .lyrics, .cover img, .cf) {
    animation: none !important;
  }
  .spectrum-overlay :is(.lyric-line-enter-active, .lyric-line-leave-active) {
    transition: none !important;
  }
}
@keyframes spec-lace {
  0%   { background-position: 0 0, 0 100%, 0 0, 100% 0; }
  100% { background-position: 7px 0, -7px 100%, 0 -7px, 100% 7px; }
}
</style>
