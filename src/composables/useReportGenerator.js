// 听歌报告生成器 — Canvas 2D，3x 分辨率，黑白极简风
import {
  REPORT_TYPES, getReportPlayCounts, buildReportSongs, reportSubtitle, reportFilename,
  getPlayHistory, getReportSavePath, previousPeriodDate, isReportGenerated,
  getGeneratedReports, getReportRangeStart, getReportRangeEnd, markReportGenerated,
  summarizeListening, formatListeningTime,
} from '@/utils/report'
import { getListeningHistory } from '@/utils/listening-time'
import { getTheme, themeIsDark, themeArtworkStyle } from '@/constants/themes'
import { K_REPORT_AUTO } from '@/constants/storage-keys'

const SCALE = 3
let reportQueue = Promise.resolve()
let autoReportRevision = 0

export { getReportSavePath, setReportSavePath } from '@/utils/report'

export function enqueueReportTask(task) {
  const run = reportQueue.then(task)
  reportQueue = run.catch(() => {})
  return run
}

export async function saveReportBlob(path, report) {
  const base64 = await blobToBase64(report.blob)
  return !!(await window.electron?.saveReportFile?.(path, report.filename, base64))
}

export function isAutoReportEnabled() {
  return localStorage.getItem(K_REPORT_AUTO) !== 'false'
}

function collectReportPeriods(key, now, history, listening) {
  const periods = new Map()
  const cutoff = now.getTime()
  const getPeriod = timestamp => {
    const start = getReportRangeStart(key, new Date(timestamp))
    if (!Number.isFinite(start)) return null
    if (!periods.has(start)) periods.set(start, { date: new Date(start), plays: [], listening: [] })
    return periods.get(start)
  }
  const current = getPeriod(cutoff)
  for (const row of history) {
    if (row?.path && Number.isFinite(row.playAt) && row.playAt <= cutoff) getPeriod(row.playAt)?.plays.push(row)
  }
  for (const row of listening) {
    if (row.seconds > 0 && row.day <= cutoff) getPeriod(row.day)?.listening.push(row)
  }
  const tasks = [...periods.values()].sort((a, b) => b.date - a.date).map(period => {
    const previous = periods.get(getReportRangeStart(key, previousPeriodDate(key, period.date)))
    return {
      key, date: period.date, plays: period.plays, active: period === current,
      listening: previous ? [...previous.listening, ...period.listening] : period.listening,
    }
  })
  return tasks
}

export function queueAutomaticReports(songList, { finalPass = false } = {}) {
  if (finalPass) autoReportRevision++
  const revision = autoReportRevision
  return enqueueReportTask(async () => {
    const savePath = getReportSavePath()
    if (revision !== autoReportRevision || !isAutoReportEnabled() || !savePath) return
    const history = getPlayHistory()
    const listening = getListeningHistory()
    if (!history.length && !listening.length) return
    const theme = document.documentElement.dataset.themePack || document.documentElement.dataset.theme || 'light'
    const now = new Date()
    const tasks = REPORT_TYPES.flatMap(({ key }) => collectReportPeriods(key, now, history, listening))
    const reports = getGeneratedReports()
    // 先更新本期，再补齐仍有本地记录的历史周期。退出时仅保存本期。
    for (const { key, date, plays, listening: rows, active } of tasks.sort((a, b) => Number(b.active) - Number(a.active))) {
      if (revision !== autoReportRevision || !isAutoReportEnabled() || getReportSavePath() !== savePath) return
      if (finalPass && !active) break
      const filename = reportFilename(key, date)
      if (!active && isReportGenerated(filename, getReportRangeEnd(key, date), savePath, reports)) continue
      try {
        const report = await generateReportForType(key, songList, theme, 10, date, plays, rows)
        if (!report) continue
        const saved = await saveReportBlob(savePath, report)
        if (saved && !active) markReportGenerated(filename, savePath)
        if (!saved) console.warn('[report] 保存失败', filename)
      } catch (error) {
        console.warn('[report] 生成失败', filename, error)
      }
    }
  }).catch(error => console.warn('[report] 自动报告任务失败', error))
}

// Blob → Base64（分块，避免 String.fromCharCode(...大数组) 触发 RangeError）
export async function blobToBase64(blob) {
  const arrayBuffer = await blob.arrayBuffer()
  const uint8 = new Uint8Array(arrayBuffer)
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < uint8.length; i += CHUNK) {
    binary += String.fromCharCode.apply(null, uint8.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export async function generateReportBlob(songs, theme, title, subtitle, topN = 10, listening = null) {
  const played = songs
    .map(s => ({ ...s, _count: s.playCount || s._count || 0 }))
    .filter(s => s._count > 0)
    .sort((a, b) => b._count - a._count)
  const ranked = played.slice(0, topN)
  if (!ranked.length && !listening?.seconds) return null

  const isEndfield = themeArtworkStyle(theme) === 'endfield'
  const isDarkMode = theme === true || themeIsDark(theme)
  const variant = getTheme(theme)
  const palette = variant.palette
  const report = variant.surfaces?.report
  const bg = palette?.page ?? (isEndfield ? (isDarkMode ? '#191919' : '#f4f4f2') : (isDarkMode ? '#2c2c2c' : '#ffffff'))
  const cardBg = report?.background ?? palette?.panel ?? (isEndfield ? (isDarkMode ? '#222222' : '#ffffff') : (isDarkMode ? '#333333' : '#f8f8f8'))
  const fg = report?.foreground ?? palette?.text ?? (isEndfield ? (isDarkMode ? '#ededed' : '#161616') : (isDarkMode ? '#ffffff' : '#000000'))
  const border = report?.border ?? palette?.border ?? (isEndfield ? (isDarkMode ? '#b8ff3d' : '#161616') : (isDarkMode ? '#ffffff' : '#000000'))
  const sub    = isEndfield ? (isDarkMode ? '#a3a39d' : '#5c5c57') : (isDarkMode ? '#999999' : '#666666')

  const W = 640, pad = 24
  const headerH = 96
  const itemH = 40
  const listeningHeight = listening?.seconds ? 98 + 24 * Math.max(listening.artists.length, listening.albums.length) : 0

  // 计算总高度
  let logicalH = 24 + headerH + 16
  if (ranked.length) logicalH += ranked.length * itemH + 44
  if (listeningHeight) logicalH += listeningHeight + 16
  logicalH += 40 // 底部

  const canvas = document.createElement('canvas')
  canvas.width = W * SCALE
  canvas.height = logicalH * SCALE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('无法初始化听歌报告画布')
  ctx.scale(SCALE, SCALE)

  const FONT = '"Helvetica Neue", "PingFang SC", "Microsoft YaHei", sans-serif'

  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, logicalH)
  let y = 24

  // ── 头部卡片 ──
  ctx.fillStyle = cardBg
  ctx.fillRect(pad, y, W - pad * 2, headerH)
  ctx.strokeStyle = border; ctx.lineWidth = 2
  ctx.strokeRect(pad, y, W - pad * 2, headerH)

  ctx.fillStyle = fg; ctx.font = `bold 22px ${FONT}`
  ctx.fillText(title, pad + 20, y + 38)
  ctx.fillStyle = sub; ctx.font = `13px ${FONT}`
  ctx.fillText(subtitle, pad + 20, y + 60)

  const totalPlays = played.reduce((s, r) => s + r._count, 0)
  ctx.textAlign = 'right'
  ctx.fillStyle = fg; ctx.font = `bold 26px ${FONT}`
  ctx.fillText(String(totalPlays), W - pad - 20, y + 42)
  ctx.fillStyle = sub; ctx.font = `11px ${FONT}`
  ctx.fillText('\u603b\u64ad\u653e\u6b21\u6570', W - pad - 20, y + 62)
  ctx.textAlign = 'left'
  y += headerH + 16

  if (listeningHeight) {
    ctx.fillStyle = cardBg
    ctx.fillRect(pad, y, W - pad * 2, listeningHeight)
    ctx.strokeStyle = border
    ctx.strokeRect(pad, y, W - pad * 2, listeningHeight)
    ctx.fillStyle = fg
    ctx.font = `bold 16px ${FONT}`
    ctx.fillText(`实际收听 ${formatListeningTime(listening.seconds)}`, pad + 16, y + 28)
    ctx.fillStyle = sub
    ctx.font = `12px ${FONT}`
    if (listening.previousSeconds > 0) {
      const delta = listening.seconds - listening.previousSeconds
      const change = delta >= 0 ? '增加' : '减少'
      ctx.fillText(`上期 ${formatListeningTime(listening.previousSeconds)} · ${change} ${formatListeningTime(Math.abs(delta))}`,
        pad + 16, y + 49)
    }
    for (const [index, [heading, rows]] of [['艺人', listening.artists], ['专辑', listening.albums]].entries()) {
      const x = pad + 16 + index * 288
      if (!rows.length) continue
      ctx.fillStyle = fg
      ctx.fillText(heading, x, y + 76)
      ctx.fillStyle = sub
      rows.forEach(([label, seconds], row) => {
        ctx.fillText(`${row + 1}. ${label} · ${formatListeningTime(seconds)}`, x, y + 100 + row * 24, 263)
      })
    }
    y += listeningHeight + 16
  }

  // ── 列表卡片 ──
  if (ranked.length) {
  const listH = ranked.length * itemH + 44
  ctx.fillStyle = cardBg
  ctx.fillRect(pad, y, W - pad * 2, listH)
  ctx.strokeStyle = border; ctx.lineWidth = 2
  ctx.strokeRect(pad, y, W - pad * 2, listH)

  const lx = pad + 16; let ly = y + 28
  ctx.fillStyle = sub; ctx.font = `10px monospace`
  ctx.fillText('#', lx, ly)
  ctx.fillText('TITLE', lx + 28, ly)
  ctx.textAlign = 'right'
  ctx.fillText('PLAYS', W - pad - 16, ly)
  ctx.textAlign = 'left'

  ctx.strokeStyle = isEndfield ? '#5a5a55' : (isDarkMode ? '#555' : '#d0d0d0'); ctx.lineWidth = 1
  ctx.beginPath(); ctx.moveTo(lx, ly + 6); ctx.lineTo(W - pad - 16, ly + 6); ctx.stroke()

  ly += 14
  ranked.forEach((s, i) => {
    const rowY = ly + i * itemH + 10

    ctx.fillStyle = sub; ctx.font = `12px monospace`
    ctx.fillText(String(i + 1), lx, rowY)

    const nm = s.name.length > 20 ? s.name.substring(0, 19) + '\u2026' : s.name
    ctx.fillStyle = fg; ctx.font = `13px ${FONT}`
    ctx.fillText(nm, lx + 28, rowY - 1)

    const art = (s.singer || '').length > 16 ? (s.singer || '').substring(0, 15) + '\u2026' : (s.singer || '')
    ctx.fillStyle = sub; ctx.font = `11px ${FONT}`
    ctx.fillText(art, lx + 28, rowY + 14)

    ctx.fillStyle = fg; ctx.font = `bold 12px monospace`
    ctx.textAlign = 'right'
    ctx.fillText(String(s._count), W - pad - 16, rowY)
    ctx.textAlign = 'left'
  })
  y += listH + 16
  }

  // ── 底部 ──
  y += 8
  ctx.fillStyle = sub; ctx.font = `10px ${FONT}`
  ctx.textAlign = 'center'
  ctx.fillText(`Rhizome \u00b7 ${new Date().toLocaleDateString('zh-CN')}`, W / 2, y)
  ctx.textAlign = 'left'

  return new Promise(resolve => canvas.toBlob(blob => resolve(blob), 'image/png'))
}

// 生成指定类型（日/周/月/年）的报告：按时间范围统计播放记录 → 生成 PNG
// 返回 { blob, filename }；范围内无播放数据时返回 null
// date 可传入任意日期，用于补历史周期（默认当前时间）
export async function generateReportForType(type, songList, theme, topN = 10, date = new Date(), history, listening = getListeningHistory()) {
  const t = REPORT_TYPES.find(item => item.key === type)
  if (!t) return null
  const countMap = getReportPlayCounts(type, date, history)
  const songs = buildReportSongs(songList, countMap)
  const summary = summarizeListening(type, date, listening, songList)
  if (!songs.length && !summary.seconds) return null

  const blob = await generateReportBlob(songs, theme, t.title, reportSubtitle(type, date), topN, summary)
  if (!blob) throw new Error('无法编码听歌报告 PNG')
  return { blob, filename: reportFilename(type, date) }
}
