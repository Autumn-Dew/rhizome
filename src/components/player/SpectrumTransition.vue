<template>
  <Teleport to="body">
    <div v-if="active" class="st-root" :class="'st-' + scene.style"
         :style="{ '--st-flight-time': scene.duration + 'ms', '--st-flight-easing': scene.easing,
                   '--st-surface': theme.surfaces?.immersive?.background }">
      <!-- 背景：封面铺满 + 模糊（与频谱页一致），渐显 -->
      <div class="st-bg" :class="{ on: expanded }" :style="bgStyle"></div>
      <div class="st-mask" :class="{ on: expanded }"></div>

      <!-- 几何引擎：线 / 框 / 环 / 核心 四种视觉语言 -->
      <canvas ref="cv" class="st-lines"></canvas>

      <!-- 核心：飞行封面（共享元素 FLIP + 透视推进） -->
      <div class="st-fly" :style="flyStyle">
        <img v-if="coverUrl" :src="coverUrl" alt="cover" />
        <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor">
          <circle cx="12" cy="12" r="10" stroke-width="2" />
          <circle cx="12" cy="12" r="3" stroke-width="2" />
        </svg>
      </div>
    </div>
  </Teleport>
</template>

<script setup>
/**
 * SpectrumTransition — Rhizome「音乐界面重构」转场
 *
 * 视觉语言统一为四种元素：线(信息/轨迹/歌词) · 框(页面结构) · 环(扫描/旋转) · 核心(封面)。
 *
 * 进入（in）＝ UI → 线 → 框 → 环 → 核心 → 封面屏保
 *   0.00–0.17 克制：核心轻微响应（轮廓线 + 一道极细扫描弧）
 *   0.17–0.39 解构：详情页 UI 被解析成几何线条（真实 DOM 由 SongDetail 折叠淡出）
 *   0.39–0.72 重组：线/框/环围绕核心分层重组（内环+刻度 / 中弧+六边形+轨道 / 外框+长线+节点）
 *   0.72–0.89 收束：环停、半径收缩、结构向核心汇聚（慢→快→高速）
 *   0.89–0.94 极简：线条快速消失，只剩核心
 *   0.94–1.00 接管：核心扩大占满屏幕 → emit('done')
 * 退出（out）＝ 核心 → 环 → 框 → 线 → UI（同样的元素，时间与聚合方向镜像）
 */
import { ref, computed, watch, onUnmounted, nextTick } from 'vue'
import { useGlobalTheme } from '@/composables/useGlobalTheme'
import { themeArtworkStyle } from '@/constants/themes'
import { createThemeFlow, fillFlowMarker, strokeFlow } from '@/utils/theme-flow'

const props = defineProps({
  active: { type: Boolean, default: false },
  coverUrl: { type: String, default: '' },
  // 详情页封面起始矩形
  fromRect: { type: Object, default: null },
  // 'in' | 'out'
  mode: { type: String, default: 'in' },
  // 详情页各 UI 区域矩形：{ root, header, controls, progress, lyrics }
  layoutRects: { type: Object, default: null },
})
const emit = defineEmits(['done', 'reveal'])

const scenes = {
  classic: { style: 'classic', duration: 395, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  ornate: { style: 'ornate', duration: 405, easing: 'cubic-bezier(0.19, 1, 0.22, 1)' },
  endfield: { style: 'endfield', duration: 380, easing: 'cubic-bezier(0.48, 0, 0.18, 1)' },
  cockpit: { style: 'cockpit', duration: 375, easing: 'cubic-bezier(0.22, 0.75, 0.25, 1)' },
  archive: { style: 'archive', duration: 440, easing: 'cubic-bezier(0.32, 0.82, 0.28, 1)' },
}
const { isDark, themeId, theme } = useGlobalTheme()
const scene = ref(scenes.classic)

const expanded = ref(false)
let tReveal = null
let tDone = null
let tStart = null
let runId = 0

const bgStyle = computed(() =>
  props.coverUrl ? { backgroundImage: `url("${props.coverUrl}")` } : {})

/* ==================== 几何引擎（Canvas） ==================== */
const cv = ref(null)
let raf = null
let watchdog = null
let startTs = 0
let lastTick = 0
let drawing = false
let dpr = 1
let streams = []

const clamp01 = (x) => Math.max(0, Math.min(1, x))
const seg = (t, a, b) => clamp01((t - a) / (b - a))
const easeOut = (x) => 1 - Math.pow(1 - x, 3)
const easeIn = (x) => x * x * x
const lerp = (a, b, p) => a + (b - a) * p
const TAU = Math.PI * 2

/** 主题反色（浅色主题深线 / 深色主题浅线） */
function inkRGB() {
  if (scene.value.style === 'archive') {
    const ink = theme.value.palette?.accent ?? (isDark.value ? '#ffb06b' : '#9f3c1d')
    return ink.slice(1).match(/../g).map(channel => parseInt(channel, 16)).join(',')
  }
  if (scene.value.style === 'ornate') return isDark.value ? '198,210,224' : '73,89,109'
  if (scene.value.style === 'endfield') return isDark.value ? '184,255,61' : '22,22,22'
  if (scene.value.style === 'cockpit') return isDark.value ? '81,198,186' : '23,107,100'
  return isDark.value ? '240,240,244' : '16,16,20'
}

// 时间轴分界
const T = { calm: 0.17, decode: 0.39, reorganize: 0.72, converge: 0.89, minimal: 0.94 }

function resizeCanvas() {
  const c = cv.value
  if (!c) return
  const r = c.getBoundingClientRect()
  if (!r.width || !r.height) return
  dpr = Math.min(window.devicePixelRatio || 1, 2)
  c.width = Math.max(1, Math.round(r.width * dpr))
  c.height = Math.max(1, Math.round(r.height * dpr))
  const width = c.width / dpr
  const height = c.height / dpr
  const edge = Math.min(width, height) * 0.22 + 10
  streams = createThemeFlow(scene.value.style, width, height, edge, edge)
}

/** 把矩形画成「四条边各自从角向中点生长」的框（框的视觉语言） */
function rectFromCorners(ctx, x, y, w, h, p, segs = 8) {
  const hw = (w / 2) * p, hh = (h / 2) * p
  const steps = segs
  for (let i = 0; i < steps; i++) {
    const s0 = i / steps, s1 = (i + 1) / steps * p
    const a0 = Math.min(s0 * p, p), a1 = s1
    if (a1 <= a0) continue
    // 上/下：从两端向中心
    ctx.beginPath(); ctx.moveTo(x + w * a0, y); ctx.lineTo(x + w * a1, y); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + w - w * a0, y); ctx.lineTo(x + w - w * a1, y); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + w * a0, y + h); ctx.lineTo(x + w * a1, y + h); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + w - w * a0, y + h); ctx.lineTo(x + w - w * a1, y + h); ctx.stroke()
    // 左/右：从两端向中心
    ctx.beginPath(); ctx.moveTo(x, y + h * a0); ctx.lineTo(x, y + h * a1); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x, y + h - h * a0); ctx.lineTo(x, y + h - h * a1); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + w, y + h * a0); ctx.lineTo(x + w, y + h * a1); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(x + w, y + h - h * a0); ctx.lineTo(x + w, y + h - h * a1); ctx.stroke()
  }
}

/** 水平线（两端向中心生长） */
function hLine(ctx, cx, y, full, p) {
  const half = (full / 2) * p
  ctx.beginPath(); ctx.moveTo(cx - half, y); ctx.lineTo(cx + half, y); ctx.stroke()
}

/** 不完整圆弧 */
function arc(ctx, cx, cy, r, a0, a1) {
  ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke()
}

function drawStreams(ctx, t, ink) {
  const envelope = Math.sin(Math.PI * t)
  if (envelope < 0.015) return
  ctx.save()
  ctx.lineWidth = 0.85
  ctx.strokeStyle = `rgb(${ink})`
  const accent = scene.value.style === 'cockpit'
    ? (isDark.value ? '#f7cc58' : '#755106')
    : ctx.strokeStyle
  for (const stream of streams) {
    const travel = seg(t, stream.lag, stream.lag + 0.51)
    ctx.globalAlpha = envelope * (stream.lead ? 0.34 : 0.19)
    strokeFlow(ctx, stream)
    if (!stream.lead || travel <= 0 || travel >= 1) continue
    const progress = stream.direction > 0 ? travel : 1 - travel
    ctx.globalAlpha = 0.79 * envelope * Math.sin(Math.PI * travel)
    ctx.fillStyle = stream.direction > 0 ? accent : ctx.strokeStyle
    fillFlowMarker(ctx, stream, progress, stream.marker === 'pearl' ? 2 : 1.65)
  }
  ctx.restore()
}

/**
 * 一帧绘制。t ∈ [0,1]。out 模式对 t 取镜像。
 */
function draw(tRaw) {
  const c = cv.value
  if (!c) return
  const t = props.mode === 'out' ? 1 - tRaw : tRaw
  const ctx = c.getContext('2d')
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  const w = c.width / dpr
  const h = c.height / dpr
  ctx.clearRect(0, 0, w, h)
  ctx.lineWidth = 1
  const ink = inkRGB()
  const L = (a) => `rgba(${ink},${a})`

  const cx = w / 2
  const cy = h / 2
  const coreSize = Math.min(h * 0.44, w * 0.44)
  const R = coreSize / 2
  drawStreams(ctx, t, ink)

  if (scene.value.style === 'archive') {
    const capture = easeOut(seg(t, 0.04, 0.59))
    const fold = easeIn(seg(t, 0.51, 0.94))
    const energy = Math.sin(Math.PI * t)
    for (let layer = -1; layer <= 1; layer++) {
      const offset = layer * R * (0.66 - fold * 0.64)
      const halfWidth = R * (1.18 + (1 - fold) * 0.27)
      const halfHeight = R * (0.63 + fold * 0.4)
      const left = cx - halfWidth - offset - R * 0.49 * (1 - capture)
      const top = cy - halfHeight + offset
      const right = left + 2 * halfWidth
      const bottom = top + 2 * halfHeight
      const tab = 0.44 * halfWidth
      ctx.strokeStyle = L(energy * (layer === 0 ? 0.9 : 0.48) * capture)
      ctx.setLineDash(layer === 0 ? [] : [6, 3])
      ctx.beginPath()
      ctx.moveTo(left, bottom)
      ctx.lineTo(left, top)
      ctx.lineTo(left + tab, top)
      ctx.lineTo(left + tab + 12, top + 10)
      ctx.lineTo(right, top + 10)
      ctx.lineTo(right, bottom)
      ctx.closePath()
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = L(energy * 0.72 * capture)
      for (let mark = 0; mark < 4; mark++) {
        ctx.fillRect(right - 17 - mark * 6, bottom - 8, 2, 3 + mark * 1.5)
      }
    }
    const stamp = Math.sin(Math.PI * seg(t, 0.45, 0.89))
    ctx.strokeStyle = L(stamp * 0.8)
    ctx.strokeRect(cx - R * 0.24, cy - R * 0.24, R * 0.48, R * 0.48)
    return
  }

  if (scene.value.style === 'cockpit') {
    const acquire = easeOut(seg(t, 0.04, 0.5))
    const settle = easeOut(seg(t, 0.46, 0.88))
    const visibility = Math.sin(Math.PI * t)
    const ring = R * lerp(1.49, 1.14, settle)
    ctx.strokeStyle = L(0.8 * visibility)
    for (let i = 0; i < 4; i++) {
      const angle = i * Math.PI / 2 + Math.PI / 9
      arc(ctx, cx, cy, ring, angle, angle + acquire * Math.PI * 0.34)
      arc(ctx, cx, cy, ring + 12, angle + 0.13, angle + 0.13 + acquire * Math.PI * 0.19)
    }
    for (const side of [-1, 1]) {
      const y = cy + side * (ring * 0.46)
      const near = cx + side * ring * 0.95
      const far = cx + side * Math.min(w * 0.45, ring * 2.05)
      const end = lerp(near, far, acquire)
      ctx.beginPath()
      ctx.moveTo(near, y)
      ctx.lineTo(lerp(near, end, 0.32), y - side * 19)
      ctx.lineTo(end, y - side * 19)
      ctx.stroke()
      ctx.fillStyle = `rgba(${isDark.value ? '247,204,88' : '117,81,6'},${settle * visibility})`
      ctx.fillRect(near - 2, y - 3, 4, 6)
    }
    return
  }

  if (scene.value.style === 'ornate') {
    const weave = easeOut(seg(t, 0.13, 0.61))
    const gather = easeIn(seg(t, 0.53, 0.9))
    const strength = Math.sin(Math.PI * t) * (1 - seg(t, 0.82, 0.97))
    const radius = R * lerp(1.68, 1.08, gather)
    const stitch = easeOut(seg(t, 0.03, 0.37))
    ctx.strokeStyle = L(0.42 * (1 - gather) * stitch)
    for (const [index, rect] of [props.layoutRects?.header, props.layoutRects?.progress,
      props.layoutRects?.lyrics].entries()) {
      if (!rect) continue
      const sign = index % 2 ? -1 : 1
      const y = rect.top + rect.height / 2
      const x = rect.left + rect.width / 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.bezierCurveTo(x + sign * radius * stitch, y, cx + sign * radius,
        cy - radius * 0.7, lerp(x, cx + sign * radius, stitch), lerp(y, cy, stitch))
      ctx.stroke()
    }
    ctx.strokeStyle = L(0.7 * strength)
    for (const offset of [0, 8, 17]) {
      for (const angle of [-0.7, Math.PI - 0.7]) {
        ctx.beginPath()
        ctx.ellipse(cx, cy, (radius + offset) * 1.36, radius + offset, -0.22,
          angle, angle + weave * Math.PI)
        ctx.stroke()
      }
    }
    const pearls = Math.floor(20 * weave)
    ctx.fillStyle = L(0.82 * strength)
    ctx.beginPath()
    for (let i = 0; i < pearls; i++) {
      const angle = i * TAU / 20 + gather * 0.32
      const x = cx + Math.cos(angle) * radius * 1.3
      const y = cy + Math.sin(angle) * radius
      const dot = i % 5 === 0 ? 3 : 1.5
      ctx.moveTo(x + dot, y)
      ctx.arc(x, y, dot, 0, TAU)
    }
    ctx.fill()
    ctx.strokeStyle = L(0.55 * strength)
    for (const side of [-1, 1]) {
      const tail = radius * lerp(1.8, 1.18, gather)
      ctx.beginPath()
      ctx.moveTo(cx + side * tail, cy - radius * 0.5)
      ctx.bezierCurveTo(cx + side * tail * 0.9, cy - radius, cx + side * radius * 0.3,
        cy + radius * 0.8, cx + side * radius * weave, cy + radius * 0.7)
      ctx.stroke()
    }
    return
  }

  if (scene.value.style === 'endfield') {
    const lock = easeOut(seg(t, 0.2, 0.68))
    const collapse = seg(t, 0.74, 0.96)
    const pad = lerp(72, 8, lock)
    const half = R + pad
    const tick = lerp(8, 28, lock)
    const opacity = Math.sin(Math.PI * t) * (1 - collapse)
    const acquire = easeOut(seg(t, 0.04, 0.34))
    ctx.strokeStyle = L(0.48 * acquire * (1 - lock))
    for (const rect of [props.layoutRects?.header, props.layoutRects?.controls,
      props.layoutRects?.lyrics]) {
      if (!rect) continue
      const x = rect.left + rect.width / 2
      const y = rect.top + rect.height / 2
      const bend = lerp(x, cx, 0.55)
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(lerp(x, bend, acquire), y)
      ctx.lineTo(lerp(x, bend, acquire), lerp(y, cy, acquire))
      ctx.stroke()
    }
    ctx.strokeStyle = L(0.85 * opacity)
    ctx.beginPath()
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const x = cx + sx * half
        const y = cy + sy * half
        ctx.moveTo(x - sx * tick, y)
        ctx.lineTo(x, y)
        ctx.lineTo(x, y - sy * tick)
      }
    }
    for (let i = -6; i <= 6; i++) {
      const x = cx + i * half / 7
      const len = i % 3 === 0 ? 8 : 4
      for (const sign of [-1, 1]) {
        const y = cy + sign * (half + 8)
        ctx.moveTo(x, y)
        ctx.lineTo(x, y + sign * len * lock)
      }
    }
    ctx.stroke()
    ctx.fillStyle = L(0.75 * opacity)
    for (const side of [-1, 1]) {
      for (let i = 0; i < Math.floor(lock * 5); i++) {
        ctx.fillRect(cx + side * (half + 6), cy - 22 + i * 10, 4, 5)
      }
    }
    return
  }

  // 阶段进度
  const pCalm = seg(t, 0, T.calm)
  const pDecode = seg(t, T.calm, T.decode)
  const pReorg = seg(t, T.reorganize, 1)
  const pConv = seg(t, T.reorganize, T.converge)
  const pMin = seg(t, T.converge, T.minimal)
  // 收束位移（慢→快）+ 极简淡出
  const conv = easeIn(pConv)
  const fade = 1 - easeOut(pMin)
  // 结构整体不透明度：从「解构」阶段就渐显（此前 vis 只在重组阶段才 >0，导致前 350ms 全空）
  const vis = Math.min(easeOut(Math.max(pDecode, pReorg)), fade)

  /* ---------- 框：页面结构（外框 + UI 区域框） ---------- */
  const rects = props.layoutRects
  const rootR = rects && rects.root
  if (rootR && vis > 0.01) {
    // 页面边缘 → 极细矩形框（从四角向中心延展），并随收束向核心缩拢
    const k = conv
    const x = lerp(6, cx - R * 0.9, k)
    const y = lerp(6, cy - R * 0.9, k)
    const fw = lerp(w - 12, R * 1.8, k)
    const fh = lerp(h - 12, R * 1.8, k)
    ctx.strokeStyle = L(0.52 * vis)
    rectFromCorners(ctx, x, y, fw, fh, Math.min(1, pDecode * 0.6 + pReorg), 4)
  }

  /* ---------- 线：UI 元素被解析成的几何线条 ---------- */
  if (rects && vis > 0.01) {
    ctx.strokeStyle = L(0.82 * vis)
    // 标题 → 一条水平线（line）
    if (rects.header) {
      const r = rects.header
      const ty = lerp(r.top + r.height * 0.4, cy - R * 0.42, conv)
      const tx = cx // 水平居中于屏幕/封面中心
      hLine(ctx, tx, ty, Math.min(r.width * 0.9, 420) * Math.max(pDecode, conv), 1)
    }
    // 艺术家 → 短线段 + 小节点
    if (rects.header) {
      const r = rects.header
      const ay = lerp(r.top + r.height * 0.78, cy - R * 0.3, conv)
      const ax = cx // 水平居中于屏幕/封面中心
      const len = 90 * Math.max(pDecode, conv)
      ctx.strokeStyle = L(0.7 * vis)
      ctx.beginPath(); ctx.moveTo(ax - len / 2, ay); ctx.lineTo(ax + len / 2, ay); ctx.stroke()
      ctx.beginPath(); ctx.arc(ax, ay, 2, 0, TAU); ctx.stroke()
    }
    // 播放控制 → 圆弧与几何轨道
    if (rects.controls) {
      const r = rects.controls
      const ox = lerp(r.left + r.width / 2, cx, conv)
      const oy = lerp(r.top + r.height / 2, cy + R * 1.25, conv)
      const rr = lerp(Math.min(r.height, r.width) * 0.32, R * 0.5, conv)
      ctx.strokeStyle = L(0.8 * vis)
      arc(ctx, ox, oy, rr, -Math.PI * 0.8, -Math.PI * 0.2)
      arc(ctx, ox, oy, rr, Math.PI * 0.2, Math.PI * 0.8)
    }
    // 进度条 → 细长轨道（line）
    if (rects.progress) {
      const r = rects.progress
      const py = lerp(r.top + r.height * 0.5, cy + R * 0.6, conv)
      const pw = lerp(r.width * 0.8, R * 1.4, conv) * Math.max(pDecode, conv)
      ctx.strokeStyle = L(0.66 * vis)
      ctx.beginPath(); ctx.moveTo(cx - pw / 2, py); ctx.lineTo(cx + pw / 2, py); ctx.stroke()
      ctx.beginPath(); ctx.arc(cx - pw / 2, py, 2, 0, TAU); ctx.stroke()
      ctx.beginPath(); ctx.arc(cx + pw / 2, py, 2, 0, TAU); ctx.stroke()
    }
    // 歌词 → 多组极细平行线
    if (rects.lyrics) {
      const r = rects.lyrics
      const gx = cx // 水平居中于屏幕/封面中心
      const gy = lerp(r.top + r.height * 0.5, cy + R * 1.05, conv)
      const gw = lerp(r.width * 0.8, R * 1.6, conv)
      const n = 6
      for (let i = 0; i < n; i++) {
        const yy = gy + (i - (n - 1) / 2) * 7
        const a = (0.55 - Math.abs(i - (n - 1) / 2) * 0.07) * vis
        ctx.strokeStyle = L(a)
        const len = gw * (0.6 + 0.4 * ((i * 37) % 100) / 100) * Math.max(pDecode, conv)
        ctx.beginPath(); ctx.moveTo(gx - len / 2, yy); ctx.lineTo(gx + len / 2, yy); ctx.stroke()
      }
    }
  }

  /* ---------- 核心：封面轮廓 + 扫描（阶段 1 的克制响应） ---------- */
  if (pCalm > 0) {
    ctx.strokeStyle = L(0.55 * pCalm * fade)
    const s = R * 1.06
    rectFromCorners(ctx, cx - s, cy - s, s * 2, s * 2, easeOut(pCalm), 3)
    // 一道极细扫描弧，短暂扫过
    const sweep = easeOut(pCalm) * TAU
    ctx.strokeStyle = L(0.5 * pCalm * fade)
    arc(ctx, cx, cy, R * 1.18, -Math.PI / 2, -Math.PI / 2 + sweep)
  }

  /* ---------- 环：围绕核心的多层结构 ---------- */
  if (vis > 0.01) {
    const grow = Math.max(pReorg, 0.0001)
    // 内层：小圆环 + 精密刻度
    const r0 = lerp(R * 1.35, R * 1.1, conv) * (0.6 + 0.4 * easeOut(grow))
    ctx.strokeStyle = L(0.8 * vis)
    arc(ctx, cx, cy, r0, 0, TAU)
    const spin0 = t * 0.6
    ctx.strokeStyle = L(0.7 * vis)
    for (let i = 0; i < 36; i++) {
      const a = spin0 + (i / 36) * TAU
      const t0 = r0 - 5, t1 = r0 - (i % 3 === 0 ? 11 : 8)
      ctx.beginPath()
      ctx.moveTo(cx + Math.cos(a) * t0, cy + Math.sin(a) * t0)
      ctx.lineTo(cx + Math.cos(a) * t1, cy + Math.sin(a) * t1)
      ctx.stroke()
    }
    // 中层：不完整圆弧 + 六边形 + 轨道
    const r1 = lerp(R * 1.75, R * 1.35, conv) * (0.55 + 0.45 * easeOut(grow))
    const spin1 = -t * 0.45
    ctx.strokeStyle = L(0.75 * vis)
    arc(ctx, cx, cy, r1, spin1, spin1 + Math.PI * 1.35)
    arc(ctx, cx, cy, r1, spin1 + Math.PI, spin1 + Math.PI * 1.5)
    // 六边形
    ctx.strokeStyle = L(0.68 * vis)
    const hr = r1 * 0.86
    ctx.beginPath()
    for (let i = 0; i <= 6; i++) {
      const a = spin1 * 0.5 + (i / 6) * TAU
      const px = cx + Math.cos(a) * hr, py = cy + Math.sin(a) * hr
      i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)
    }
    ctx.stroke()
    // 轨道（椭圆）
    ctx.strokeStyle = L(0.55 * vis)
    ctx.beginPath()
    ctx.ellipse(cx, cy, r1 * 1.25, r1 * 0.55, t * 0.35, 0, TAU)
    ctx.stroke()
    // 外层：长线 + 少量节点（局部聚集，不是均匀放射）
    const r2 = lerp(R * 2.3, R * 1.7, conv) * (0.5 + 0.5 * easeOut(grow))
    ctx.strokeStyle = L(0.55 * vis)
    const clamp = [[-0.75, -0.35], [-0.15, 0.2], [0.5, 0.9], [1.2, 1.55]]
    for (const [a0, a1] of clamp) {
      const aa = t * 0.22 + a0
      arc(ctx, cx, cy, r2, aa, aa + (a1 - a0))
    }
    ctx.strokeStyle = L(0.78 * vis)
    for (const ang of [0.4, 1.9, 3.3, 5.1]) {
      const px = cx + Math.cos(ang + t * 0.2) * r2
      const py = cy + Math.sin(ang + t * 0.2) * r2
      ctx.beginPath(); ctx.arc(px, py, 2.2, 0, TAU); ctx.stroke()
    }
  }

  // 核心到极简阶段：只剩封面（线条已随 fade 消失）
}

function step() {
  lastTick = performance.now()
  const t = clamp01((performance.now() - startTs) / scene.value.duration)
  try { draw(t) } catch (e) { console.warn('[SpectrumTransition] draw error:', e) }
}
function loop() { step(); if (drawing) raf = requestAnimationFrame(loop) }

function startDraw() {
  drawing = true
  startTs = performance.now()
  lastTick = startTs
  if (cv.value) cv.value.style.opacity = '1'
  resizeCanvas()
  step()
  raf = requestAnimationFrame(loop)
  watchdog = setInterval(() => {
    if (!drawing) { clearInterval(watchdog); watchdog = null; return }
    if (performance.now() - lastTick > 150) step()
  }, 100)
}
function stopDraw() {
  drawing = false
  if (raf) { cancelAnimationFrame(raf); raf = null }
  if (watchdog) { clearInterval(watchdog); watchdog = null }
}

/* ==================== 核心（封面）共享元素 ==================== */
function finalSize() {
  if (typeof window === 'undefined') return 320
  return Math.min(window.innerHeight * 0.44, window.innerWidth * 0.44)
}
const offStyle = computed(() => {
  const r = props.fromRect
  if (!r || !r.width || !r.height || typeof window === 'undefined') return { transform: 'scale(1)' }
  const cx = window.innerWidth / 2
  const cy = window.innerHeight / 2
  const dx = r.left + r.width / 2 - cx
  const dy = r.top + r.height / 2 - cy
  const s = r.width / finalSize()
  const perspective = scene.value.style === 'classic' ? ' rotateX(12deg) translateZ(-200px)' : ''
  return { transform: `translate(${dx}px, ${dy}px) scale(${s})${perspective}` }
})
const centerStyle = computed(() => ({ transform: 'translate(0, 0) scale(1) rotateX(0deg) translateZ(0px)' }))
const flyStyle = computed(() => {
  // in：expanded false→true（详情页位置 → 居中）
  // out：expanded true→false（居中 → 详情页位置），与进入严格镜像
  const atOff = !expanded.value
  return atOff ? offStyle.value : centerStyle.value
})

async function start() {
  const id = ++runId
  scene.value = scenes[themeArtworkStyle(themeId.value, 'immersiveTransition')]
  expanded.value = props.mode === 'out'
  await nextTick()
  if (id !== runId || !props.active) return
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    if (props.mode === 'in') emit('reveal')
    emit('done')
    return
  }
  tStart = setTimeout(() => {
    expanded.value = !expanded.value
    startDraw()
    if (props.mode === 'in') tReveal = setTimeout(() => emit('reveal'), scene.value.duration)
    tDone = setTimeout(() => emit('done'), scene.value.duration + 16)
  }, 16)
}
function stop() {
  runId++
  for (const t of [tReveal, tDone, tStart]) if (t) clearTimeout(t)
  tReveal = tDone = tStart = null
  stopDraw()
}

// immediate：组件常由 v-if 在 active 已为 true 时挂载
watch(() => props.active, (v) => { if (v) start(); else stop() }, { immediate: true })
onUnmounted(stop)
</script>

<style scoped>
.st-root {
  position: fixed;
  inset: 0;
  z-index: 4100;
  overflow: hidden;
  perspective: 1600px;
  perspective-origin: 50% 46%;
  animation: st-root-in 0.3s cubic-bezier(0.22, 1, 0.36, 1) both;
}
@keyframes st-root-in {
  from { background-color: transparent; }
  to { background-color: var(--st-surface, rgb(var(--st-surface-rgb, var(--immersive-surface-rgb, 233, 233, 236)))); }
}
html[data-theme="cockpit-dark"] .st-cockpit { --st-surface-rgb: 9, 11, 12; }
html[data-theme="endfield-dark"] .st-endfield { --st-surface-rgb: 25, 25, 25; }
html[data-theme="ornate-dark"] .st-ornate { --st-surface-rgb: 28, 35, 44; }

.st-bg {
  position: absolute;
  inset: -8%;
  background-size: cover;
  background-position: center;
  filter: blur(64px) brightness(var(--immersive-cover-brightness, 1.15)) saturate(1.25);
  transform: scale(1.12);
  opacity: 0;
  transition: opacity var(--st-flight-time) ease;
}
.st-bg.on { opacity: 1; }

.st-mask {
  position: absolute;
  inset: 0;
  background: var(--immersive-wash, rgba(255, 255, 255, 0.55));
  opacity: 0;
  transition: opacity var(--st-flight-time) ease;
}
.st-mask.on { opacity: 1; }

.st-lines {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

/* 核心：封面（共享元素） */
.st-fly {
  position: absolute;
  left: 50%;
  top: 50%;
  width: min(44vh, 44vw);
  height: min(44vh, 44vw);
  margin: calc(min(44vh, 44vw) / -2) 0 0 calc(min(44vh, 44vw) / -2);
  overflow: hidden;
  background: rgba(255, 255, 255, 0.35);
  box-shadow: 0 22px 60px rgba(0, 0, 0, 0.28);
  display: flex;
  align-items: center;
  justify-content: center;
  transform-origin: center center;
  transform-style: preserve-3d;
  backface-visibility: hidden;
  transition: transform var(--st-flight-time) var(--st-flight-easing);
}
.st-ornate .st-fly { outline: 1px solid var(--ornate-gilt); outline-offset: 4px; }
.st-endfield .st-fly { outline: 2px solid var(--ef-trace); outline-offset: 2px; }
.st-cockpit .st-fly { outline: 1px solid var(--hud-trace); outline-offset: 3px; }
.st-archive .st-fly { outline: 1px solid var(--skin-accent); outline-offset: 5px; }
.st-archive .st-fly svg { stroke: var(--text-primary); }
.st-fly img { width: 100%; height: 100%; object-fit: cover; }
.st-fly svg { width: 30%; height: 30%; stroke: #333; }
html[data-theme="dark"] .st-classic .st-fly svg { stroke: #f1f1f4; }
</style>
