import { defineStore } from 'pinia'
import { K_LOCAL_MUSIC_LIST, K_LOCAL_MUSIC_FOLDERS, K_SONG_CACHE } from '@/constants/storage-keys'
import { createSongFromMeta } from '@/utils/song-factory'
import { isInFolder, libraryPathKey } from '@/utils/library-paths'
import { finishLibraryRelocation, moveSongReferences, relocateLibrary } from '@/utils/relocate-library'
import { migratePlaylistReferences } from '@/utils/migrate-profile'

// 本地音乐库：歌曲列表、文件夹管理、路径持久化
const api = () => window.electron
const LYRIC_INDEX_VERSION = 2
const pendingWrites = new WeakMap()
const pendingLoads = new WeakMap()

function queueLibraryMutation(store, fallback, operation) {
    const result = (pendingWrites.get(store) || Promise.resolve()).then(async () => {
        if (store.loadError) return fallback
        if (store.loading) {
            store.writeError = '曲库正在加载，请稍后重试。'
            return fallback
        }
        store.writeError = ''
        try {
            return await operation()
        } catch (error) {
            console.error('[localMusic] 保存曲库失败', error)
            store.writeError = '曲库保存失败，本次更改未应用。'
            return fallback
        }
    })
    pendingWrites.set(store, result)
    return result
}

export const useLocalMusicStore = defineStore('localMusic', {
    state: () => ({
        songList: [],
        folders: [],
        loaded: false,
        loading: false,
        loadError: '',
        writeError: '',
    }),

    actions: {
        // === 启动加载 ===
        initFromStorage() {
            if (pendingLoads.has(this)) return pendingLoads.get(this)
            if (this.loaded || this.loading) return Promise.resolve()
            const load = this._loadLibrary().finally(() => pendingLoads.delete(this))
            pendingLoads.set(this, load)
            return load
        },

        async _loadLibrary() {
            const _t0 = performance.now()
            console.log('[timing][store] initFromStorage start')
            this.loading = true
            this.loadError = ''
            let migrating = false
            try {
                const api_ = api()
                const [paths, folders] = await Promise.all([
                    api_?.loadMusicPaths?.() ?? Promise.resolve(null),
                    api_?.loadMusicFolders?.() ?? Promise.resolve(null),
                ])
                migrating = true
                const relocated = await finishLibraryRelocation(api_)
                const [p, f] = await this.migrateIfNeeded(relocated ?? paths, folders)
                migrating = false
                this.folders = f

                console.log(`[localMusic] 读取到 ${p.length} 个路径，${f.length} 个文件夹`)
                if (!p.length) {
                    this._saveSongCache()
                    this.loaded = true
                    return
                }

                const indexStart = performance.now()
                const index = await api_?.loadMusicIndex?.().catch(() => null)
                console.log(`[timing][store] music index IPC round trip ${Math.round(performance.now() - indexStart)}ms`)
                const cached = new Map(Array.isArray(index)
                    ? index.filter(entry => entry?.song?.path).map(entry => [entry.song.path, entry])
                    : [])
                if (p.every(fp => cached.has(fp))) {
                    this.songList = p.map(fp => ({ ...cached.get(fp).song }))
                    this._migratePlaylistReferences()
                    this.loaded = true
                    const snapshot = new Map(this.songList.map(song => [song.path, song]))
                    void this._refreshIndex(p, cached, snapshot).catch(e => {
                        console.error('[localMusic] 更新索引失败', e)
                    })
                } else {
                    this.songList = await this._refreshIndex(p, cached)
                    this.mergeSongCache(p)
                    this._migratePlaylistReferences()
                    this._saveSongCache()
                    this.loaded = true
                }
            } catch (e) {
                console.error('[localMusic] 加载失败', e)
                this.loadError = migrating
                    ? '曲库迁移未完成，旧记录已保留。'
                    : '曲库文件无法读取，原文件已保留。可从有效备份恢复，或修复文件后重试。'
            } finally {
                this.loading = false
                console.log(`[timing][store] initFromStorage done ${Math.round(performance.now() - _t0)}ms songs=${this.songList.length} loaded=${this.loaded}`)
            }
        },

        async _refreshIndex(paths, cached, snapshot) {
            const bridge = api()
            const entries = []
            const batchSize = 8
            for (let i = 0; i < paths.length; i += batchSize) {
                const batch = await Promise.all(paths.slice(i, i + batchSize).map(async fp => {
                    const previous = cached.get(fp)
                    try {
                        const stamp = await bridge?.getMusicFileStamp?.(fp)
                        if (stamp === null) {
                            return previous ? { ...previous, stamp: null, song: { ...previous.song, exists: false } } : null
                        }
                        const hasCachedLyrics = previous?.song.lyrics?.length || previous?.song.syncedLyrics?.length
                        const needsLyricsRefresh = hasCachedLyrics && previous.lyricVersion !== LYRIC_INDEX_VERSION
                        if (stamp && previous?.stamp === stamp && !needsLyricsRefresh) {
                            return previous
                        }
                        const raw = await bridge?.parseAudio?.(fp, true)
                        if (!raw) return previous
                        return { stamp: raw.mtime ? stamp : null, song: createSongFromMeta(raw), lyricVersion: LYRIC_INDEX_VERSION }
                    } catch {
                        return previous
                    }
                }))
                entries.push(...batch.filter(Boolean))
            }
            if (snapshot) {
                const updated = new Map(entries.filter(entry => cached.get(entry.song.path) !== entry)
                    .map(entry => [entry.song.path, entry.song]))
                for (const song of this.songList) {
                    if (snapshot.get(song.path) === song && updated.has(song.path)) {
                        Object.assign(song, { exists: true }, updated.get(song.path))
                    }
                }
                if (updated.size) {
                    this.songList = [...this.songList]
                    this._migratePlaylistReferences()
                }
                this._saveSongCache()
            }
            try { await bridge?.saveMusicIndex?.(entries) } catch (e) {
                console.error('[localMusic] 保存索引失败', e)
            }
            return entries.map(entry => entry.song)
        },

        _readLocal(key, fallback) {
            try { const d = localStorage.getItem(key); return d ? JSON.parse(d) : fallback } catch { return fallback }
        },

        _migratePlaylistReferences() {
            try {
                migratePlaylistReferences(this.songList)
            } catch (error) {
                console.warn('[localMusic] 旧歌单索引写入失败，将在下次加载后重试', error)
            }
        },

        // 保存轻量元数据缓存（去掉封面/歌词等大字段，供备份恢复使用）
        _saveSongCache() {
            try {
                const light = this.songList.map(s => ({
                    path: s.path, name: s.name, singer: s.singer,
                    album: s.album, year: s.year, genre: s.genre,
                    track: s.track, composer: s.composer,
                    duration: s.duration, durationFormat: s.durationFormat,
                    songKey: s.songKey, bitrate: s.bitrate,
                    sampleRate: s.sampleRate, channels: s.channels, codec: s.codec,
                }))
                localStorage.setItem(K_SONG_CACHE, JSON.stringify(light))
            } catch {}
        },

        // 恢复时合并缓存：对于文件不存在的歌曲，用缓存的元数据显示（灰色+删除线）
        mergeSongCache(paths) {
            let cache = []
            try {
                const parsed = JSON.parse(localStorage.getItem(K_SONG_CACHE) || '[]')
                if (Array.isArray(parsed)) cache = parsed
            } catch {}
            const saved = new Map(cache.filter(song => song?.path).map(song => [song.path, song]))
            const online = new Map(this.songList.map(song => [song.path, song]))
            this.songList = paths.map(path => online.get(path) || {
                ...createSongFromMeta({ path, title: path.split(/[\\/]/).at(-1)?.replace(/\.[^.]+$/, '') || path }),
                ...saved.get(path), exists: false,
            })
        },

        async migrateIfNeeded(paths, folders) {
            const rawPaths = this._readLocal(K_LOCAL_MUSIC_LIST, null)
            const rawFolders = this._readLocal(K_LOCAL_MUSIC_FOLDERS, null)
            const validPath = value => typeof value === 'string' && !!value.trim()
            const legacyPaths = Array.isArray(rawPaths) && rawPaths.every(validPath) ? rawPaths : null
            const legacyFolders = Array.isArray(rawFolders) && rawFolders.every(folder =>
                validPath(folder?.path) && (folder.name == null || typeof folder.name === 'string')) ? rawFolders : null
            if (paths === null || !api()?.saveMusicPaths) return [paths ?? legacyPaths ?? [], folders ?? legacyFolders ?? []]
            const currentFolders = folders ?? []
            if (!legacyPaths && !legacyFolders) return [paths, currentFolders]
            const nextPaths = [...paths]
            const byPath = new Map(paths.map(path => [libraryPathKey(path), path]))
            const pairs = []
            for (const path of legacyPaths ?? []) {
                const key = libraryPathKey(path)
                const existing = byPath.get(key)
                if (!existing) {
                    byPath.set(key, path)
                    nextPaths.push(path)
                } else if (existing !== path) {
                    pairs.push({ from: path, to: existing })
                }
            }
            const nextFolders = [...currentFolders]
            const folderPaths = new Set(currentFolders.map(folder => libraryPathKey(folder.path)))
            for (const folder of legacyFolders ?? []) {
                const key = libraryPathKey(folder.path)
                if (folderPaths.has(key)) continue
                folderPaths.add(key)
                nextFolders.push(folder)
            }
            if (nextFolders.length !== currentFolders.length) await this._saveLibrary(nextPaths, nextFolders)
            else if (nextPaths.length !== paths.length) await this._savePaths(nextPaths)
            if (pairs.length) moveSongReferences(pairs)
            if (legacyPaths) localStorage.removeItem(K_LOCAL_MUSIC_LIST)
            if (legacyFolders) localStorage.removeItem(K_LOCAL_MUSIC_FOLDERS)
            return [nextPaths, nextFolders]
        },

        // === 持久化 ===
        async _savePaths(paths) {
            const bridge = api()
            if (!bridge?.saveMusicPaths) {
                localStorage.setItem(K_LOCAL_MUSIC_LIST, JSON.stringify(paths))
            } else if (await bridge.saveMusicPaths([...paths]) !== true) {
                throw new Error('曲库路径未保存')
            }
        },

        async _saveFolders(folders) {
            const plain = JSON.parse(JSON.stringify(folders))
            const bridge = api()
            if (!bridge?.saveMusicFolders) {
                localStorage.setItem(K_LOCAL_MUSIC_FOLDERS, JSON.stringify(plain))
            } else if (await bridge.saveMusicFolders(plain) !== true) {
                throw new Error('曲库文件夹未保存')
            }
        },

        async _saveLibrary(paths, folders) {
            const bridge = api()
            if (bridge?.saveMusicLibrary) {
                const plain = JSON.parse(JSON.stringify(folders))
                if (await bridge.saveMusicLibrary([...paths], plain) !== true) throw new Error('曲库未保存')
                return
            }
            await this._saveFolders(folders)
            await this._savePaths(paths)
        },

        // === 歌曲操作 ===
        async relocateSongs(pairs) {
            if (this.loading || this.loadError || !pairs.length) return new Map()
            this.loading = true
            try {
                const located = await relocateLibrary(this.songList, pairs, api())
                const replacements = new Map([...located].map(([from, metadata]) => [from, createSongFromMeta(metadata)]))
                this.songList = this.songList.map(song => replacements.get(song.path) || song)
                this._saveSongCache()
                return replacements
            } finally {
                this.loading = false
            }
        },

        async addSong(song) {
            return await this.addSongs([song]) > 0
        },

        addSongs(songs, folder) {
            return queueLibraryMutation(this, 0, async () => {
                const seen = new Set(this.songList.map(song => song.path))
                const added = []
                for (const song of songs) {
                    if (!song?.path || seen.has(song.path)) continue
                    seen.add(song.path)
                    added.push(song)
                }
                const registerFolder = folder && songs.length && !this.folders.some(item => item.path === folder.path)
                if (!added.length && !registerFolder) return 0
                const paths = [...seen]
                if (registerFolder) {
                    const folders = [...this.folders, folder]
                    await this._saveLibrary(paths, folders)
                    this.folders = folders
                } else {
                    await this._savePaths(paths)
                }
                if (added.length) this.songList = [...this.songList, ...added]
                return added.length
            })
        },

        removeSong(song) {
            return song?.path ? this.removeSongs([song.path]) : Promise.resolve(false)
        },

        removeSongs(paths, removeFolderPath) {
            return queueLibraryMutation(this, false, async () => {
                const removed = new Set(paths)
                const songs = this.songList.filter(song => !removed.has(song.path) &&
                    !(removeFolderPath && isInFolder(song.path, removeFolderPath)))
                const folders = this.folders.filter(folder => removeFolderPath
                    ? folder.path !== removeFolderPath : songs.some(song => isInFolder(song.path, folder.path)))
                const nextPaths = songs.map(song => song.path)
                if (folders.length !== this.folders.length) await this._saveLibrary(nextPaths, folders)
                else await this._savePaths(nextPaths)
                this.songList = songs
                this.folders = folders
                this._saveSongCache()
                return true
            })
        },

        removeFolder(folderPath) {
            return this.removeSongs([], folderPath)
        },

        reorderFolders(from, to) {
            return queueLibraryMutation(this, false, async () => {
                const folders = [...this.folders]
                if (!folders[from] || from === to) return false
                const [folder] = folders.splice(from, 1)
                folders.splice(from < to ? to - 1 : to, 0, folder)
                await this._saveFolders(folders)
                this.folders = folders
                return true
            })
        },
    },
})
