const fs = require('node:fs/promises')
const path = require('node:path')
const { randomUUID } = require('node:crypto')

const PNG_HEADER = Buffer.from('89504e470d0a1a0a', 'hex')
const PNG_END = Buffer.from('0000000049454e44ae426082', 'hex')
const REPORT_FILENAME = /^rhizome-(?:(?:daily|weekly)-\d{8}|monthly-\d{6}|yearly-\d{4})\.png$/

async function writeReportFile(directory, filename, base64) {
    if (typeof directory !== 'string' || !path.isAbsolute(directory) ||
        typeof filename !== 'string' || !REPORT_FILENAME.test(filename) ||
        typeof base64 !== 'string') return false

    const png = Buffer.from(base64, 'base64')
    if (png.length < 45 || !png.subarray(0, PNG_HEADER.length).equals(PNG_HEADER) ||
        !png.subarray(-PNG_END.length).equals(PNG_END)) return false

    const temporary = path.join(directory, `.${filename}.${randomUUID()}.tmp`)
    try {
        await fs.mkdir(directory, { recursive: true })
        await fs.writeFile(temporary, png, { flag: 'wx' })
        await fs.rename(temporary, path.join(directory, filename))
        return true
    } catch {
        await fs.unlink(temporary).catch(() => {})
        return false
    }
}

module.exports = { writeReportFile }
