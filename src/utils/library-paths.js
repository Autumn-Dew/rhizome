export function libraryPathKey(value) {
    if (!/^(?:[a-z]:[\\/]|[\\/]{2})/i.test(value)) return value
    return value.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

export function isInFolder(filePath, folderPath) {
    if (!filePath || !folderPath) return false
    const folder = folderPath.replace(/\\/g, '/').replace(/\/+$/, '') + '/'
    const file = filePath.replace(/\\/g, '/')
    const windowsPath = /^[A-Z]:\//i.test(folder) || folder.startsWith('//')
    return windowsPath ? file.toLowerCase().startsWith(folder.toLowerCase()) : file.startsWith(folder)
}
