export const THEME_PACK_SCHEMA = 1
export const THEME_PACK_KIND = 'rhizome-theme'
export const MAX_THEME_PACK_BYTES = 32_768
export const MAX_CUSTOM_THEME_PACKS = 16
export const THEME_BASES = Object.freeze(['classic', 'ornate', 'endfield', 'cockpit'])
export const THEME_ARTWORK = Object.freeze([...THEME_BASES, 'archive'])
const ARTWORK_FIELDS = ['page', 'immersiveTransition', 'coverEdge']

export const PALETTE_FIELDS = Object.freeze([
  'page', 'panel', 'sidebar', 'text', 'border', 'highlight', 'highlightText',
  'tooltip', 'tooltipText', 'track', 'progress', 'accent', 'focus',
  'disabled', 'disabledText', 'disabledBorder', 'wash',
])
export const SURFACE_FIELDS = Object.freeze([
  'titleBar', 'sidebar', 'player', 'list', 'cards', 'detail', 'lyrics', 'activeLyric',
  'dialog', 'immersive', 'songPicker', 'screensaver', 'desktopLyrics', 'report',
])
const SURFACE_COLORS = ['background', 'foreground', 'border']
const MOTION_FIELDS = ['pageMs', 'interactionMs']

function fields(value, allowed, path) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error(`${path} 应为对象`)
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) throw new Error(`${path}.${key} 不是支持的字段`)
  }
  return value
}

export function isThemeColor(value, alpha = false) {
  return typeof value === 'string' && value === value.trim() &&
    (alpha ? /^#[0-9a-f]{6}([0-9a-f]{2})?$/i : /^#[0-9a-f]{6}$/i).test(value)
}

function colors(value, allowed, path) {
  return Object.fromEntries(Object.entries(fields(value, allowed, path)).map(([key, color]) => {
    if (!isThemeColor(color, key === 'wash')) throw new Error(`${path}.${key} 应为十六进制颜色`)
    return [key, color.toLowerCase()]
  }))
}

function variant(value, path) {
  const input = fields(value, ['palette', 'surfaces', 'motion'], path)
  const result = {}
  if (Object.hasOwn(input, 'palette')) result.palette = colors(input.palette, PALETTE_FIELDS, `${path}.palette`)
  if (Object.hasOwn(input, 'surfaces')) {
    result.surfaces = Object.fromEntries(Object.entries(fields(input.surfaces, SURFACE_FIELDS, `${path}.surfaces`))
      .map(([name, value]) => [name, colors(value, SURFACE_COLORS, `${path}.surfaces.${name}`)]))
  }
  if (Object.hasOwn(input, 'motion')) {
    result.motion = Object.fromEntries(Object.entries(fields(input.motion, MOTION_FIELDS, `${path}.motion`)).map(([key, value]) => {
      const low = key === 'pageMs' ? 120 : 0
      if (!Number.isInteger(value) || value < low || value > 500) throw new Error(`${path}.motion.${key} 应在 ${low}～500 ms 内`)
      return [key, value]
    }))
  }
  return result
}

export function normalizeThemePack(value) {
  const input = fields(value, ['schemaVersion', 'kind', 'id', 'label', 'base', 'artwork', 'variants'], '主题包')
  if (input.kind !== THEME_PACK_KIND || input.schemaVersion !== THEME_PACK_SCHEMA) throw new Error('主题包格式或版本不受支持')
  if (typeof input.id !== 'string' || input.id !== input.id.trim() || !/^[a-z][a-z0-9-]{0,31}$/.test(input.id)) {
    throw new Error('主题 ID 应为 1～32 个小写字母、数字或连字符，且以字母开头')
  }
  if (typeof input.label !== 'string' || !input.label.trim() || input.label.length > 40 ||
    /[\p{Cc}\p{Cf}<>]/u.test(input.label)) throw new Error('主题名称应为 1～40 个可见字符')
  if (!THEME_BASES.includes(input.base)) throw new Error('主题基线不受支持')
  const artwork = Object.hasOwn(input, 'artwork') ? fields(input.artwork, ARTWORK_FIELDS, 'artwork') : {}
  for (const [part, name] of Object.entries(artwork)) {
    if (!THEME_ARTWORK.includes(name)) throw new Error(`artwork.${part} 不支持指定的动效`)
  }
  const variants = fields(input.variants, ['light', 'dark'], 'variants')
  return {
    schemaVersion: THEME_PACK_SCHEMA,
    kind: THEME_PACK_KIND,
    id: input.id,
    label: input.label.trim(),
    base: input.base,
    ...(Object.hasOwn(input, 'artwork') ? { artwork: { ...artwork } } : {}),
    variants: { light: variant(variants.light, 'variants.light'), dark: variant(variants.dark, 'variants.dark') },
  }
}
