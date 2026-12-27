import { afterEach, expect, it } from 'vitest'
import { mkdtemp, readFile, readdir, rename, rm, writeFile, unlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { isLibraryBackup, isLibraryPaths, readLibraryList, replaceDataFiles } from '../data-files.cjs'

let temp
afterEach(async () => {
    if (temp) await rm(temp, { recursive: true, force: true })
})

it('validates legacy backups and explicit empty values without accepting malformed entries', () => {
    expect(isLibraryBackup({ paths: [], playlists: { sound: null } })).toBe(true)
    expect(isLibraryBackup({ paths: ['song.flac'] })).toBe(true)
    expect(isLibraryBackup({ paths: ['  '] })).toBe(false)
    expect(isLibraryBackup({ paths: [], folders: [{ path: false }] })).toBe(false)
    expect(isLibraryBackup({ paths: [], playlists: { value: [] } })).toBe(false)
    expect(isLibraryBackup({ paths: [], playlists: { local_playlists: '{"unexpected":true}' } })).toBe(false)
    expect(isLibraryBackup({ paths: [], playlists: { local_playlists: '[{"localId":17,"title":"旧歌单"}]',
        local_playlist_songs: '[]' } })).toBe(true)
})

it('distinguishes missing and corrupt library files without modifying either', async () => {
    temp = await mkdtemp(join(tmpdir(), 'rhizome-data-test-'))
    const paths = join(temp, 'paths.json')
    expect(await readLibraryList(paths, isLibraryPaths)).toEqual([])
    await writeFile(paths, '["broken"')
    await expect(readLibraryList(paths, isLibraryPaths)).rejects.toThrow(SyntaxError)
    expect(await readFile(paths, 'utf8')).toBe('["broken"')
    await writeFile(paths, '{"wrong":[]}')
    await expect(readLibraryList(paths, isLibraryPaths)).rejects.toThrow('Invalid library data')
})

it('rolls back already replaced files if a subsequent replacement fails', async () => {
    temp = await mkdtemp(join(tmpdir(), 'rhizome-data-test-'))
    const paths = join(temp, 'paths.json')
    const folders = join(temp, 'folders.json')
    await writeFile(paths, '["before"]')
    await writeFile(folders, '["unchanged"]')
    const io = {
        readFile, writeFile, unlink,
        rename: async (from, to) => {
            if (to === folders) throw new Error('access denied')
            await rename(from, to)
        },
    }
    await expect(replaceDataFiles([[paths, []], [folders, []]], io)).rejects.toThrow('access denied')
    expect(await readFile(paths, 'utf8')).toBe('["before"]')
    expect(await readFile(folders, 'utf8')).toBe('["unchanged"]')
    expect((await readdir(temp)).sort()).toEqual(['folders.json', 'paths.json'])
})
