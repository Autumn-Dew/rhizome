// 音频设备路由 — 枚举输出设备、切换、热插拔监听
import { ref, onMounted } from 'vue'
import { K_AUDIO_DEVICE } from '@/constants/storage-keys'

// 模块级单例：MainLayout 与 SettingsPage 各自调用 useAudioDevice 时共享选中设备状态，
// 避免两个实例的 selectedId 不同步导致热插拔误判
const selectedId = ref(localStorage.getItem(K_AUDIO_DEVICE) || '')
const pendingOutputs = new WeakMap()

export function pendingMusicOutput(audio) {
  return pendingOutputs.get(audio)
}

export function routeMusicOutput(audio, id) {
  if (!audio?.setSinkId) return Promise.resolve(false)
  const previous = pendingOutputs.get(audio) ?? Promise.resolve()
  const pending = previous.then(async () => {
    if (audio.sinkId === id) return true
    try {
      await audio.setSinkId(id)
      return true
    } catch (error) {
      console.warn('[audio] 无法切换音频输出', error)
      if (id && audio.sinkId !== '') {
        try { await audio.setSinkId('') } catch {}
      }
      return false
    }
  }).finally(() => {
    if (pendingOutputs.get(audio) === pending) pendingOutputs.delete(audio)
  })
  pendingOutputs.set(audio, pending)
  return pending
}

export function useAudioDevice() {
  const devices = ref([])
  let knownIds = new Set()

  async function refresh() {
    try {
      const all = await navigator.mediaDevices.enumerateDevices()
      devices.value = all.filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default')
      return all.filter(d => d.kind === 'audiooutput' && d.deviceId)
    } catch {
      devices.value = []
      return []
    }
  }

  function select(deviceId) {
    selectedId.value = deviceId || ''
    localStorage.setItem(K_AUDIO_DEVICE, deviceId || '')
  }

  function applyTo(audio) {
    return routeMusicOutput(audio, selectedId.value)
  }

  // 热插拔同步：
  //   - 接入新设备 → 自动切换并持久化
  //   - 当前选中设备断开 → 回退系统默认设备（setSinkId('')）
  async function syncDeviceChange(getAudio) {
    const audioOut = await refresh()
    const currentIds = new Set(audioOut.map(d => d.deviceId))
    const audio = typeof getAudio === 'function' ? getAudio() : null
    const isFirst = knownIds.size === 0

    if (!isFirst) {
      for (const id of currentIds) {
        if (!knownIds.has(id)) {
          select(id)
          void routeMusicOutput(audio, id)
        }
      }
      for (const id of knownIds) {
        if (!currentIds.has(id) && selectedId.value === id) {
          select('')
          void routeMusicOutput(audio, '')
        }
      }
    }
    knownIds = currentIds
  }

  onMounted(() => { refresh() })

  return { devices, selectedId, refresh, select, applyTo, syncDeviceChange }
}
