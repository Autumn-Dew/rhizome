import { afterEach, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useLocalMusicStore } from '../localMusicStore'
import { K_LOCAL_MUSIC_FOLDERS, K_LOCAL_MUSIC_LIST, K_PLAYER_STATE, K_SONG_CACHE } from '@/constants/storage-keys'

afterEach(() => vi.unstubAllGlobals())

it('keeps legacy paths and folders after a failed migration, then clears them after a successful retry', async () => {
    setActivePinia(createPinia())
    const paths = ['old.wav']
    const folders = [{ name: 'Old folder', path: 'F:/Music' }]
    localStorage.setItem(K_LOCAL_MUSIC_LIST, JSON.stringify(paths))
    localStorage.setItem(K_LOCAL_MUSIC_FOLDERS, JSON.stringify(folders))
    const saveMusicLibrary = vi.fn().mockRejectedValueOnce(new Error('Access denied')).mockResolvedValueOnce(true)
    window.electron = {
        loadMusicPaths: async () => [], loadMusicFolders: async () => [], saveMusicPaths: vi.fn(),
        saveMusicLibrary, getMusicFileStamp: async () => null,
    }
    try {
        const store = useLocalMusicStore()
        await store.initFromStorage()
        expect(store.loadError).toContain('旧记录已保留')
        expect(JSON.parse(localStorage.getItem(K_LOCAL_MUSIC_LIST))).toEqual(paths)
        expect(JSON.parse(localStorage.getItem(K_LOCAL_MUSIC_FOLDERS))).toEqual(folders)
        await store.initFromStorage()
        expect(store.loaded).toBe(true)
        expect(store.songList.map(song => song.path)).toEqual(paths)
        expect(saveMusicLibrary).toHaveBeenLastCalledWith(paths, folders)
        expect(localStorage.getItem(K_LOCAL_MUSIC_LIST)).toBeNull()
        expect(localStorage.getItem(K_LOCAL_MUSIC_FOLDERS)).toBeNull()
    } finally {
        delete window.electron
        localStorage.clear()
    }
})

it('keeps the visible library unchanged on a failed import and blocks writes after a failed read', async () => {
    setActivePinia(createPinia())
    const saveMusicPaths = vi.fn().mockRejectedValueOnce(new Error('Access denied'))
    window.electron = { saveMusicPaths, loadMusicPaths: async () => { throw new SyntaxError('truncated JSON') } }
    try {
        const store = useLocalMusicStore()
        expect(await store.addSongs([{ path: 'new.wav' }])).toBe(0)
        expect(store.writeError).toContain('保存失败')
        expect(store.songList).toEqual([])
        await store.initFromStorage()
        expect(store.loadError).toContain('无法读取')
        expect(await store.addSongs([{ path: 'new.wav' }])).toBe(0)
        expect(saveMusicPaths).toHaveBeenCalledOnce()
    } finally {
        delete window.electron
    }
})

it('merges late legacy records with existing library files and only commits the migration once', async () => {
    setActivePinia(createPinia())
    const current = 'F:/Music/current.wav'
    const alias = 'f:\\music\\CURRENT.wav'
    const former = 'F:/Archive/former.wav'
    let paths = [current]
    let folders = [{ name: 'Current label', path: 'F:/Music' }]
    localStorage.setItem(K_LOCAL_MUSIC_LIST, JSON.stringify([alias, former]))
    localStorage.setItem(K_LOCAL_MUSIC_FOLDERS, JSON.stringify([
        { name: 'Old label', path: 'f:\\music\\' }, { name: 'Archive', path: 'F:/Archive' },
    ]))
    localStorage.setItem(K_PLAYER_STATE, JSON.stringify({ songPath: alias }))
    const saveMusicLibrary = vi.fn(async (newPaths, newFolders) => {
        paths = newPaths
        folders = newFolders
        return true
    })
    window.electron = {
        loadMusicPaths: async () => paths, loadMusicFolders: async () => folders,
        saveMusicPaths: vi.fn(), saveMusicLibrary, getMusicFileStamp: async () => null,
    }
    try {
        const store = useLocalMusicStore()
        await store.initFromStorage()
        expect(paths).toEqual([current, former])
        expect(folders.map(folder => folder.name)).toEqual(['Current label', 'Archive'])
        expect(JSON.parse(localStorage.getItem(K_PLAYER_STATE)).songPath).toBe(current)
        expect(localStorage.getItem(K_LOCAL_MUSIC_LIST)).toBeNull()
        expect(localStorage.getItem(K_LOCAL_MUSIC_FOLDERS)).toBeNull()
        setActivePinia(createPinia())
        await useLocalMusicStore().initFromStorage()
        expect(saveMusicLibrary).toHaveBeenCalledOnce()
    } finally {
        delete window.electron
        localStorage.clear()
    }
})

it('keeps sibling folders whose names share the removed folder prefix', async () => {
    setActivePinia(createPinia())
    const store = useLocalMusicStore()
    const nested = 'F:/Music/A/Disc 1/song.wav'
    const sibling = 'F:/Music/Archive/song.wav'
    store.songList = [{ path: nested }, { path: sibling }]
    await store.removeFolder('F:\\Music\\A')
    expect(store.songList.map(song => song.path)).toEqual([sibling])
    await store.removeFolder('F:/Music/Ar')
    expect(store.songList.map(song => song.path)).toEqual([sibling])
    localStorage.clear()
})

it('loads the backed-up metadata of a missing track before replacing the cache', async () => {
    setActivePinia(createPinia())
    localStorage.setItem(K_SONG_CACHE, JSON.stringify([{ path: 'missing.wav', name: 'Restored title' }]))
    window.electron = {
        loadMusicPaths: async () => ['missing.wav'],
        loadMusicFolders: async () => [],
        getMusicFileStamp: async () => null,
        parseAudio: vi.fn(async path => ({ path, title: 'Filename fallback' })),
    }
    try {
        const store = useLocalMusicStore()
        await store.initFromStorage()
        expect(store.songList).toMatchObject([{ path: 'missing.wav', name: 'Restored title', exists: false }])
        expect(window.electron.parseAudio).not.toHaveBeenCalled()
    } finally {
        delete window.electron
        localStorage.clear()
    }
})

it('shows the index before file validation and parses only changed tracks', async () => {
    setActivePinia(createPinia())
    const paths = ['a.mp3', 'b.mp3']
    let validate
    const stamps = new Promise(resolve => { validate = resolve })
    const bridge = {
        loadMusicPaths: async () => paths,
        loadMusicFolders: async () => [],
        loadMusicIndex: async () => paths.map(path => ({ stamp: 'old', song: { path, name: path } })),
        getMusicFileStamp: async path => (await stamps)[path],
        parseAudio: vi.fn(async path => ({ path, title: 'Changed', mtime: 1 })),
        saveMusicIndex: vi.fn(async () => {}),
    }
    vi.stubGlobal('electron', bridge)
    window.electron = bridge
    try {
        const store = useLocalMusicStore()
        await store.initFromStorage()
        expect(store.songList.map(song => song.name)).toEqual(paths)
        expect(bridge.parseAudio).not.toHaveBeenCalled()

        validate({ 'a.mp3': 'old', 'b.mp3': 'new' })
        await vi.waitFor(() => expect(bridge.saveMusicIndex).toHaveBeenCalledOnce())
        expect(bridge.parseAudio.mock.calls).toEqual([['b.mp3', true]])
        expect(store.songList.map(song => song.name)).toEqual(['a.mp3', 'Changed'])
    } finally {
        delete window.electron
    }
})
