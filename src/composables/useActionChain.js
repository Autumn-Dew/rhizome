// 动作链 — 存储 + 执行引擎
import { ref } from 'vue'
import { usePlayerStore } from '@/stores/playerStore'
import { K_ACTION_CHAINS } from '@/constants/storage-keys'
import { ACTION_CHAIN_SHORTCUT_DEFAULTS } from '@/constants/defaults'
import { comboLabel } from '@/composables/useShortcuts'

export { ACTION_TYPES } from '@/constants/defaults'

function loadAll() {
  try {
    const saved = JSON.parse(localStorage.getItem(K_ACTION_CHAINS))
    if (!Array.isArray(saved)) return []
    return saved.slice(0, ACTION_CHAIN_SHORTCUT_DEFAULTS.length).map((chain, index) => ({
      ...chain,
      shortcut: chain.shortcut === null || typeof chain.shortcut?.code === 'string'
        ? chain.shortcut
        : { ...ACTION_CHAIN_SHORTCUT_DEFAULTS[index] },
    }))
  } catch {
    return []
  }
}

const chains = ref(loadAll())
const unavailableShortcuts = ref([])
let updating = false

async function registerShortcuts(list, requiredId) {
  const bindings = list.filter(chain => chain.shortcut).map(chain => ({
    id: chain.id, combo: { ...chain.shortcut },
  }))
  try {
    const response = await window.electron?.updateActionChainShortcuts?.(bindings, requiredId)
    return response ?? { ok: true, unavailable: [] }
  } catch {
    return { ok: false, reason: 'sync' }
  }
}

export async function syncActionChainShortcuts() {
  const result = await registerShortcuts(chains.value)
  if (result.ok) unavailableShortcuts.value = result.unavailable
  else unavailableShortcuts.value = chains.value.filter(chain => chain.shortcut).map(chain => chain.id)
}

async function commit(next, requiredId) {
  if (updating) return { ok: false, reason: 'busy' }
  updating = true
  try {
    const result = await registerShortcuts(next, requiredId)
    if (!result.ok) return result
    try {
      localStorage.setItem(K_ACTION_CHAINS, JSON.stringify(next))
    } catch {
      await syncActionChainShortcuts()
      return { ok: false, reason: 'storage' }
    }
    chains.value = next
    unavailableShortcuts.value = result.unavailable
    return result
  } finally {
    updating = false
  }
}

export function useActionChain() {
  // 在 setup 上下文中捕获 store 引用，确保 IPC 回调中也能触发响应式更新
  const store = usePlayerStore()

  function add(name, actions, shortcut) {
    if (chains.value.length >= ACTION_CHAIN_SHORTCUT_DEFAULTS.length) return { ok: false, reason: 'limit' }
    const id = Math.max(Date.now(), ...chains.value.map(chain => chain.id + 1))
    return commit([...chains.value, { id, name, actions, shortcut }], id)
  }
  function update(id, name, actions, shortcut) {
    const previous = chains.value.find(chain => chain.id === id)
    const changed = comboLabel(previous?.shortcut) !== comboLabel(shortcut)
    return commit(chains.value.map(chain => chain.id === id ? { ...chain, name, actions, shortcut } : chain), changed ? id : undefined)
  }
  function remove(id) {
    return commit(chains.value.filter(chain => chain.id !== id))
  }
  function execute(chain) {
    const api = window.electron
    for (const act of chain.actions) {
      switch (act.type) {
        case 'play':
          if (!store.isPlaying) {
            if (store.currentSong && !store.audio) store.playGlobalSong(store.currentSong)
            else store.togglePlay()
          }
          break
        case 'pause': if (store.isPlaying) store.togglePlay(); break
        case 'next': store.nextSong(); break
        case 'prev': store.prevSong(); break
        case 'setVolume': store.setAudioVolume(Math.max(0, Math.min(1, Number(act.params?.volume ?? 0.8) || 0))); break
        case 'setPlayMode': store.setPlayMode(act.params?.mode || 'list'); break
        case 'showDesktopLyrics': api?.showDesktopLyrics?.(); break
        case 'hideDesktopLyrics': api?.hideDesktopLyrics?.(); break
      }
    }
  }

  return { chains, unavailableShortcuts, add, update, remove, execute }
}
