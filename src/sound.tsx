import { useEffect, useSyncExternalStore } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import cues from './cues.json'

type Cue = keyof typeof cues
const key = 'tojimaker.interface-volume'
const listeners = new Set<() => void>()
function readVolume() {
  try {
    const saved = Number(localStorage.getItem(key))
    if (Number.isInteger(saved) && Math.abs(saved) <= 100 && saved !== 0) return saved
  } catch {
    /* Storage may be disabled. Keep the switch usable for this visit. */
  }
  return 45
}

// A negative value remembers the previous volume while muted, independently of profile imports.
let volume = readVolume()
let context: AudioContext | undefined
let decoded: Promise<AudioBuffer | undefined> | undefined
let bytes: Promise<ArrayBuffer | undefined> | undefined
let queued: Cue | undefined
let serial = 0
const active = new Set<AudioBufferSourceNode>()
let celebration: AudioBufferSourceNode | undefined
function stop() {
  serial++
  queued = undefined
  for (const source of active) source.stop()
  active.clear()
}
function setVolume(value: number, persist = true) {
  volume = value
  if (volume < 0) stop()
  if (persist) {
    try {
      localStorage.setItem(key, String(value))
    } catch {
      /* Session only. */
    }
  }
  listeners.forEach((notify) => notify())
}
function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
  }
}
function useVolume() {
  return useSyncExternalStore(subscribe, () => volume)
}
const load = () =>
  fetch('/interface.wav')
    .then((r) => (r.ok ? r.arrayBuffer() : undefined))
    .catch(() => undefined)
function prepare() {
  if (!window.AudioContext) return
  try {
    const ctx = (context ??= new AudioContext())
    if (ctx.state !== 'running') void ctx.resume().catch(() => {})
    decoded ??= (bytes ??= load()).then((raw) => raw && ctx.decodeAudioData(raw)).catch(() => undefined)
  } catch {
    /* Controls work without Web Audio. */
  }
}
async function play(name: Cue, id: number) {
  const buffer = await decoded
  if (!buffer) {
    decoded = undefined
    bytes = undefined
    return
  }
  if (!context || volume < 0 || document.hidden || id !== serial || context.state !== 'running') return
  const node = context.createBufferSource()
  node.buffer = buffer
  const level = context.createGain()
  level.gain.value = volume / 100
  node.connect(level).connect(context.destination)
  // A quick replay should restart the rise without layering two impacts.
  if (name === 'ascend') {
    celebration?.stop()
    celebration = node
  }
  active.add(node)
  node.onended = () => {
    if (celebration === node) celebration = undefined
    active.delete(node)
    node.disconnect()
    level.disconnect()
  }
  const [start, duration] = cues[name]
  node.start(0, start, duration)
}

// Coalesce click, form and dialog events before the next paint. Background changes stay silent.
const priority: Cue[] = ['tap', 'select', 'close', 'open', 'page', 'save', 'award', 'ascend', 'error']
export function feedback(cue: Cue) {
  if (volume < 0 || document.hidden) return
  if (queued) {
    if (priority.indexOf(cue) > priority.indexOf(queued)) queued = cue
    return
  }
  prepare()
  queued = cue
  const id = ++serial
  requestAnimationFrame(() => {
    if (id !== serial || !queued) return
    const chosen = queued
    queued = undefined
    void play(chosen, id).catch(() => {})
  })
}
export function pendingFeedback(cue: Cue) {
  if (queued) feedback(cue)
}

export function useInteractionFeedback() {
  useEffect(() => {
    if (volume > 0) bytes ??= load()
    function click(event: MouseEvent) {
      if (!(event.target instanceof Element)) return
      const control = event.target.closest('button,a[href],summary,input,select,textarea')
      if (!control || control.matches(':disabled,[data-silent],[type=file],[type=range]')) return
      const name = control.getAttribute('data-cue')
      if (name && Object.hasOwn(cues, name)) feedback(name as Cue)
      else if (control.matches('a[href^="#"]')) feedback('page')
      else if (control.matches('button[aria-pressed],summary,input[type=checkbox],input[type=radio]'))
        feedback('select')
      else feedback('tap')
    }
    function change(event: Event) {
      if (event.target instanceof Element && event.target.matches('select,input[type=range]'))
        feedback('select')
    }
    const submit = (event: SubmitEvent) =>
      feedback(event.submitter?.matches('[data-cue=page]') ? 'page' : 'save')
    const invalid = () => feedback('error')
    const hide = () => {
      if (document.hidden) stop()
    }
    const sync = (e: StorageEvent) => {
      if (e.key === key || e.key === null) setVolume(readVolume(), false)
    }
    document.addEventListener('click', click, true)
    document.addEventListener('change', change, true)
    document.addEventListener('submit', submit, true)
    document.addEventListener('invalid', invalid, true)
    document.addEventListener('visibilitychange', hide)
    window.addEventListener('storage', sync)
    return () => {
      document.removeEventListener('click', click, true)
      document.removeEventListener('change', change, true)
      document.removeEventListener('submit', submit, true)
      document.removeEventListener('invalid', invalid, true)
      document.removeEventListener('visibilitychange', hide)
      window.removeEventListener('storage', sync)
    }
  }, [])
}

export function SoundButton() {
  const current = useVolume()
  const label = current > 0 ? 'Mute sound effects' : 'Enable sound effects'
  return (
    <button
      type="button"
      data-silent
      className="icon sound-toggle"
      aria-label={label}
      title={label}
      onClick={() => {
        setVolume(-current)
        if (current < 0) feedback('select')
      }}
    >
      {current > 0 ? <Volume2 /> : <VolumeX />}
    </button>
  )
}
export function SoundSettings() {
  const current = useVolume()
  return (
    <div className="sound-settings">
      <SoundButton />
      <label htmlFor="interface-volume">Sound effects</label>
      <span>{current > 0 ? current + '%' : 'Muted'}</span>
      <input
        type="range"
        id="interface-volume"
        min={0}
        max={100}
        step={5}
        value={Math.max(0, current)}
        onChange={(e) => setVolume(+e.target.value || -Math.abs(current))}
      />
    </div>
  )
}
