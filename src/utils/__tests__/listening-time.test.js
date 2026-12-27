import { beforeEach, expect, it } from 'vitest'
import { K_LISTENING_TIME } from '@/constants/storage-keys'
import { flushListeningTime, getListeningHistory, recordListeningTime, splitListeningDays } from '../listening-time'
import { formatListeningTime, summarizeListening } from '../report'

beforeEach(() => {
  flushListeningTime()
  localStorage.removeItem(K_LISTENING_TIME)
})

it('splits playback across local midnight and aggregates repeated checkpoints without double-counting', () => {
  const midnight = +new Date(2026, 8, 10)
  const lastDay = +new Date(2026, 8, 9)
  expect(splitListeningDays(midnight + 1000, 4)).toEqual([
    { day: lastDay, seconds: 3 }, { day: midnight, seconds: 1 },
  ])
  const song = { path: 'song.wav', singer: 'Artist', album: 'Album' }
  recordListeningTime(song, 4, midnight + 1000)
  flushListeningTime()
  recordListeningTime(song, 2, midnight + 4000)
  flushListeningTime()
  const summary = summarizeListening('daily', new Date(midnight), getListeningHistory())
  expect(summary).toEqual({ seconds: 3, previousSeconds: 3, artists: [['Artist', 3]], albums: [['Album · Artist', 3]] })
  expect(formatListeningTime(3667)).toBe('1 小时 1 分钟')
})
