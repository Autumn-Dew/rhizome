import { BUILTIN_THEME_PACKS } from '@/theme-packs'
import { computed, shallowRef } from 'vue'
import { K_HIDDEN_THEME_STYLES } from '@/constants/storage-keys'
import { normalizeThemePack, THEME_PACK_KIND, THEME_PACK_SCHEMA } from '../../electron/lib/theme-pack.mjs'
import { customThemePacks, removeCustomThemePack } from '@/theme-packs/external'
import { PAGE_ENTRANCE_DURATIONS } from '@/constants/theme-motion'

export const DEFAULT_THEME_ID = 'light'
export const DEFAULT_THEME_STYLE_ID = 'classic'

// 经典是应用的基线，外观包仅在其之上添加其他风格。
const classic = {
  id: DEFAULT_THEME_STYLE_ID,
  label: '经典',
  variants: [
    { id: 'light', label: '浅色', class: 'theme-white', dark: false },
    { id: 'dark', label: '深色', class: 'theme-dark', dark: true },
  ],
}
const styles = [classic, ...BUILTIN_THEME_PACKS]
const stylesById = new Map(styles.map(style => [style.id, style]))
const byVariant = new Map(styles.flatMap(style =>
  style.variants.map(theme => [theme.id, { theme, style }])))

export const THEMES = [...byVariant.values()].map(({ theme }) => theme)
export const THEME_STYLES = styles.map(({ id, label }) => ({ id, label }))

function loadHiddenThemeStyles() {
  try {
    const saved = JSON.parse(localStorage.getItem(K_HIDDEN_THEME_STYLES) || '[]')
    const hidden = Array.isArray(saved) ? THEME_STYLES.filter(({ id }) => saved.includes(id)).map(({ id }) => id) : []
    return hidden.length < styles.length ? hidden : hidden.filter(id => id !== DEFAULT_THEME_STYLE_ID)
  } catch {
    return []
  }
}

const hiddenStyles = shallowRef(loadHiddenThemeStyles())

function saveHiddenThemeStyles(ids) {
  localStorage.setItem(K_HIDDEN_THEME_STYLES, JSON.stringify(ids))
  hiddenStyles.value = ids
}

const customStyles = computed(() => customThemePacks.value.map(pack => {
  const base = stylesById.get(pack.base)
  const id = `custom-${pack.id}`
  return {
    id, label: pack.label, pack,
    variants: base.variants.map(builtIn => {
      const mode = builtIn.dark ? 'dark' : 'light'
      const variant = pack.variants[mode]
      return {
        ...builtIn,
        ...variant,
        id: `${id}-${mode}`,
        label: `${pack.label}${builtIn.dark ? '深色' : '浅色'}`,
        appearanceId: builtIn.id,
        baseStyle: pack.base,
        artwork: pack.artwork,
      }
    }),
  }
}))
const customByVariant = computed(() => new Map(customStyles.value.flatMap(style =>
  style.variants.map(theme => [theme.id, { theme, style }]))))
const resolveVariant = id => byVariant.get(id) ?? customByVariant.value.get(id)
const resolveStyle = id => stylesById.get(id) ?? customStyles.value.find(style => style.id === id)

export function availableThemeStyles() {
  return [...THEME_STYLES.filter(({ id }) => !hiddenStyles.value.includes(id)),
    ...customStyles.value.map(({ id, label }) => ({ id, label }))]
}

export function availableThemes() {
  return [...styles.filter(({ id }) => !hiddenStyles.value.includes(id)).flatMap(style => style.variants),
    ...customStyles.value.flatMap(style => style.variants)]
}

export function hiddenThemeStyles() {
  return THEME_STYLES.filter(({ id }) => hiddenStyles.value.includes(id))
}

export function canRemoveThemeStyle(id) {
  return stylesById.has(id)
    ? !hiddenStyles.value.includes(id) && hiddenStyles.value.length < styles.length - 1
    : !!resolveStyle(id)
}

export function removeThemeStyle(id) {
  if (!canRemoveThemeStyle(id)) return false
  if (!stylesById.has(id)) return removeCustomThemePack(id)
  saveHiddenThemeStyles([...hiddenStyles.value, id])
  return true
}

export function restoreThemeStyle(id) {
  if (!hiddenStyles.value.includes(id)) return false
  saveHiddenThemeStyles(hiddenStyles.value.filter(item => item !== id))
  return true
}

export function isThemeAvailable(id) {
  const entry = resolveVariant(id)
  return !!entry && !hiddenStyles.value.includes(entry.style.id)
}

export function getTheme(id) {
  return resolveVariant(id)?.theme ?? classic.variants[0]
}

export function themeStyleId(id) {
  return resolveVariant(id)?.style.id ?? DEFAULT_THEME_STYLE_ID
}

export function themeArtworkStyle(id, part) {
  const theme = getTheme(id)
  return theme.artwork?.[part] ?? theme.baseStyle ?? themeStyleId(id)
}

export function themeAppearanceId(id) {
  const theme = getTheme(id)
  return theme.appearanceId ?? theme.id
}

export function themePageDuration(id) {
  return getTheme(id).motion?.pageMs ?? PAGE_ENTRANCE_DURATIONS[themeArtworkStyle(id, 'page')]
}

export function themeIsDark(id) {
  return getTheme(id).dark
}

export function themeIdForStyle(styleId, currentId) {
  const style = resolveStyle(styleId) ?? classic
  return style.variants.find(theme => theme.dark === themeIsDark(currentId)).id
}

export function toggleThemeId(id) {
  const entry = resolveVariant(id)
  if (!entry) return DEFAULT_THEME_ID
  return entry.style.variants.find(theme => theme.dark !== entry.theme.dark).id
}

export function exportableThemePack(id) {
  const style = resolveStyle(id)
  if (!style || style.id === DEFAULT_THEME_STYLE_ID) return null
  if (style.pack) return normalizeThemePack(style.pack)
  return {
    schemaVersion: THEME_PACK_SCHEMA, kind: THEME_PACK_KIND,
    id: `preset-${style.id}`, label: style.label, base: style.id, variants: { light: {}, dark: {} },
  }
}
