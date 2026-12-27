// A captured stream feeds the analyser without taking over the media element's output.
let audioCtx = null
let analyser = null
let monitor = null
const requests = new Map()

function releaseMonitor() {
  if (!monitor) return
  const { stream, syncTrack, source } = monitor
  monitor = null
  stream.removeEventListener('addtrack', syncTrack)
  stream.removeEventListener('removetrack', syncTrack)
  source?.disconnect(analyser)
  for (const track of stream.getTracks()) track.stop()
}

function syncMonitor() {
  const audio = [...requests.values()].at(-1)
  if (monitor?.audio === audio) return !!monitor
  releaseMonitor()
  if (!audio || !analyser || typeof audio.captureStream !== 'function') return false

  let stream
  try {
    stream = audio.captureStream()
  } catch (error) {
    console.warn('[spectrum] 无法读取音频监测流', error)
    return false
  }
  const active = { audio, stream, track: null, source: null, syncTrack: null }
  active.syncTrack = () => {
    if (monitor !== active) return
    const track = stream.getAudioTracks().find(item => item.readyState !== 'ended') ?? null
    if (active.track === track) return
    active.source?.disconnect(analyser)
    active.source = null
    active.track = track
    if (!track) return
    try {
      const source = audioCtx.createMediaStreamSource(stream)
      source.connect(analyser)
      active.source = source
    } catch (error) {
      console.warn('[spectrum] 无法连接监测流', error)
    }
  }
  monitor = active
  stream.addEventListener('addtrack', active.syncTrack)
  stream.addEventListener('removetrack', active.syncTrack)
  active.syncTrack()
  return true
}

export function useSpectrumEngine() {
  const client = {}

  function ensure() {
    if (analyser) return true
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return false
    try {
      audioCtx ??= new Context({ sinkId: { type: 'none' } })
      analyser = audioCtx.createAnalyser()
      analyser.fftSize = 2048
      analyser.smoothingTimeConstant = 0.56
      return true
    } catch (error) {
      console.warn('[spectrum] 无法创建分析器', error)
      return false
    }
  }

  function connect(audio) {
    if (!audio || !ensure()) return false
    requests.delete(client)
    requests.set(client, audio)
    return syncMonitor()
  }

  function disconnect() {
    if (requests.delete(client) && !requests.size) releaseMonitor()
  }

  function resume() {
    if (audioCtx?.state === 'suspended') {
      void audioCtx.resume().catch(error => console.warn('[spectrum] 无法开始分析', error))
    }
  }

  return { ensure, connect, disconnect, resume, analyser: () => analyser }
}
