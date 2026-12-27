import { describe, it, expect, beforeEach } from 'vitest'
import { K_PLAY_HISTORY_FULL, K_REPORT_GENERATED } from '@/constants/storage-keys'
import {
  REPORT_TYPES,
  isReportType,
  getReportRangeStart,
  getReportRangeEnd,
  countPlaysSince,
  buildReportSongs,
  reportSubtitle,
  reportFilename,
  previousPeriodDate,
  isReportGenerated,
  getPlayHistory,
} from '@/utils/report'

beforeEach(() => {
  localStorage.removeItem(K_REPORT_GENERATED)
  localStorage.removeItem(K_PLAY_HISTORY_FULL)
})

describe('REPORT_TYPES', () => {
  it('包含四种类型且顺序为 日/周/月/年', () => {
    expect(REPORT_TYPES.map((t) => t.key)).toEqual(['daily', 'weekly', 'monthly', 'yearly'])
  })

  it('isReportType 正确识别', () => {
    expect(isReportType('daily')).toBe(true)
    expect(isReportType('yearly')).toBe(true)
    expect(isReportType('foo')).toBe(false)
  })
})

describe('getReportRangeStart', () => {
  // 2026-09-09 为周三；本周一为 2026-09-07
  const now = new Date(2026, 8, 9, 15, 30, 0)

  it('daily 为当天 0 点', () => {
    expect(getReportRangeStart('daily', now)).toBe(new Date(2026, 8, 9).getTime())
  })

  it('weekly 为本周一 0 点', () => {
    expect(getReportRangeStart('weekly', now)).toBe(new Date(2026, 8, 7).getTime())
  })

  it('monthly 为当月 1 号 0 点', () => {
    expect(getReportRangeStart('monthly', now)).toBe(new Date(2026, 8, 1).getTime())
  })

  it('yearly 为当年 1 月 1 日 0 点', () => {
    expect(getReportRangeStart('yearly', now)).toBe(new Date(2026, 0, 1).getTime())
  })
})

describe('getReportRangeEnd', () => {
  const now = new Date(2026, 8, 9, 15, 30, 0)

  it('返回各周期的排他结束时间', () => {
    expect(getReportRangeEnd('daily', now)).toBe(new Date(2026, 8, 10).getTime())
    expect(getReportRangeEnd('weekly', now)).toBe(new Date(2026, 8, 14).getTime())
    expect(getReportRangeEnd('monthly', now)).toBe(new Date(2026, 9, 1).getTime())
    expect(getReportRangeEnd('yearly', now)).toBe(new Date(2027, 0, 1).getTime())
  })
})

describe('countPlaysSince', () => {
  const from = new Date(2026, 8, 7).getTime() // 本周一
  const history = [
    { path: 'a.mp3', playAt: new Date(2026, 8, 8).getTime() },
    { path: 'a.mp3', playAt: new Date(2026, 8, 9).getTime() },
    { path: 'b.mp3', playAt: new Date(2026, 8, 6).getTime() }, // 范围外
    { path: 'c.mp3', playAt: 'bad' }, // 非法时间
    { playAt: new Date(2026, 8, 9).getTime() }, // 无 path
    null,
  ]

  it('按 path 聚合范围内播放次数，忽略范围外与非法项', () => {
    expect(countPlaysSince(history, from)).toEqual({ 'a.mp3': 2 })
  })

  it('使用排他结束时间隔离相邻日期', () => {
    const until = new Date(2026, 8, 9).getTime()
    expect(countPlaysSince(history, from, until)).toEqual({ 'a.mp3': 1 })
  })

  it('忽略非有限时间和非字符串路径', () => {
    expect(countPlaysSince([
      { path: 'nan.mp3', playAt: NaN },
      { path: 15, playAt: from },
    ], from)).toEqual({})
  })
})

describe('buildReportSongs', () => {
  const songList = [
    { path: 'a.mp3', name: 'A' },
    { path: 'b.mp3', name: 'B' },
    { path: 'c.mp3', name: 'C' },
  ]

  it('过滤 0 次并按次数降序', () => {
    const countMap = { 'a.mp3': 3, 'b.mp3': 0, 'c.mp3': 5 }
    const songs = buildReportSongs(songList, countMap)
    expect(songs.map((s) => s.name)).toEqual(['C', 'A'])
    expect(songs[0].playCount).toBe(5)
  })

  it('保留已移出曲库的播放记录，并将同一路径列为一首歌', () => {
    const songs = buildReportSongs([...songList, songList[0]], { 'a.mp3': 3, 'F:\\Music\\已移除.flac': 7 })
    expect(songs.map(({ name, playCount }) => [name, playCount])).toEqual([['已移除', 7], ['A', 3]])
  })
})

describe('reportFilename', () => {
  // 2026-09-09 为周三
  const now = new Date(2026, 8, 9)

  it('daily/monthly/yearly 文件名', () => {
    expect(reportFilename('daily', now)).toBe('rhizome-daily-20260909.png')
    expect(reportFilename('monthly', now)).toBe('rhizome-monthly-202609.png')
    expect(reportFilename('yearly', now)).toBe('rhizome-yearly-2026.png')
  })

  it('weekly 文件名以周一日期命名', () => {
    expect(reportFilename('weekly', now)).toBe('rhizome-weekly-20260907.png')
  })
})

describe('reportSubtitle', () => {
  const now = new Date(2026, 8, 9)

  it('各类型副标题', () => {
    expect(reportSubtitle('daily', now)).toBe('2026/09/09')
    expect(reportSubtitle('weekly', now)).toBe('9/7 - 9/13, 2026')
    expect(reportSubtitle('monthly', now)).toBe('2026年9月')
    expect(reportSubtitle('yearly', now)).toBe('2026年')
  })

  it('跨年周报标出起止日期各自的年份', () => {
    expect(reportSubtitle('weekly', new Date(2027, 0, 1))).toBe('2026/12/28 - 2027/1/3')
  })
})

describe('previousPeriodDate', () => {
  const now = new Date(2026, 8, 9) // 2026-09-09 周三

  it('daily 为昨天', () => {
    expect(previousPeriodDate('daily', now).getTime()).toBe(new Date(2026, 8, 8).getTime())
  })

  it('weekly 为 7 天前', () => {
    expect(previousPeriodDate('weekly', now).getTime()).toBe(new Date(2026, 8, 2).getTime())
  })

  it('monthly 为上月 1 号', () => {
    expect(previousPeriodDate('monthly', now).getTime()).toBe(new Date(2026, 7, 1).getTime())
  })

  it('yearly 为去年 1 月 1 日', () => {
    expect(previousPeriodDate('yearly', now).getTime()).toBe(new Date(2025, 0, 1).getTime())
  })

  it('按本地日历回退至昨天和上周', () => {
    const afterSpringChange = new Date(2026, 2, 9)
    expect(previousPeriodDate('daily', afterSpringChange)).toEqual(new Date(2026, 2, 8))
    expect(previousPeriodDate('weekly', afterSpringChange)).toEqual(new Date(2026, 2, 2))
  })
})

it('读取异常形状的历史文件时回退为空数组', () => {
  localStorage.setItem(K_PLAY_HISTORY_FULL, '{"unexpected":true}')
  expect(getPlayHistory()).toEqual([])
})

describe('isReportGenerated', () => {
  it('只有周期结束后保存的报告才视为已封存', () => {
    localStorage.setItem(K_REPORT_GENERATED, JSON.stringify({ 'daily.png': 200 }))
    expect(isReportGenerated('daily.png', 100)).toBe(true)
    expect(isReportGenerated('daily.png', 300)).toBe(false)
  })
})
