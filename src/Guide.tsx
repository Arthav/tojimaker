import { MediaImage } from './MediaImage'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, CirclePlay, Maximize2, Pause, Play, RotateCcw, Search } from 'lucide-react'
import { matchesSearch, moves, type Move } from './catalog'
import { coaching, movementGroups, substitutions } from './coaching'
import { equipment } from './model'
import { skillStep } from './progression'
import { SheetFrame, useApp } from './ui'

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export function Film({ move, expand }: { move: Move; expand?: () => void }) {
  const video = useRef<HTMLVideoElement>(null)
  const [playing, change] = useState(false)
  const [slow, speed] = useState(false)
  const [error, failed] = useState(false)
  const [ready, setReady] = useState(false)
  const [waiting, setWaiting] = useState(false)
  const [position, seek] = useState(0)
  const title = moves[move][0]
  const toggleLabel = error
    ? 'Retry demo'
    : waiting
      ? 'Cancel loading'
      : playing
        ? 'Pause demo'
        : 'Play demo'
  const poster = '/demos/' + move + '.webp'
  function play() {
    const player = video.current
    if (!player) return
    if (player.error) {
      failed(false)
      setReady(false)
      player.load()
      player.playbackRate = slow ? 0.5 : 1
    }
    setWaiting(player.readyState < 3)
    void player.play().catch((reason: DOMException) => {
      if (reason.name === 'AbortError') return
      setWaiting(false)
      change(false)
      if (reason.name !== 'NotAllowedError') failed(true)
    })
  }
  useEffect(() => {
    const player = video.current!
    player.muted = true
    if (!reduced()) play()
    // Backgrounding the app pauses the workout. Resume only the preview the user was watching.
    let resume = false
    const hide = () => {
      if (document.hidden) {
        resume = !player.paused
        player.pause()
      } else if (resume) {
        resume = false
        play()
      }
    }
    document.addEventListener('visibilitychange', hide)
    return () => {
      player.pause()
      document.removeEventListener('visibilitychange', hide)
    }
  }, [move])
  return (
    <div className={'film' + (expand ? ' compact' : '')}>
      <div className="frame">
        <video
          ref={video}
          src={'/demos/' + move + '.mp4'}
          poster={poster}
          muted
          loop
          playsInline
          preload="none"
          aria-label={title + ' demonstration'}
          onLoadedData={() => setReady(true)}
          onWaiting={(e) => setWaiting(!e.currentTarget.paused)}
          onPlaying={() => {
            setReady(true)
            setWaiting(false)
            change(true)
          }}
          onPause={() => {
            setWaiting(false)
            change(false)
          }}
          onTimeUpdate={
            expand
              ? undefined
              : () => {
                  const v = video.current
                  if (v?.duration) seek(Math.round((1000 * v.currentTime) / v.duration))
                }
          }
          onError={() => {
            setWaiting(false)
            change(false)
            failed(true)
          }}
        />
        {(!ready || error) && (
          <MediaImage className="film-poster" src={poster} alt="" fetchPriority="high" />
        )}
        {(error || waiting) && (
          <span role="status" className="clip-error">
            {error ? 'Video unavailable' : 'Loading demo'}
          </span>
        )}
        {expand && (
          <button onClick={expand} aria-label={'Practice ' + title}>
            <span>
              <Maximize2 size={15} />
              Practice
            </span>
          </button>
        )}
        <button
          className="film-toggle"
          onClick={() => (playing || waiting ? video.current?.pause() : play())}
          aria-label={toggleLabel}
        >
          {error ? (
            <RotateCcw size={17} />
          ) : playing || waiting ? (
            <Pause size={17} />
          ) : (
            <Play size={17} />
          )}
          {(expand || error) && toggleLabel}
        </button>
      </div>
      {!expand && !error && (
        <div className="film-tools">
          <button
            className="icon"
            aria-label="Restart demo"
            onClick={() => {
              video.current!.currentTime = 0
              play()
            }}
          >
            <RotateCcw size={18} />
          </button>
          <input
            type="range"
            aria-label="Demo position"
            min={0}
            max={1000}
            value={position}
            onChange={(e) => {
              const v = video.current!
              v.pause()
              const pos = +e.target.value
              if (v.duration) v.currentTime = (pos * v.duration) / 1000
              seek(pos)
            }}
          />
          <button
            aria-pressed={slow}
            onClick={() => {
              video.current!.playbackRate = slow ? 1 : 0.5
              speed(!slow)
            }}
          >
            0.5× speed
          </button>
        </div>
      )}
    </div>
  )
}

export function Guide({
  move,
  back,
  children,
  footer,
  before,
}: {
  move: Move
  back: () => void
  children?: ReactNode
  footer?: ReactNode
  before?: ReactNode
}) {
  const { data } = useApp()
  const [alternative, view] = useState<Move>()
  if (alternative)
    return (
      <Guide move={alternative} back={() => view(undefined)}>
        <button className="secondary" onClick={() => view(undefined)}>
          Back to {moves[move][0]}
        </button>
      </Guide>
    )
  const easier = substitutions(move, data.profile)[0]
  const [name, cue] = moves[move]
  const step = skillStep(move)
  const [brief, mistake] = coaching[move]
  return (
    <SheetFrame title={name} wide onBack={back} onClose={back}>
      <div className="form-body guide-body">
        {step && (
          <div className="guide-level">
            {step.name}{' '}
            <strong>
              Level {step.level} of {step.total}
            </strong>
          </div>
        )}
        {before}
        <Film move={move} key={move} />
        {footer && children}
        <div className="stack">
          <h3>{brief}</h3>
          <p>{equipment([move])}</p>
          <ol>
            {cue.split(/\. (?=[A-Z])/).map((s) => (
              <li key={s}>{s.replace(/\.$/, '')}.</li>
            ))}
          </ol>
          <p className="notice">
            <b>Form check</b> · {mistake}
          </p>
        </div>
        {!footer &&
          (children || (
            <button className="option drill" onClick={() => view(easier)}>
              <MediaImage thumbnail src={'/demos/' + easier + '.webp'} alt="" />
              <span>
                Try {moves[easier][0]}
                <small>Watch an alternative</small>
              </span>
              <ArrowRight size={17} />
            </button>
          ))}
      </div>
      <div className="sheet-foot">
        {footer || (
          <button className="primary" onClick={back}>
            Done practicing
          </button>
        )}
      </div>
    </SheetFrame>
  )
}
export function LearnButton() {
  const { open } = useApp()
  return (
    <button className="learn-link panel" onClick={() => open({ kind: 'learn' })}>
      <MediaImage thumbnail src="/demos/squat.webp" alt="" />
      <span>
        <b>Exercise guide</b>
        <small>Watch and practice all {Object.keys(moves).length} moves</small>
      </span>
      <CirclePlay size={27} />
    </button>
  )
}
export function MovementLibrary() {
  const [move, choose] = useState<Move>()
  const [query, search] = useState('')
  if (move) return <Guide move={move} back={() => choose(undefined)} />
  const found = Object.entries(movementGroups)
    .map(([name, items]) => ({
      name,
      items: items.filter((k) => matchesSearch(query, name, moves[k][0], equipment([k]))),
    }))
    .filter((g) => g.items.length)
  return (
    <SheetFrame title="Exercise guide" wide>
      <div className="form-body">
        <label className="search">
          <Search size={19} />
          <input
            type="search"
            placeholder="Find a move or equipment"
            aria-label="Find a move or equipment"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        {!found.length && <p>No matches. Try “chair” or “wall”.</p>}
        {found.map((g) => (
          <div key={g.name} className="stack">
            <h3>{g.name}</h3>
            <div className="drill-grid">
              {g.items.map((m) => (
                <button key={m} onClick={() => choose(m)}>
                  <MediaImage thumbnail src={'/demos/' + m + '.webp'} loading="lazy" alt="" />
                  <span>
                    {moves[m][0]} <ArrowRight size={14} />
                  </span>
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </SheetFrame>
  )
}
