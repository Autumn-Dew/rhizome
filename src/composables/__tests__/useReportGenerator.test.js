import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { generateReportBlob, generateReportForType, queueAutomaticReports } from '@/composables/useReportGenerator'
import { setReportSavePath } from '@/utils/report'
import { K_LISTENING_TIME, K_PLAY_HISTORY_FULL, K_REPORT_AUTO, K_REPORT_GENERATED, K_REPORT_PATH } from '@/constants/storage-keys'

let text
let fills
beforeEach(() => {
  text = []
  fills = []
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    scale() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {},
    fillText(value) { text.push(value) },
    fillRect() { fills.push(this.fillStyle) },
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(callback => callback(new Blob(['fixture'], { type: 'image/png' })))
})
afterEach(() => {
  for (const key of [K_LISTENING_TIME, K_PLAY_HISTORY_FULL, K_REPORT_AUTO, K_REPORT_GENERATED, K_REPORT_PATH]) localStorage.removeItem(key)
  delete window.electron
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('listening report rendering', () => {
  it('counts all plays even when the ranking displays only one track', async () => {
    await generateReportBlob([{ name: 'A', playCount: 5 }, { name: 'B', playCount: 2 }], 'light', 'Title', 'Period', 1)
    expect(text.slice(0, 4)).toEqual(['Title', 'Period', '7', '总播放次数'])
    expect(text).not.toContain('B')
  })

  it('generates a report from history even if no tracks remain in the library', async () => {
    const date = new Date(2026, 8, 9, 12)
    localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify([{ path: 'F:\\Music\\Removed.flac', playAt: date.getTime() }]))
    const report = await generateReportForType('daily', [], 'cockpit-dark', 10, date)
    expect(report?.filename).toBe('rhizome-daily-20260909.png')
    expect(text).toContain('Removed')
    expect(fills[0]).not.toBe('#ffffff')
  })

  it('generates a time report even without a thirty-second qualifying play', async () => {
    const date = new Date(2026, 8, 9, 12)
    const day = +new Date(2026, 8, 9)
    const report = await generateReportForType('daily', [], 'light', 10, date, [],
      [{ day, path: 'short.wav', singer: 'Fixture Artist', album: 'Fixture Album', seconds: 12 }])
    expect(report?.filename).toBe('rhizome-daily-20260909.png')
    expect(text).toContain('实际收听 12 秒')
    expect(text.some(line => line.includes('Fixture Album'))).toBe(true)
  })
})

describe('automatic listening reports', () => {
  it('backfills each represented old period, including time-only days, and skips finalized files on retry', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 8, 9, 12))
    localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify([
      { path: 'old.wav', playAt: +new Date(2025, 3, 2, 12) },
      { path: 'old.wav', playAt: +new Date(2026, 8, 7, 12) },
    ]))
    localStorage.setItem(K_LISTENING_TIME, JSON.stringify([
      { path: 'short.wav', day: +new Date(2026, 6, 1), seconds: 12 },
    ]))
    const saved = []
    window.electron = { saveReportFile: async (_, filename) => { saved.push(filename); return true } }
    setReportSavePath('F:/Reports')
    await queueAutomaticReports([])
    expect(saved).toEqual(expect.arrayContaining([
      'rhizome-daily-20250402.png',
      'rhizome-daily-20260907.png', 'rhizome-daily-20260701.png',
      'rhizome-weekly-20250331.png', 'rhizome-monthly-202504.png', 'rhizome-yearly-2025.png',
    ]))
    expect(saved).not.toContain('rhizome-daily-20260908.png')
    const old = 'rhizome-daily-20260907.png'
    await queueAutomaticReports([])
    expect(saved.filter(filename => filename === old)).toHaveLength(1)
  })

  it('retries a failed backfill and generates it separately in a new directory', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 8, 9, 12))
    localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify([
      { path: 'song.mp3', playAt: new Date(2026, 8, 8, 12).getTime() },
    ]))
    const previous = 'rhizome-daily-20260908.png'
    const calls = []
    window.electron = { saveReportFile: async (directory, filename) => {
      calls.push([directory, filename])
      return calls.filter(([, item]) => item === previous).length > 1 || filename !== previous
    } }
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    setReportSavePath('F:/Reports')
    await queueAutomaticReports([])
    await queueAutomaticReports([])
    await queueAutomaticReports([])
    expect(calls.filter(([, file]) => file === previous)).toEqual([
      ['F:/Reports', previous], ['F:/Reports', previous],
    ])

    setReportSavePath('F:/Other reports')
    await queueAutomaticReports([])
    expect(calls.filter(([, file]) => file === previous).at(-1)).toEqual(['F:/Other reports', previous])
  })
})
