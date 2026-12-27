// 播放记录报告：时间范围与统计纯函数（供手动生成与启动自动生成复用）
import { K_PLAY_HISTORY_FULL, K_REPORT_PATH, K_REPORT_GENERATED } from '@/constants/storage-keys'

// 报告类型元数据（顺序即设置页展示顺序）
export const REPORT_TYPES = [
  { key: 'daily', label: '日报', title: 'Rhizome 日报' },
  { key: 'weekly', label: '周报', title: 'Rhizome 周报' },
  { key: 'monthly', label: '月报', title: 'Rhizome 月报' },
  { key: 'yearly', label: '年报', title: 'Rhizome 年报' },
]

const REPORT_TYPE_KEYS = REPORT_TYPES.map((t) => t.key)

export function isReportType(key) {
  return REPORT_TYPE_KEYS.includes(key)
}

// 计算某类型报告的时间范围起点（毫秒时间戳）：
// daily → 当天 0 点；weekly → 本周一 0 点；monthly → 本月 1 号 0 点；yearly → 本年 1 月 1 日 0 点
export function getReportRangeStart(type, now = new Date()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (type === 'daily') return start.getTime()
  if (type === 'weekly') {
    const day = start.getDay() || 7 // 周一=1 ... 周日=7
    start.setDate(start.getDate() - day + 1)
    return start.getTime()
  }
  if (type === 'monthly') {
    start.setDate(1)
    return start.getTime()
  }
  if (type === 'yearly') {
    start.setMonth(0)
    start.setDate(1)
    return start.getTime()
  }
  return 0
}

// 与 getReportRangeStart 组成 [start, end)，防止历史周期混入下一周期记录。
export function getReportRangeEnd(type, now = new Date()) {
  const start = new Date(getReportRangeStart(type, now))
  if (type === 'daily') start.setDate(start.getDate() + 1)
  else if (type === 'weekly') start.setDate(start.getDate() + 7)
  else if (type === 'monthly') start.setMonth(start.getMonth() + 1)
  else if (type === 'yearly') start.setFullYear(start.getFullYear() + 1)
  else return 0
  return start.getTime()
}

// 按路径汇总 [from, until) 内的有效播放记录。
export function countPlaysSince(history, from, until = Number.POSITIVE_INFINITY) {
  const counts = new Map()
  for (const entry of Array.isArray(history) ? history : []) {
    if (!Number.isFinite(entry?.playAt) || entry.playAt < from || entry.playAt >= until) continue
    if (typeof entry.path !== 'string' || !entry.path.trim()) continue
    counts.set(entry.path, (counts.get(entry.path) || 0) + 1)
  }
  return Object.fromEntries(counts)
}

export function getReportPlayCounts(type, date = new Date(), history = getPlayHistory()) {
  return countPlaysSince(history, getReportRangeStart(type, date), getReportRangeEnd(type, date))
}

export function summarizeListening(type, date, rows, songs = []) {
  const from = getReportRangeStart(type, date)
  const until = getReportRangeEnd(type, date)
  const previousFrom = getReportRangeStart(type, previousPeriodDate(type, date))
  const byPath = new Map(songs.map(song => [song.path, song]))
  const artists = new Map()
  const albums = new Map()
  let seconds = 0
  let previousSeconds = 0
  for (const row of rows) {
    if (!Number.isFinite(row?.day) || !Number.isFinite(row.seconds) || row.seconds <= 0) continue
    if (row.day >= previousFrom && row.day < from) {
      previousSeconds += row.seconds
    } else if (row.day >= from && row.day < until) {
      seconds += row.seconds
      const song = byPath.get(row.path)
      const artist = song?.singer || row.singer
      const album = song?.album || row.album
      if (artist) artists.set(artist, (artists.get(artist) || 0) + row.seconds)
      if (album) {
        const key = JSON.stringify([artist || '', album])
        albums.set(key, (albums.get(key) || 0) + row.seconds)
      }
    }
  }
  const highest = map => [...map].sort((a, b) => b[1] - a[1]).slice(0, 3)
  return {
    seconds, previousSeconds,
    artists: highest(artists),
    albums: highest(albums).map(([key, total]) => {
      const [artist, album] = JSON.parse(key)
      return [artist ? `${album} · ${artist}` : album, total]
    }),
  }
}

export function formatListeningTime(value) {
  const seconds = Math.max(0, Math.floor(value))
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds / 60) % 60
  if (hours) return `${hours} 小时 ${minutes} 分钟`
  if (minutes) return `${minutes} 分 ${seconds % 60} 秒`
  return `${seconds} 秒`
}

// 以历史记录为准，曲库只补充仍可用的标题和艺人。
export function buildReportSongs(songList, countMap) {
  const metadata = new Map()
  for (const song of songList || []) {
    if (song?.path && !metadata.has(song.path) && Object.hasOwn(countMap, song.path)) {
      metadata.set(song.path, song)
    }
  }
  return Object.entries(countMap)
    .filter(([, count]) => Number.isFinite(count) && count > 0)
    .map(([path, playCount]) => {
      const song = metadata.get(path)
      const filename = path.split(/[\\/]/).at(-1)
      const title = typeof song?.name === 'string' ? song.name.trim() : ''
      return { ...song, path, playCount, name: title || filename?.replace(/\.[^.]+$/, '') || '未知歌曲' }
    })
    .sort((a, b) => b.playCount - a.playCount)
}

// 报告副标题（描述覆盖的时间范围）
export function reportSubtitle(type, now = new Date()) {
  if (type === 'daily') {
    return `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, '0')}/${String(now.getDate()).padStart(2, '0')}`
  }
  if (type === 'weekly') {
    const start = new Date(getReportRangeStart(type, now))
    const end = new Date(start)
    end.setDate(end.getDate() + 6)
    const startDay = `${start.getMonth() + 1}/${start.getDate()}`
    const endDay = `${end.getMonth() + 1}/${end.getDate()}`
    return start.getFullYear() === end.getFullYear()
      ? `${startDay} - ${endDay}, ${start.getFullYear()}`
      : `${start.getFullYear()}/${startDay} - ${end.getFullYear()}/${endDay}`
  }
  if (type === 'monthly') {
    return `${now.getFullYear()}年${now.getMonth() + 1}月`
  }
  if (type === 'yearly') {
    return `${now.getFullYear()}年`
  }
  return ''
}

// 报告文件名（同一周期同名，重复生成会覆盖）
export function reportFilename(type, now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  if (type === 'daily') return `rhizome-daily-${y}${m}${d}.png`
  if (type === 'weekly') {
    const start = new Date(now)
    const day = start.getDay() || 7
    start.setDate(start.getDate() - day + 1)
    return `rhizome-weekly-${start.getFullYear()}${String(start.getMonth() + 1).padStart(2, '0')}${String(start.getDate()).padStart(2, '0')}.png`
  }
  if (type === 'monthly') return `rhizome-monthly-${y}${m}.png`
  if (type === 'yearly') return `rhizome-yearly-${y}.png`
  return `rhizome-report-${Date.now()}.png`
}

// 读取全量播放历史（带 playAt 时间戳，最多 10000 条）
export function getPlayHistory() {
  try {
    const history = JSON.parse(localStorage.getItem(K_PLAY_HISTORY_FULL) || '[]')
    return Array.isArray(history) ? history : []
  } catch {
    return []
  }
}

export function getReportSavePath() { return localStorage.getItem(K_REPORT_PATH) || '' }
export function setReportSavePath(p) {
  const previous = getReportSavePath()
  if (previous === p) return
  migrateReportMarkers(previous)
  localStorage.setItem(K_REPORT_PATH, p)
}

export function migrateReportMarkers(directory = getReportSavePath()) {
  const reports = getGeneratedReports()
  const legacy = Object.keys(reports).filter(key => key.startsWith('rhizome-') && key.endsWith('.png'))
  if (!legacy.length) return
  for (const filename of legacy) {
    if (directory) reports[JSON.stringify([directory, filename])] ??= reports[filename]
    delete reports[filename]
  }
  localStorage.setItem(K_REPORT_GENERATED, JSON.stringify(reports))
}

// ── 已生成报告状态（用于启动时补历史遗漏） ──
export function getGeneratedReports() {
  try {
    const saved = JSON.parse(localStorage.getItem(K_REPORT_GENERATED) || '{}')
    return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}
  } catch {
    return {}
  }
}

export function isReportGenerated(filename, finalizedAfter = 0, directory = getReportSavePath(), reports = getGeneratedReports()) {
  const generatedAt = reports[JSON.stringify([directory, filename])] ?? reports[filename]
  return typeof generatedAt === 'number' && generatedAt >= finalizedAfter
}

export function markReportGenerated(filename, directory = getReportSavePath()) {
  try {
    const m = getGeneratedReports()
    m[JSON.stringify([directory, filename])] = Date.now()
    localStorage.setItem(K_REPORT_GENERATED, JSON.stringify(m))
  } catch {}
}

// 上一周期的代表日期（用于补遗漏：daily=昨天、weekly=上周、monthly=上月、yearly=去年）
export function previousPeriodDate(type, now = new Date()) {
  const d = new Date(now)
  if (type === 'daily' || type === 'weekly') {
    d.setDate(d.getDate() - (type === 'daily' ? 1 : 7))
    return d
  }
  if (type === 'monthly') return new Date(d.getFullYear(), d.getMonth() - 1, 1)
  if (type === 'yearly') return new Date(d.getFullYear() - 1, 0, 1)
  return new Date(0)
}
