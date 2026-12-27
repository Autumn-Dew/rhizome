import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
})

it('shares a passive capture, handles late audio tracks, and releases it after both views close', async () => {
    vi.resetModules()
    const analyser = { connect: vi.fn() }
    const source = { connect: vi.fn(), disconnect: vi.fn() }
    const createStreamSource = vi.fn(() => source)
    const createMediaElementSource = vi.fn()
    const options = vi.fn()
    vi.stubGlobal('AudioContext', class {
        constructor(value) { options(value) }
        createAnalyser = () => analyser
        createMediaStreamSource = createStreamSource
        createMediaElementSource = createMediaElementSource
    })

    const stream = new EventTarget()
    const tracks = []
    stream.getAudioTracks = () => tracks
    stream.getTracks = () => tracks
    const audio = { captureStream: vi.fn(() => stream) }
    const { useSpectrumEngine } = await import('../useSpectrumEngine')
    const first = useSpectrumEngine()
    const second = useSpectrumEngine()
    expect(first.connect(audio)).toBe(true)
    expect(second.connect(audio)).toBe(true)
    expect(options).toHaveBeenCalledWith({ sinkId: { type: 'none' } })
    expect(audio.captureStream).toHaveBeenCalledOnce()
    expect(createStreamSource).not.toHaveBeenCalled()

    const track = { readyState: 'live', stop: vi.fn() }
    tracks.push(track)
    stream.dispatchEvent(new Event('addtrack'))
    expect(createStreamSource).toHaveBeenCalledExactlyOnceWith(stream)
    expect(source.connect).toHaveBeenCalledExactlyOnceWith(analyser)
    expect(createMediaElementSource).not.toHaveBeenCalled()
    expect(analyser.connect).not.toHaveBeenCalled()

    first.disconnect()
    expect(track.stop).not.toHaveBeenCalled()
    second.disconnect()
    expect(track.stop).toHaveBeenCalledOnce()
    expect(source.disconnect).toHaveBeenCalledWith(analyser)
})

it('switches the analyser to the new track without routing either element through Web Audio', async () => {
    vi.resetModules()
    const source = { connect: vi.fn(), disconnect: vi.fn() }
    const makeAudio = () => {
        const track = { readyState: 'live', stop: vi.fn() }
        const stream = new EventTarget()
        stream.getTracks = stream.getAudioTracks = () => [track]
        return { track, captureStream: vi.fn(() => stream) }
    }
    vi.stubGlobal('AudioContext', class {
        createAnalyser = () => ({})
        createMediaStreamSource = () => source
    })
    const { useSpectrumEngine } = await import('../useSpectrumEngine')
    const engine = useSpectrumEngine()
    const first = makeAudio()
    const second = makeAudio()
    engine.connect(first)
    engine.connect(second)
    expect(first.track.stop).toHaveBeenCalledOnce()
    expect(second.captureStream).toHaveBeenCalledOnce()
    expect(second.track.stop).not.toHaveBeenCalled()
    engine.disconnect()
    expect(second.track.stop).toHaveBeenCalledOnce()
})
