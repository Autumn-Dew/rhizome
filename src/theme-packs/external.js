import { readonly, shallowRef } from 'vue'
import { K_CUSTOM_THEME_PACKS } from '@/constants/storage-keys'
import { MAX_CUSTOM_THEME_PACKS, normalizeThemePack } from '../../electron/lib/theme-pack.mjs'

function loadPacks() {
  const packs = new Map()
  try {
    const saved = JSON.parse(localStorage.getItem(K_CUSTOM_THEME_PACKS) || '[]')
    if (Array.isArray(saved)) {
      for (const item of saved.slice(0, MAX_CUSTOM_THEME_PACKS)) {
        try {
          const pack = normalizeThemePack(item)
          packs.set(pack.id, pack)
        } catch { /* Keep individually valid packages. */ }
      }
    }
  } catch { /* A bad registry must not stop startup. */ }
  return [...packs.values()]
}

const installed = shallowRef(loadPacks())
export const customThemePacks = readonly(installed)

export function installThemePack(value, { replace = false } = {}) {
  const pack = normalizeThemePack(value)
  const existing = installed.value.some(item => item.id === pack.id)
  if (existing && !replace) return { ok: false, reason: 'duplicate' }
  if (!existing && installed.value.length >= MAX_CUSTOM_THEME_PACKS) return { ok: false, reason: 'limit' }
  const next = existing ? installed.value.map(item => item.id === pack.id ? pack : item) : [...installed.value, pack]
  localStorage.setItem(K_CUSTOM_THEME_PACKS, JSON.stringify(next))
  installed.value = next
  return { ok: true, styleId: `custom-${pack.id}` }
}

export function removeCustomThemePack(styleId) {
  const next = installed.value.filter(pack => `custom-${pack.id}` !== styleId)
  if (next.length === installed.value.length) return false
  localStorage.setItem(K_CUSTOM_THEME_PACKS, JSON.stringify(next))
  installed.value = next
  return true
}
