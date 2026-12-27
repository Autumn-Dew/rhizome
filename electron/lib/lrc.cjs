// parseLRC — LRC 歌词解析
// 输入：LRC 文本；输出：[{ time(秒), text }] 按 time 升序
const parseLRC = (t) => {
  const lines = t.split(/\r?\n/)
  const res = []
  const re = /\[(\d+):(\d+)(?:[.:](\d{1,3}))?\]/y
  const offsetTag = /^\s*\[offset:([+-]?\d+)\]/i
  const offsets = lines.flatMap(line => line.match(offsetTag)?.[1] ?? [])
  const off = Number(offsets.at(-1) ?? 0) / 1000

  for (const line of lines) {
    const ln = line.trim()
    const times = []
    let textStart = 0
    re.lastIndex = 0
    for (let stamp = re.exec(ln); stamp; stamp = re.exec(ln)) {
      const fraction = stamp[3] ? Number(`0.${stamp[3]}`) : 0
      times.push(Number(stamp[1]) * 60 + Number(stamp[2]) + fraction)
      textStart = re.lastIndex
    }
    const text = ln.slice(textStart).trim()
    if (!text) continue
    for (const time of new Set(times)) res.push({ time: Math.max(0, time + off), text })
  }
  return res.sort((a, b) => a.time - b.time)
}

function decodeLyricText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes)
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes)
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return new TextDecoder('gb18030').decode(bytes)
  }
}

module.exports = { parseLRC, decodeLyricText }
