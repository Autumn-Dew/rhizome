const profiles = {
  classic:  { sectors: 8, strands: 2, rotation: 0.16, spread: 0.1,  bend: 0.20, marker: 'dot' },
  ornate:   { sectors: 8, strands: 4, rotation: 0.39, spread: 0.11, bend: 0.92, marker: 'pearl' },
  endfield: { sectors: 6, strands: 5, rotation: 0.52, spread: 0.12, bend: 0.46, marker: 'packet' },
  cockpit:  { sectors: 4, strands: 4, rotation: 0.31, spread: 0.15, bend: 0.76, marker: 'tick' },
  archive:  { sectors: 4, strands: 5, rotation: 0.58, spread: 0.15, bend: 0.63, marker: 'tick' },
}

const mix = (a, b, amount) => a + (b - a) * amount

/** Bundled inner ports spread out across the rectangular drawing surface. */
export function createThemeFlow(style, width, height, innerX, innerY) {
  const profile = profiles[style] || profiles.classic
  const centerX = width / 2
  const centerY = height / 2
  const outerX = centerX - 3
  const outerY = centerY - 3
  const gap = Math.min(outerX - innerX, outerY - innerY)
  if (gap <= 0) return []

  function point(angle, distance, tangent = 0) {
    const x = Math.cos(angle)
    const y = Math.sin(angle)
    const edge = Math.max(Math.abs(x), Math.abs(y))
    return [
      centerX + x / edge * mix(innerX, outerX, distance) - y * tangent,
      centerY + y / edge * mix(innerY, outerY, distance) + x * tangent,
    ]
  }

  return Array.from({ length: profile.sectors * profile.strands }, (_, index) => {
    const sector = Math.floor(index / profile.strands)
    const strand = index % profile.strands
    const direction = sector % 2 ? 1 : -1
    const angle = sector * 2 * Math.PI / profile.sectors + profile.rotation
    const spread = (strand - (profile.strands - 1) / 2) * profile.spread
    const port = angle + spread * 0.19
    const bend = profile.bend * gap * direction
    const angular = profile.marker === 'tick'
    const points = [
      point(port, 0),
      point(port, angular ? 0.36 : 0.23, angular ? 0 : bend * 0.50),
      point(angle + spread, angular ? 0.64 : 0.78, angular ? bend * 0.34 : -bend * 0.32),
      point(angle + spread, 1),
    ]
    return {
      points, angular, direction, marker: profile.marker,
      lead: strand % 2 === 0,
      lag: strand * 0.047 + (direction > 0 ? 0.26 : 0) + sector % 3 * 0.02,
    }
  })
}

export function flowPoint(stream, progress) {
  const t = Math.max(0, Math.min(1, progress))
  const [a, b, c, d] = stream.points
  if (stream.angular) {
    const segment = Math.min(2, Math.floor(t * 3))
    const amount = t * 3 - segment
    const start = stream.points[segment]
    const end = stream.points[segment + 1]
    return [mix(start[0], end[0], amount), mix(start[1], end[1], amount)]
  }
  const q = 1 - t
  return [0, 1].map(axis => q ** 3 * a[axis] + 3 * q * q * t * b[axis] + 3 * q * t * t * c[axis] + t ** 3 * d[axis])
}

export function flowPath(stream) {
  const [a, b, c, d] = stream.points.map(point => point.map(value => Math.round(value * 10) / 10).join(' '))
  return stream.angular ? `M${a}L${b}L${c}L${d}` : `M${a}C${b} ${c} ${d}`
}

export function strokeFlow(ctx, stream) {
  const [a, b, c, d] = stream.points
  ctx.beginPath()
  ctx.moveTo(...a)
  if (stream.angular) {
    ctx.lineTo(...b)
    ctx.lineTo(...c)
    ctx.lineTo(...d)
  } else {
    ctx.bezierCurveTo(...b, ...c, ...d)
  }
  ctx.stroke()
}

export function fillFlowMarker(ctx, stream, progress, size) {
  const [x, y] = flowPoint(stream, progress)
  if (stream.marker === 'tick') {
    ctx.fillRect(x - size * 1.3, y - size * 0.55, size * 2.6, size * 1.1)
  } else if (stream.marker === 'packet') {
    ctx.beginPath()
    ctx.moveTo(x, y - size)
    ctx.lineTo(x + size, y)
    ctx.lineTo(x, y + size)
    ctx.lineTo(x - size, y)
    ctx.fill()
  } else {
    ctx.beginPath()
    ctx.arc(x, y, size, 0, Math.PI * 2)
    ctx.fill()
  }
}
