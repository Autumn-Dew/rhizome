import { beforeEach, expect, it, vi } from 'vitest'
import {
  K_LIBRARY_RELOCATION, K_PLAY_COUNT_REAL, K_PLAY_HISTORY_FULL, K_PLAYLIST_SONGS, K_PLAYER_STATE, K_TRACK_LYRICS,
} from '@/constants/storage-keys'
import { finishLibraryRelocation, previewRelocation, relocateLibrary } from '../relocate-library'

beforeEach(() => localStorage.clear())

it('only proposes one-to-one file matches and leaves duplicates for manual selection', () => {
  const songs = [
    { path: 'F:/old/a.mp3', exists: false }, { path: 'F:/old/b.mp3', exists: false },
    { path: 'F:/other/b.mp3', exists: false }, { path: 'F:/old/c.mp3', exists: false },
  ]
  expect(previewRelocation(songs, ['D:/new/A.mp3', 'D:/new/b.mp3', 'D:/new/c.mp3', 'D:/other/c.mp3']))
    .toMatchObject([{ to: 'D:/new/A.mp3' }, { to: '', ambiguous: true }, { to: '', ambiguous: true }, { to: '', ambiguous: true }])
})

it('retries a failed write without duplicating history or losing playlist and lyric references', async () => {
  const from = 'F:/old/a.mp3'
  const to = 'D:/new/a.mp3'
  localStorage.setItem(K_PLAYLIST_SONGS, JSON.stringify({ favorites: [from] }))
  localStorage.setItem(K_PLAY_HISTORY_FULL, JSON.stringify([{ path: from, playAt: 1 }]))
  localStorage.setItem(K_PLAY_COUNT_REAL, JSON.stringify({ [from]: 2, [to]: 1 }))
  localStorage.setItem(K_TRACK_LYRICS, JSON.stringify({ [from]: { offset: 200 } }))
  localStorage.setItem(K_PLAYER_STATE, JSON.stringify({ songPath: from, playlistPaths: [from] }))
  const bridge = {
    getMusicFileStamp: async () => 'stamp',
    parseAudio: async () => ({ path: to, mtime: 1 }),
    saveMusicPaths: vi.fn().mockRejectedValueOnce(new Error('disk')).mockResolvedValue(true),
  }
  await expect(relocateLibrary([{ path: from, exists: false }], [{ from, to }], bridge)).rejects.toThrow('disk')
  expect(JSON.parse(localStorage.getItem(K_PLAYLIST_SONGS)).favorites).toEqual([from])
  await finishLibraryRelocation(bridge)
  await finishLibraryRelocation(bridge)
  expect(bridge.saveMusicPaths).toHaveBeenLastCalledWith([to])
  expect(bridge.saveMusicPaths).toHaveBeenCalledTimes(2)
  expect(localStorage.getItem(K_LIBRARY_RELOCATION)).toBeNull()
  expect(JSON.parse(localStorage.getItem(K_PLAYLIST_SONGS)).favorites).toEqual([to])
  expect(JSON.parse(localStorage.getItem(K_PLAY_COUNT_REAL))).toEqual({ [to]: 3 })
  expect(JSON.parse(localStorage.getItem(K_TRACK_LYRICS))).toEqual({ [to]: { offset: 200 } })
  expect(JSON.parse(localStorage.getItem(K_PLAY_HISTORY_FULL))).toEqual([{ path: to, playAt: 1 }])
  expect(JSON.parse(localStorage.getItem(K_PLAYER_STATE)).songPath).toBe(to)
})
