// 自动歌单周期纯函数（周 / 月 / 年，三种相互独立）

export const PERIODS = ['weekly', 'monthly', 'yearly']

// 周期标识：weekly → 2026-W37（ISO 周）、monthly → 2026-09、yearly → 2026
export function getPeriodKey(period, now = new Date()) {
  const y = now.getFullYear()
  if (period === 'yearly') return `${y}`
  if (period === 'monthly') return `${y}-${String(now.getMonth() + 1).padStart(2, '0')}`
  if (period === 'weekly') {
    // ISO 周编号
    const d = new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()))
    const dayNum = d.getUTCDay() || 7
    d.setUTCDate(d.getUTCDate() + 4 - dayNum)
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1))
    const week = Math.ceil((((d - yearStart) / 86400000) + 1) / 7)
    return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
  }
  return ''
}

// 周期起点（毫秒）：weekly=本周一 0 点、monthly=本月 1 号 0 点、yearly=本年 1 月 1 日 0 点
export function getPeriodRangeStart(period, now = new Date()) {
  const start = new Date(now)
  start.setHours(0, 0, 0, 0)
  if (period === 'yearly') { start.setMonth(0, 1); return start.getTime() }
  if (period === 'monthly') { start.setDate(1); return start.getTime() }
  if (period === 'weekly') {
    const day = start.getDay() || 7
    start.setDate(start.getDate() - day + 1)
    return start.getTime()
  }
  return start.getTime()
}

// 各周期的 localId 前缀与标题（三种相互独立）
export const PERIOD_META = {
  weekly:  { topPrefix: '__weekly_top__',  discPrefix: '__weekly_discovery__',  topTitle: '本周最爱', discTitle: '每周发现', topIntro: '本周播放次数最多的歌曲', discIntro: '优先推荐还没听过或较少播放的歌曲' },
  monthly: { topPrefix: '__monthly_top__', discPrefix: '__monthly_discovery__', topTitle: '本月最爱', discTitle: '每月发现', topIntro: '本月播放次数最多的歌曲', discIntro: '挑选近 30 天较少听到的艺人和专辑' },
  yearly:  { topPrefix: '__yearly_top__',  discPrefix: '__yearly_discovery__',  topTitle: '年度最爱', discTitle: '年度发现', topIntro: '今年播放次数最多的歌曲', discIntro: '找回曾经听过、距上次收听最久的歌曲' },
}

export function buildDiscoveryLists(songs, history, lifetime, now, limit) {
  const tracks = new Map(songs.filter(song => typeof song?.path === 'string' && song.path.trim() && song.exists !== false)
    .map(song => [song.path, song]))
  const last = new Map()
  const count = new Map()
  const artists = new Map()
  const albums = new Map()
  const recent = new Date(now)
  recent.setDate(recent.getDate() - 30)
  const artist = song => typeof song.singer === 'string' ? song.singer.trim() : ''
  const album = song => typeof song.album === 'string' && song.album.trim() ? artist(song) + '\n' + song.album.trim() : ''
  for (const entry of history) {
    const song = tracks.get(entry?.path)
    if (!song || !Number.isFinite(entry.playAt) || entry.playAt < 0 || entry.playAt > now.getTime()) continue
    count.set(song.path, (count.get(song.path) || 0) + 1)
    last.set(song.path, Math.max(last.get(song.path) || 0, entry.playAt))
    if (entry.playAt < recent.getTime()) continue
    const singer = artist(song)
    const release = album(song)
    if (singer) artists.set(singer, (artists.get(singer) || 0) + 1)
    if (release) albums.set(release, (albums.get(release) || 0) + 1)
  }
  const items = [...tracks.values()]
  const plays = song => Math.max(Number(lifetime[song.path]) || 0, count.get(song.path) || 0)
  const weekly = [...items].sort((a, b) => plays(a) - plays(b))
  const monthlyRanked = [...items].sort((a, b) =>
    (artists.get(artist(a)) || 0) - (artists.get(artist(b)) || 0) ||
    (albums.get(album(a)) || 0) - (albums.get(album(b)) || 0) || plays(a) - plays(b))
  const seenGroups = new Set()
  const monthly = []
  const extra = []
  for (const song of monthlyRanked) {
    const group = artist(song) || album(song) || song.path
    if (seenGroups.has(group)) extra.push(song)
    else {
      seenGroups.add(group)
      monthly.push(song)
    }
  }
  monthly.push(...extra)
  const yearly = [...items].sort((a, b) =>
    Number(plays(b) > 0) - Number(plays(a) > 0) ||
    (last.get(a.path) || 0) - (last.get(b.path) || 0) || plays(a) - plays(b))
  return Object.fromEntries(Object.entries({ weekly, monthly, yearly })
    .map(([period, list]) => [period, list.slice(0, limit).map(song => song.path)]))
}
