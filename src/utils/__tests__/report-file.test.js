import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mkdtemp, mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { writeReportFile } from '../../../electron/lib/report-file.cjs'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a/wAAAABJRU5ErkJggg=='
const filename = 'rhizome-daily-20260909.png'
let dir
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), 'rhizome-report-test-'))
})
afterEach(async () => {
  if (dir) await rm(dir, { force: true, recursive: true })
})

describe('report PNG persistence', () => {
  it('writes and overwrites a report without leaving a temporary file', async () => {
    expect(await writeReportFile(dir, filename, png)).toBe(true)
    expect(await writeReportFile(dir, filename, png)).toBe(true)
    expect(await readFile(join(dir, filename), 'base64')).toBe(png)
    expect(await readdir(dir)).toEqual([filename])
  })

  it('leaves a valid report in place when asked to write truncated PNG data', async () => {
    await writeReportFile(dir, filename, png)
    expect(await writeReportFile(dir, filename, png.slice(0, -16))).toBe(false)
    expect(await readFile(join(dir, filename), 'base64')).toBe(png)
  })

  it('cleans up the temporary file if replacement fails', async () => {
    await mkdir(join(dir, filename))
    expect(await writeReportFile(dir, filename, png)).toBe(false)
    expect(await readdir(dir)).toEqual([filename])
  })
})
