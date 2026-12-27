const KEY_CODE = /^(?:Digit[0-9]|Key[A-Z]|F(?:[1-9]|1[0-2]))$/

function createActionChainShortcutRegistry(globalShortcut, buildAccelerator, execute) {
    let active = new Map()

    function replace(bindings, requiredId) {
        if (!Array.isArray(bindings) || bindings.length > 5) return { ok: false, reason: 'invalid' }
        const desired = new Map()
        const ids = new Set()
        for (const binding of bindings) {
            const { id, combo } = binding || {}
            if (!Number.isSafeInteger(id) || ids.has(id) || !combo ||
                typeof combo.code !== 'string' || !KEY_CODE.test(combo.code) ||
                !['ctrl', 'shift', 'alt'].every(key => typeof combo[key] === 'boolean') ||
                (!combo.ctrl && !combo.alt)) return { ok: false, reason: 'invalid' }
            ids.add(id)
            const accelerator = buildAccelerator(combo)
            if (desired.has(accelerator)) return { ok: false, reason: 'duplicate' }
            desired.set(accelerator, id)
        }

        const newlyRegistered = []
        const unavailable = []
        for (const [accelerator, id] of desired) {
            if (active.has(accelerator)) continue
            let registered
            try {
                registered = globalShortcut.register(accelerator, () => {
                    const chainId = active.get(accelerator)
                    if (chainId !== undefined) execute(chainId)
                })
            } catch {
                registered = false
            }
            if (registered) {
                newlyRegistered.push(accelerator)
            } else if (id === requiredId) {
                for (const added of newlyRegistered) globalShortcut.unregister(added)
                return { ok: false, reason: 'unavailable' }
            } else {
                unavailable.push(id)
                desired.delete(accelerator)
            }
        }

        for (const accelerator of active.keys()) {
            if (!desired.has(accelerator)) globalShortcut.unregister(accelerator)
        }
        active = desired
        return { ok: true, unavailable }
    }

    return { replace }
}

module.exports = { createActionChainShortcutRegistry }
