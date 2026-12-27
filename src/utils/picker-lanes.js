const MAX_ROWS = 7
const MAX_COLUMNS = 11
const MIN_ROW_HEIGHT = 144
const WALL_PADDING = 8
const ROW_GAP = 4

export function buildPickerLayout(tracks, selectedIndex, width, height) {
  if (!tracks.length || width <= WALL_PADDING || height <= WALL_PADDING) return { tileSize: 0, lanes: [] }

  const availableWidth = width - WALL_PADDING
  const availableHeight = height - WALL_PADDING

  // Keep an odd number of rows so the focused row stays in the center.
  let rowCount = 1
  const maximum = Math.min(MAX_ROWS, tracks.length)
  for (let candidate = 3; candidate <= maximum; candidate += 2) {
    if (availableHeight < candidate * MIN_ROW_HEIGHT + (candidate - 1) * ROW_GAP) break
    rowCount = candidate
  }

  const heightLimit = (availableHeight - (rowCount - 1) * ROW_GAP) / rowCount
  const idealColumns = (availableWidth + ROW_GAP) / (heightLimit + ROW_GAP)
  const columns = Math.max(1, Math.min(MAX_COLUMNS, Math.round((idealColumns - 1) / 2) * 2 + 1))
  const center = (rowCount - 1) / 2
  const visible = Math.min(tracks.length, rowCount * columns)
  const baseCount = Math.floor(visible / rowCount)
  const extra = visible % rowCount
  const counts = Array.from({ length: rowCount }, (_, index) => {
    const distance = index - center
    const priority = Math.abs(distance) * 2 - Number(distance < 0)
    return baseCount + Number(priority < extra)
  })

  if (rowCount > 1 && counts[center] % 2 === 0) {
    // With a partial library, keep the highlighted tile centered without leaving an empty row.
    const donor = counts.findIndex((count, index) => index !== center && count > 1)
    if (donor >= 0) {
      counts[donor]--
      counts[center]++
    } else {
      counts[center]--
      counts[center - 1]++
    }
  }

  const beforeCenter = Math.floor((counts[center] - 1) / 2)
  let position = selectedIndex - beforeCenter - counts.slice(0, center).reduce((sum, count) => sum + count, 0)

  const longestRow = Math.max(...counts)
  const widthLimit = (availableWidth - (longestRow - 1) * ROW_GAP) / longestRow
  const tileSize = Math.floor(Math.min(widthLimit, heightLimit))
  const lanes = counts.map((count, index) => {
    const offset = index - center
    const direction = Math.abs(offset) % 2 === 0 ? 1 : -1
    const tiles = Array.from({ length: count }, () => {
      const track = tracks[(position + tracks.length) % tracks.length]
      position++
      return track
    })
    return {
      offset,
      direction,
      tracks: direction === 1 ? tiles : tiles.reverse(),
    }
  })
  return { tileSize, lanes }
}
