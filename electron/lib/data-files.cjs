const fs = require('node:fs/promises')
const { randomUUID } = require('node:crypto')

async function readOptional(file, io = fs) {
    try {
        return await io.readFile(file)
    } catch (error) {
        if (error.code === 'ENOENT') return null
        throw error
    }
}

async function readDataJson(file, fallback) {
    const raw = await readOptional(file)
    return raw === null ? fallback : JSON.parse(raw.toString('utf8'))
}

const isObject = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const isPath = value => typeof value === 'string' && !!value.trim()
const arrayOf = check => value => Array.isArray(value) && value.every(check)
const mapOf = check => value => isObject(value) && Object.values(value).every(check)
const isLibraryPaths = arrayOf(isPath)
const isLibraryFolders = arrayOf(folder => isObject(folder) && isPath(folder.path) &&
    (folder.name == null || typeof folder.name === 'string'))
const rowWithPath = row => isObject(row) && isPath(row.path)
const isCombo = combo => combo == null || (isObject(combo) && typeof combo.code === 'string')
const optional = (value, check) => value == null || check(value)
const numeric = value => typeof value === 'number' && Number.isFinite(value)

const backupJsonFields = {
    local_playlists: arrayOf(row => isObject(row) && (isPath(row.localId) || numeric(row.localId)) &&
        typeof row.title === 'string'),
    local_playlist_songs: value => (Array.isArray(value) && value.length === 0) || mapOf(isLibraryPaths)(value),
    playHistoryView: arrayOf(rowWithPath),
    playHistoryFull: arrayOf(rowWithPath),
    playCountReal: mapOf(numeric),
    rhizome_song_cache: arrayOf(rowWithPath),
    rhizome_listening_time: arrayOf(row => rowWithPath(row) && numeric(row.day) && numeric(row.seconds)),
    rhizome_player_state: value => isObject(value) && optional(value.playlistPaths, isLibraryPaths) &&
        optional(value.nextPaths, isLibraryPaths),
    rhizome_shortcuts: mapOf(row => isObject(row) && isCombo(row.local) && isCombo(row.global)),
    rhizome_action_chains: arrayOf(row => isObject(row) && optional(row.actions, arrayOf(isObject))),
    rhizome_custom_theme_packs: arrayOf(isObject),
    rhizome_hidden_theme_styles: arrayOf(isPath),
    rhizome_eq_bands: arrayOf(numeric),
    rhizome_weekly_playlists: isObject,
    rhizome_track_lyrics: mapOf(isObject),
    rhizome_sort_pref: isObject,
    rhizome_sort_orders: isObject,
    rhizome_report_generated: isObject,
}

function isLibraryBackup(data) {
    if (!isLibraryPaths(data?.paths) || !optional(data.folders, isLibraryFolders)) return false
    if (data.playlists == null) return true
    if (!isObject(data.playlists)) return false
    return Object.entries(data.playlists).every(([key, value]) => {
        if (value === null) return true
        if (typeof value !== 'string') return false
        if (!Object.hasOwn(backupJsonFields, key)) return true
        try {
            return backupJsonFields[key](JSON.parse(value))
        } catch {
            return false
        }
    })
}

async function readLibraryList(file, validate) {
    const data = await readDataJson(file, [])
    if (!validate(data)) throw new Error('Invalid library data: ' + file)
    return data
}

// The main process serializes calls. Stage the new files before replacing any existing data.
async function replaceDataFiles(changes, io = fs) {
    const staged = []
    const committed = []
    try {
        for (const [file, value] of changes) {
            const before = await readOptional(file, io)
            const temp = file + '.replace-' + randomUUID() + '.tmp'
            staged.push({ file, temp, before })
            await io.writeFile(temp, JSON.stringify(value, null, 2), 'utf8')
        }
        for (const entry of staged) {
            await io.rename(entry.temp, entry.file)
            committed.push(entry)
        }
    } catch (error) {
        const rollbackErrors = []
        for (const { file, temp, before } of committed.reverse()) {
            try {
                if (before === null) {
                    await io.unlink(file)
                } else {
                    await io.writeFile(temp, before)
                    await io.rename(temp, file)
                }
            } catch (rollbackError) {
                rollbackErrors.push(rollbackError)
            }
        }
        if (rollbackErrors.length) throw new AggregateError([error, ...rollbackErrors], 'Failed to restore previous data files')
        throw error
    } finally {
        await Promise.allSettled(staged.map(({ temp }) => io.unlink(temp)))
    }
}

module.exports = { isLibraryBackup, isLibraryPaths, isLibraryFolders, readLibraryList, readDataJson, replaceDataFiles }
