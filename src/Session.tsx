import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import {
  Check,
  ChevronRight,
  CircleStop,
  Frown,
  HeartPulse,
  Meh,
  Pause,
  Play,
  Smile,
  Timer,
} from 'lucide-react'
import { moves, workoutName } from './catalog'
import { clock } from './dates'
import { adaptation, advance, finish, nextAdjustment, sequence } from './engine'
import { ratings, type Active, type Rating } from './model'
import { SheetFrame, useApp } from './ui'

function Feedback({ state }: { state: Active }) {
  const { data, update, today, open, toast } = useApp()
  const [rating, setRating] = useState<Rating>()
  const [note, setNote] = useState('')
  const icons = { easy: Smile, right: Meh, hard: Frown, pain: HeartPulse }
  const response =
    rating && adaptation(data.profile, nextAdjustment(data.adjustment, rating, state), rating)
  function save() {
    if (!rating) return
    update(finish(data, state, today, rating, note))
    open(null)
    toast(rating === 'pain' ? 'Session logged · Plan on hold' : 'Session logged · ' + response)
  }
  return (
    <SheetFrame title="Session feedback">
      <div className="form-body">
        <div className="feedback-summary">
          <Timer size={21} />
          <b>{workoutName(state.plan.id)}</b>
          <span>{clock(state.elapsed)}</span>
        </div>
        <div className="stack">
          <h3>How did that feel?</h3>
          <div className="ratings">
            {(Object.keys(ratings) as Rating[]).map((key) => {
              const Icon = icons[key]
              return (
                <button key={key} aria-pressed={rating === key} onClick={() => setRating(key)}>
                  <Icon size={21} />
                  {ratings[key]}
                </button>
              )
            })}
          </div>
        </div>
        {response && (
          <p className="notice" role="status">
            {response}
          </p>
        )}
        <label className="field">
          Session notes <small>Optional</small>
          <textarea
            value={note}
            rows={3}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
            placeholder="What went well? What felt difficult?"
          />
        </label>
        {state.endedEarly && <p>This will be saved as a partial session.</p>}
      </div>
      <div className="sheet-foot">
        <button className="primary" disabled={!rating} onClick={save}>
          <Check size={19} />
          Save feedback
        </button>
      </div>
    </SheetFrame>
  )
}

export function Session({ state }: { state: Active }) {
  const { open, update, toast } = useApp()
  const [running, setRunning] = useState(state.index === 0 && state.elapsed === 0)
  const [stopping, setStopping] = useState(false)
  const stages = useMemo(() => sequence(state.plan), [state.plan])
  const stage = stages[state.index]
  const next = stages.slice(state.index + 1).find((s) => s.move !== 'rest')
  const [name, cue] =
    stage.move === 'rest'
      ? ['Rest', 'Catch your breath. Set up for the next move and pause for longer if needed.']
      : moves[stage.move]
  const tick = useEffectEvent((seconds: number) => {
    update({ active: advance(state, stages, seconds) })
  })
  useEffect(() => {
    if (!running || state.feedback) return
    // A phone locking mid-set would hide the timer. Stay awake only while it runs.
    let lock: WakeLockSentinel | undefined
    let stopped = false
    if (navigator.wakeLock && !document.hidden) {
      void navigator.wakeLock
        .request('screen')
        .then((result) => {
          if (stopped) void result.release()
          else lock = result
        })
        .catch(() => {
          /* Power saving mode may block this optional capability. */
        })
    }
    // Use elapsed time instead of counting callbacks. Hidden tabs never complete a session.
    let stamp = performance.now()
    const timer = window.setInterval(() => {
      const diff = Math.floor((performance.now() - stamp) / 1000)
      if (diff < 1) return
      if (document.hidden || diff > 5) {
        setRunning(false)
        return
      }
      stamp += diff * 1000
      tick(diff)
    }, 150)
    const suspend = () => {
      if (document.hidden) setRunning(false)
    }
    document.addEventListener('visibilitychange', suspend)
    return () => {
      stopped = true
      void lock?.release()
      clearInterval(timer)
      document.removeEventListener('visibilitychange', suspend)
    }
  }, [running, state.feedback])
  if (state.feedback) return <Feedback state={state} />
  function leave() {
    setRunning(false)
    open(null)
    toast('Workout paused · Resume from Home')
  }
  if (stopping)
    return (
      <SheetFrame title="End workout?" onClose={() => setStopping(false)}>
        <div className="form-body">
          <p>
            Stop if you feel pain or unwell. A partial session can still help adjust your next workout.
          </p>
          <button
            className="primary"
            onClick={() => {
              update({ active: { ...state, feedback: true, endedEarly: true } })
              setStopping(false)
            }}
          >
            Finish &amp; give feedback
          </button>
          <button className="secondary" onClick={leave}>
            Save &amp; exit
          </button>
          <button
            className="link danger center"
            onClick={() => {
              update({ active: null })
              open(null)
              toast('Workout discarded')
            }}
          >
            Discard session
          </button>
        </div>
      </SheetFrame>
    )
  return (
    <SheetFrame title={workoutName(state.plan.id)} onClose={leave}>
      <div className="player">
        <progress
          aria-label="Workout progress"
          max={stages.length}
          value={state.index + (1 - state.left / stage.seconds)}
        />
        <div className="eyebrow">{stage.label}</div>
        <h3 className="display" aria-live="polite">
          {name}
        </h3>
        <div className={'countdown' + (stage.move === 'rest' ? ' resting' : '')}>
          <svg viewBox="0 0 200 200" aria-hidden="true">
            <circle cx="100" cy="100" r="93" />
            <circle
              cx="100"
              cy="100"
              r="93"
              pathLength="100"
              strokeDasharray="100"
              strokeDashoffset={100 - (state.left / stage.seconds) * 100}
            />
          </svg>
          <strong role="timer">{clock(state.left)}</strong>
          <small>{running ? 'Remaining' : 'Paused'}</small>
        </div>
        <p>{cue}</p>
        <div className="up-next">
          {next && next.move !== 'rest' ? (
            <>
              Up next <b>{moves[next.move][0]}</b>
            </>
          ) : (
            'Finish at an easy pace'
          )}
        </div>
      </div>
      <div className="sheet-foot player-foot">
        <div className="pair">
          <button className="secondary" onClick={() => setRunning((r) => !r)}>
            {running ? (
              <>
                <Pause size={17} fill="currentColor" />
                Pause
              </>
            ) : (
              <>
                <Play size={17} fill="currentColor" />
                Resume
              </>
            )}
          </button>
          <button
            className="primary"
            onClick={() => update({ active: advance(state, stages, 0, true) })}
          >
            {next ? (stage.move === 'rest' ? 'Skip rest' : 'Done') : 'Finish'}
            <ChevronRight size={18} />
          </button>
        </div>
        <button
          className="link center"
          onClick={() => {
            setRunning(false)
            setStopping(true)
          }}
        >
          <CircleStop size={17} />
          End workout
        </button>
      </div>
    </SheetFrame>
  )
}
