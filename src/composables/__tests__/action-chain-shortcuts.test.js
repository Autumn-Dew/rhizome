import { describe, expect, it, vi } from 'vitest'
import { createActionChainShortcutRegistry } from '../../../electron/lib/action-chain-shortcuts.cjs'
import { ACTION_CHAIN_SHORTCUT_DEFAULTS } from '../../constants/defaults'

function setup(blocked = []) {
  const registered = new Map()
  const api = {
    register(key, handler) {
      if (registered.has(key) || blocked.includes(key)) return false
      registered.set(key, handler)
      return true
    },
    unregister(key) { registered.delete(key) },
  }
  const execute = vi.fn()
  const keyFor = combo => [combo.ctrl && 'Ctrl', combo.shift && 'Shift', combo.alt && 'Alt',
    combo.code.replace(/^Digit|^Key/, '')].filter(Boolean).join('+')
  const binding = (id, index) => ({ id, combo: ACTION_CHAIN_SHORTCUT_DEFAULTS[index] })
  return { registered, api, execute, binding, ...createActionChainShortcutRegistry(api, keyFor, execute) }
}

describe('action chain global shortcuts', () => {
  it('registers the new defaults and triggers by id after another chain is removed', () => {
    const { binding, replace, registered, execute } = setup()
    expect(replace([binding(100, 0), binding(200, 1)])).toEqual({ ok: true, unavailable: [] })
    expect(replace([binding(200, 1)])).toEqual({ ok: true, unavailable: [] })
    expect(registered.has('Ctrl+Shift+1')).toBe(false)
    registered.get('Ctrl+Shift+2')()
    expect(execute).toHaveBeenCalledWith(200)
  })

  it('keeps the previous configuration when a requested key is occupied', () => {
    const { binding, replace, registered, api, execute } = setup(['Ctrl+Shift+3'])
    const playback = () => {}
    api.register('Ctrl+P', playback)
    replace([binding(100, 0)])
    expect(replace([binding(200, 1), binding(100, 2)], 100)).toEqual({ ok: false, reason: 'unavailable' })
    expect([...registered.keys()]).toEqual(['Ctrl+P', 'Ctrl+Shift+1'])
    registered.get('Ctrl+Shift+1')()
    expect(execute).toHaveBeenCalledWith(100)
  })

  it('keeps other working shortcuts if one saved shortcut was taken by another app', () => {
    const { binding, replace, registered } = setup(['Ctrl+Shift+1'])
    expect(replace([binding(100, 0), binding(200, 1)])).toEqual({ ok: true, unavailable: [100] })
    expect([...registered.keys()]).toEqual(['Ctrl+Shift+2'])
  })

  it('rejects duplicate shortcuts and disallows Shift-only combinations', () => {
    const { binding, replace, registered } = setup()
    expect(replace([binding(100, 0), binding(200, 0)], 200)).toEqual({ ok: false, reason: 'duplicate' })
    expect(replace([{ id: 100, combo: { code: 'KeyA', shift: true, ctrl: false, alt: false } }], 100)).toEqual({ ok: false, reason: 'invalid' })
    expect(registered.size).toBe(0)
  })
})
