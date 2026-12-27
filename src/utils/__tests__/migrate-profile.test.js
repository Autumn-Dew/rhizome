import { afterEach, expect, it, vi } from 'vitest'
import {
  K_PLAY_HISTORY_FULL, K_PLAY_HISTORY_VIEW, K_PLAYER_STATE, K_PLAYLIST_SONGS, K_REPORT_GENERATED, K_REPORT_PATH,
} from '@/constants/storage-keys'
import { createPlaylistReferenceResolver, migratePlaylistReferences, migrateProfileData } from '@/utils/migrate-profile'
import { libraryPathKey } from '@/utils/library-paths'
import { upgradeBackupHistory } from '../../../electron/lib/legacy-data.mjs'

const save = (key, value) => localStorage.setItem(key, JSON.stringify(value))
const read = key => JSON.parse(localStorage.getItem(key))
afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
})

it('upgrades recorded legacy profile shapes once, retaining their real timestamps and settings', () => {
  save(K_PLAY_HISTORY_VIEW, [{ path: 'b.wav', playAt: 20 }, { path: 'a.wav', playAt: 10 }])
  save(K_PLAYER_STATE, { songPath: 'b.wav', currentTime: 22, volume: 0.4 })
  save(K_PLAYLIST_SONGS, [])
  localStorage.setItem(K_REPORT_PATH, 'F:/Reports')
  save(K_REPORT_GENERATED, { 'rhizome-daily-20251201.png': 40 })

  migrateProfileData()
  expect(read(K_PLAY_HISTORY_FULL)).toEqual([{ path: 'a.wav', playAt: 10 }, { path: 'b.wav', playAt: 20 }])
  expect(read(K_PLAYER_STATE)).toEqual({ songPath: 'b.wav', currentTime: 22, volume: 0.4, nextPaths: [], queueAnchorPath: '' })
  expect(read(K_PLAYLIST_SONGS)).toEqual({})
  expect(read(K_REPORT_GENERATED)).toEqual({ [JSON.stringify(['F:/Reports', 'rhizome-daily-20251201.png'])]: 40 })
  const write = vi.spyOn(Storage.prototype, 'setItem')
  migrateProfileData()
  expect(write).not.toHaveBeenCalled()
})

it('never replaces modern history and promotes recent plays from an old backup before restore', () => {
  const full = [{ path: 'new.wav', playAt: 40 }]
  const recent = [{ path: 'old.wav', playAt: 20 }]
  save(K_PLAY_HISTORY_FULL, full)
  save(K_PLAY_HISTORY_VIEW, recent)
  migrateProfileData()
  expect(read(K_PLAY_HISTORY_FULL)).toEqual(full)
  const oldBackup = { playHistoryView: JSON.stringify(recent) }
  expect(upgradeBackupHistory(oldBackup)).toEqual({ ...oldBackup, playHistoryFull: JSON.stringify(recent) })
  const modern = { ...oldBackup, playHistoryFull: JSON.stringify(full) }
  expect(upgradeBackupHistory(modern)).toBe(modern)
})

it('resolves only unique legacy playlist references and keeps unknown entries', () => {
  const path = 'F:/Music/One.wav'
  save(K_PLAYLIST_SONGS, { __favorites__: ['one|artist', path, 'ambiguous|artist', 'not-found|artist'],
    123: ['f:\\MUSIC\\One.wav'] })
  const songs = [
    { path, songKey: 'one|artist' },
    { path: 'F:/Music/Two.wav', songKey: 'ambiguous|artist' },
    { path: 'F:/Music/Three.wav', songKey: 'ambiguous|artist' },
  ]
  migratePlaylistReferences(songs)
  expect(read(K_PLAYLIST_SONGS)).toEqual({ 123: [path], __favorites__: [path, 'ambiguous|artist', 'not-found|artist'] })
  const resolve = createPlaylistReferenceResolver(songs)
  expect(resolve('ambiguous|artist')).toBeFalsy()
  expect(resolve('F:/Music/Two.wav')).toBe(songs[1])
})

it('matches Windows drive and share spellings while preserving case for POSIX and relative paths', () => {
  expect(libraryPathKey('F:\\Music\\ONE.wav')).toBe(libraryPathKey('f:/music/one.wav'))
  expect(libraryPathKey('\\\\Server\\Music\\')).toBe(libraryPathKey('//server/music'))
  expect(libraryPathKey('/Music/ONE.wav')).toBe('/Music/ONE.wav')
  expect(libraryPathKey('ONE.wav')).toBe('ONE.wav')
})
