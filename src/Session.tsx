import { PlanMoves } from './PlanMoves'
import { supportMoves, workoutEquipment } from './routine'
import { MediaImage } from './MediaImage'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  CircleStop,
  Pause,
  Play,
  Repeat2,
  Volume2,
  Vibrate,
  ArrowRight,
} from 'lucide-react'
import { moves, workoutName, type Move, type Workout } from './catalog'
import { clock, localDay, pretty } from './dates'
import { advance, begin, lighterPlan, planForDay, minutes, sequence, upcoming } from './engine'
import { SetControls } from './SetControls'
import { endHold, extendSet, planText, setText, targetFor } from './strength'
import { isHold, perSide, equipment, lengths, movementLimits, type Active } from './model'
import { Choices, SheetFrame, useApp } from './ui'
import { coaching, substitutions } from './coaching'
import { Feedback } from './Feedback'
import { Film, Guide } from './Guide'
import { Safety } from './Settings'

type Cues = { voice: boolean; vibrate: boolean }
const silent = { voice: false, vibrate: false }
const canSpeak = () =>
  typeof speechSynthesis !== 'undefined' && typeof SpeechSynthesisUtterance !== 'undefined'
const canBuzz = () => typeof navigator.vibrate === 'function'
function CueControls({ settings, change }: { settings: Cues; change: (c: Cues) => void }) {
  if (!canSpeak() && !canBuzz()) return null
  return (
    <div className="cue-options">
      {canSpeak() && (
        <button
          aria-pressed={settings.voice}
          onClick={() => change({ ...settings, voice: !settings.voice })}
        >
          <Volume2 size={17} />
          Voice {settings.voice ? 'on' : 'off'}
        </button>
      )}
      {canBuzz() && (
        <button
          aria-pressed={settings.vibrate}
          onClick={() => change({ ...settings, vibrate: !settings.vibrate })}
        >
          <Vibrate size={17} />
          Vibration {settings.vibrate ? 'on' : 'off'}
        </button>
      )}
    </div>
  )
}
export function Ready({ id, restDay }: { id: Workout; restDay?: boolean }) {
  const { data, today, open, start, update, toast } = useApp()
  const [pace, setPace] = useState<'Planned' | 'Lighter' | 'Rest'>('Planned')
  const lighter = pace === 'Lighter'
  const [duration, setDuration] = useState(data.profile.minutes)
  const [noWeights, setNoWeights] = useState(false)
  const available = lengths.filter((m) => m <= data.profile.minutes)
  const short = Math.min(duration, data.profile.minutes) as typeof duration
  const forToday = {
    ...data.profile,
    minutes: short,
    dumbbells: data.profile.dumbbells && !noWeights,
  }
  const adapted =
    id !== 'flow' && (short < data.profile.minutes || forToday.dumbbells !== data.profile.dumbbells)
  const [guide, setGuide] = useState<Move>()
  const [safety, showSafety] = useState(false)
  const [settings, change] = useState(silent)
  const planned = planForDay(data, id, today, forToday)
  const plan = lighter
    ? lighterPlan(planned, forToday, data.adjustment, data.history, today, data)
    : planned
  if (safety) return <Safety back={() => showSafety(false)} />
  const next = upcoming(data, today)
  if (guide) return <Guide move={guide} back={() => setGuide(undefined)} />
  if (data.hold || data.active)
    return (
      <SheetFrame title="Plan updated">
        <div className="form-body">
          <button className="primary" onClick={() => start(id)}>
            {data.hold ? 'Review plan' : 'Resume workout'}
          </button>
        </div>
      </SheetFrame>
    )
  const launch = () => {
    const restDays = { ...data.restDays }
    delete restDays[today]
    update({ active: { ...begin(plan), prepare: 5, lighter: lighter || adapted }, restDays })
    open({ kind: 'session', settings, launch: true })
  }
  const takeRest = () => {
    if (!data.history.some((log) => log.day === today && log.complete))
      update({ restDays: { ...data.restDays, [today]: true } })
    open(null)
    toast('Next training day · ' + pretty(next.date))
  }
  return (
    <SheetFrame title={restDay ? 'Today is a rest day' : 'Before you start'}>
      <div className="form-body ready">
        {id === 'flow' && (
          <p className="notice">
            Recovery is optional. You can take today off. Your next training day is {pretty(next.date)}.
          </p>
        )}
        <div className="stack briefing">
          <span className="over">
            {plan.targets ? '~' : ''}
            {minutes(plan)} min · {planText(plan)}
          </span>
          <h3 className="display">{workoutName(id)}</h3>
          <div className="plan-line">
            <b>{equipment(workoutEquipment(plan))}</b>
            <button className="link" onClick={() => open({ kind: 'profile', start: id })}>
              Edit plan
            </button>
          </div>
          {movementLimits(data.profile) && <p>{movementLimits(data.profile)}</p>}
        </div>
        <div className="notice readiness">
          For adults. Check your space and supports. Stop if you feel pain or unwell.
          <details>
            <summary>When to get advice</summary>Check with a healthcare professional before training if
            you have symptoms, an injury or health concerns, are pregnant or recently gave birth.
          </details>
        </div>
        {pace !== 'Rest' && <PlanMoves plan={plan} watch={setGuide} />}
        {id !== 'flow' && (
          <div className="stack">
            <h3>Today’s pace</h3>
            <Choices
              label="Today’s pace"
              items={['Planned', 'Lighter', 'Rest'] as const}
              value={pace}
              change={setPace}
            />
            {lighter && (
              <p>Beginner moves without weights. This won’t raise your next workout’s pace.</p>
            )}
            {pace === 'Rest' && <p>Take today off. Your next training day is {pretty(next.date)}.</p>}
            {pace !== 'Rest' && (available.length > 1 || (data.profile.dumbbells && !lighter)) && (
              <details className="limits today-only">
                <summary>
                  Adjust today only <ChevronDown size={16} />
                </summary>
                <div className="stack">
                  {available.length > 1 && (
                    <Choices
                      label="Time available today"
                      items={available}
                      value={short}
                      name={(n) => n + ' min'}
                      change={setDuration}
                    />
                  )}
                  {data.profile.dumbbells && !lighter && (
                    <label className="switch">
                      <input
                        type="checkbox"
                        checked={noWeights}
                        onChange={(e) => setNoWeights(e.target.checked)}
                      />
                      No dumbbells today
                    </label>
                  )}
                  {adapted && (
                    <p>Your usual plan stays the same. This session won’t increase your pace.</p>
                  )}
                </div>
              </details>
            )}
          </div>
        )}
        {pace !== 'Rest' && <CueControls settings={settings} change={change} />}
        <button className="link" onClick={() => showSafety(true)}>
          Training safety
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="sheet-foot launch">
        {id === 'flow' && (
          <button className="primary" onClick={takeRest}>
            Keep rest day
          </button>
        )}
        {pace === 'Rest' ? (
          <button className="primary" onClick={takeRest}>
            Take rest day
          </button>
        ) : (
          <button className={id === 'flow' ? 'secondary' : 'primary'} onClick={launch}>
            <Play size={17} />
            {id === 'flow' ? 'Start 15 min recovery' : 'Start session'}
          </button>
        )}
      </div>
    </SheetFrame>
  )
}

export function Session({
  state,
  settings = silent,
  launch = false,
}: {
  state: Active
  settings?: Cues
  launch?: boolean
}) {
  const { open, update, toast, data, today } = useApp()
  const [running, setRunning] = useState(launch)
  const [mode, setMode] = useState<'session' | 'stop' | 'practice' | 'swap'>('session')
  const [cues, change] = useState(settings)
  const stages = useMemo(() => sequence(state.plan), [state.plan])
  const stage = stages[state.index]
  const preparing = !!state.prepare
  const rest = stage.move === 'rest'
  const current = rest ? state.index + 1 : state.index
  const move = stages[current].move as Move
  const title = moves[move][0]
  const next = stages[state.index + 1]
  const main = stages[current].phase === 'main'
  const cooling = stage.phase === 'cooldown'
  const strength = !!state.plan.targets
  const lifting = !!stage.reps
  const number = stages[current].slot ?? -1
  const total = strength ? stages.length : minutes(state.plan) * 60
  const remaining = strength
    ? total - state.index
    : stages.slice(state.index + 1).reduce((n, s) => n + s.seconds, state.left)
  // The timer, Finish and an early stop all share the same local finish date rule.
  function saveSession(active: Active) {
    update({
      active: active.feedback ? { ...active, finishedOn: active.finishedOn ?? localDay() } : active,
    })
  }
  const tick = useEffectEvent((seconds: number) => {
    if (state.prepare) {
      const left = state.prepare - seconds
      const ready = { ...state, prepare: Math.max(0, left) }
      saveSession(left < 0 ? advance(ready, stages, -left) : ready)
    } else saveSession(advance(state, stages, seconds))
  })
  useEffect(() => {
    if (!running || state.feedback) return
    let lock: WakeLockSentinel | undefined
    let stopped = false
    if (navigator.wakeLock && !document.hidden)
      void navigator.wakeLock
        .request('screen')
        .then((result) => {
          if (stopped) void result.release()
          else lock = result
        })
        .catch(() => {})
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
  useEffect(() => {
    if (!running || state.feedback || document.hidden) return
    if (cues.vibrate && canBuzz()) navigator.vibrate(rest ? [60, 80, 60] : 100)
    if (!cues.voice || !canSpeak()) return
    // These are fixed form cues. Never pass profile data, ratings or notes to speech services.
    const text = preparing
      ? 'Get ready for ' + title
      : rest
        ? 'Rest. Up next, ' + title
        : stage.side === 2
          ? 'Switch sides. ' + title
          : title + '. ' + coaching[move][0]
    const utterance = new SpeechSynthesisUtterance(text)
    utterance.lang = 'en-US'
    const local = speechSynthesis.getVoices().find((v) => v.localService && v.lang.startsWith('en'))
    if (local) utterance.voice = local
    speechSynthesis.speak(utterance)
    return () => speechSynthesis.cancel()
  }, [
    running,
    state.feedback,
    cues.voice,
    cues.vibrate,
    state.index,
    preparing,
    title,
    move,
    rest,
    stage.side,
  ])
  if (state.feedback) return <Feedback state={state} />
  function leave() {
    setRunning(false)
    open(null)
    toast('Workout paused · Resume from Home')
  }
  function show(nextMode: typeof mode) {
    setRunning(false)
    setMode(nextMode)
  }
  const back = () => setMode('session')
  const swap = (replacement: Move) => {
    const exercises = state.plan.exercises.slice()
    exercises[number] = replacement
    const swaps = [...(state.swaps ?? []), move].slice(-5)
    const targets = state.plan.targets?.map((t, i) =>
      i === number ? targetFor(replacement, t.sets, data.profile, data.history, today, true) : t,
    )
    // Freeze the order and warm-up. Only future cooldown movements change on a swap.
    const layout = state.plan.layout && {
      ...state.plan.layout,
      cooldown: supportMoves(state.plan.id, exercises, data.profile).cooldown,
    }
    const plan = { ...state.plan, exercises, targets, layout }
    const left = targets && !rest ? sequence(plan)[state.index].seconds : state.left
    // Only the replacement's timer can complete this set. Discard a partial hold on swap.
    const workSeconds =
      targets && !rest && stage.seconds
        ? Math.max(
            0,
            (state.workSeconds ?? 0) - (stage.seconds + (state.extraSeconds ?? 0) - state.left),
          )
        : state.workSeconds
    update({
      active: {
        ...state,
        plan,
        left,
        swaps,
        workSeconds,
        extraSeconds: strength ? undefined : state.extraSeconds,
      },
    })
    back()
  }
  const alternatives = main && (mode === 'practice' || mode === 'swap') && (
    <div className="stack">
      <h3>Swap for the rest of this session</h3>
      <div className="list">
        {substitutions(move, data.profile, state.plan.exercises)
          .slice(0, 3)
          .map((m) => (
            <button key={m} className="option drill" onClick={() => swap(m)}>
              <MediaImage thumbnail src={'/demos/' + m + '.webp'} alt="" />
              <span>
                {moves[m][0]}
                <small>{equipment([m])}</small>
              </span>
              <Repeat2 size={17} />
            </button>
          ))}
      </div>
    </div>
  )
  if (mode === 'swap')
    return (
      <SheetFrame title={'Swap ' + title} onClose={back}>
        <div className="form-body">
          <p>Timer paused. Pick a replacement, then practice or resume when ready.</p>
          {alternatives}
        </div>
        <div className="sheet-foot">
          <button className="secondary" onClick={back}>
            Keep {title}
          </button>
        </div>
      </SheetFrame>
    )
  if (mode === 'practice')
    return (
      <Guide key={move} move={move} back={back}>
        {alternatives}
      </Guide>
    )
  if (mode === 'stop')
    return (
      <SheetFrame title="End workout?" onClose={back}>
        <div className="form-body">
          <p>
            Stop if you feel pain or unwell. A partial session can still help adjust your next workout.
          </p>
          <button
            className="primary"
            onClick={() => saveSession({ ...state, feedback: true, endedEarly: true })}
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
  const skip = () => saveSession(preparing ? { ...state, prepare: 0 } : advance(state, stages, 0, true))
  const label = preparing
    ? 'Get ready'
    : rest
      ? 'Up next · ' + title
      : stage.label + (main ? ' · Move ' + (number + 1) + '/' + state.plan.exercises.length : '')
  const preview = next?.move === 'rest' ? stages[state.index + 2] : next
  const nextTarget = state.plan.targets?.[number]
  const duration = stage.seconds + (state.extraSeconds ?? 0)
  const timedSet =
    (strength || (state.intervals && ['rush', 'tempo'].includes(state.plan.id))) &&
    main &&
    !rest &&
    !lifting &&
    !preparing
  const held = strength && timedSet && isHold(move) ? duration - state.left : 0
  const used = state.entries?.findLast((e) => e.move === move)?.load
  const restingText = nextTarget
    ? stages[current].label + ' · ' + setText(move, { ...nextTarget, load: used ?? nextTarget.load })
    : 'Rest and watch the next move.'
  return (
    <SheetFrame title={workoutName(state.plan.id)} onClose={leave}>
      <div
        data-side={stage.side}
        className={'studio' + (rest ? ' resting' : '') + (lifting ? ' lifting' : '')}
      >
        <progress value={total - remaining} max={total} aria-label="Workout progress" />
        <div className="clock-row">
          <div key={label}>
            <div className="over" aria-live="polite">
              {label}
            </div>
            <h3 className="display" aria-live="polite">
              {rest ? (stage.label === 'Round complete' ? 'Round break' : 'Rest') : title}
            </h3>
          </div>
          <div className="digits">
            {lifting ? (
              <strong>{stage.reps}</strong>
            ) : (
              <strong role="timer">{clock(state.prepare || state.left)}</strong>
            )}
            <small>
              {!running
                ? 'Paused'
                : lifting
                  ? perSide(move)
                    ? 'Goal / side'
                    : 'Rep goal'
                  : preparing
                    ? 'Starts in'
                    : rest
                      ? 'Rest left'
                      : 'Remaining'}
            </small>
          </div>
        </div>
        <Film move={move} key={move} expand={() => show('practice')} />
        <p className="quick-cue">
          {!rest && stage.move === 'cool' && state.plan.layout
            ? 'Walk until your breathing settles. Pause for more time.'
            : coaching[move][0]}
        </p>
        <div className={timedSet ? 'studio-line timed-set' : 'studio-line'}>
          <button onClick={() => show('practice')}>
            Form tips
            <ArrowRight size={15} />
          </button>
          {main && (
            <button onClick={() => show('swap')}>
              <Repeat2 size={16} />
              Swap
            </button>
          )}
          {lifting && (
            <button className="skip-set" onClick={skip}>
              Skip set
            </button>
          )}
          {timedSet && duration < 45 && (
            <button
              className="extend-set"
              aria-label={'Extend set by ' + Math.min(5, 45 - duration) + ' seconds'}
              onClick={() => saveSession(extendSet(state, stages))}
            >
              +{Math.min(5, 45 - duration)}s
            </button>
          )}
          {held > 0 && (
            <button
              className="skip-set"
              aria-label="End hold and log elapsed time"
              onClick={() => saveSession(endHold(state, stages))}
            >
              Log {held}s
            </button>
          )}
          {rest && strength && (
            <button
              className="skip-set"
              disabled={state.left >= 240}
              onClick={() => saveSession({ ...state, left: Math.min(240, state.left + 30) })}
            >
              Add 30 seconds
            </button>
          )}
          {!strength && <small>{clock(remaining)} left</small>}
        </div>
        {!running && <CueControls settings={cues} change={change} />}
        {lifting && (
          <SetControls key={state.index + move} state={state} stages={stages} save={saveSession} />
        )}
        {running && !lifting && (
          <p className="next-action">
            {preparing
              ? 'Follow at your own pace. Pause to practice.'
              : cooling && next?.side === 2
                ? 'Next · Switch sides'
                : rest
                  ? restingText
                  : preview && preview.move !== 'rest'
                    ? (next?.move === 'rest' ? 'Rest · Then ' : 'Next · ') + moves[preview.move][0]
                    : 'Finish at an easy pace.'}
          </p>
        )}
      </div>
      <div className="sheet-foot player-foot">
        <div className="pair">
          <button
            className={lifting && running ? 'secondary' : 'primary'}
            onClick={() => setRunning((r) => !r)}
          >
            {running ? (
              <>
                <Pause size={17} fill="currentColor" />
                Pause workout
              </>
            ) : (
              <>
                <Play size={17} fill="currentColor" />
                Resume
              </>
            )}
          </button>
          {/* Keep distinct buttons so a Skip click cannot submit the newly mounted set form. */}
          {lifting ? (
            <button key="log" type="submit" form="set-log" className="primary" disabled={!running}>
              Log set <ChevronRight size={16} />
            </button>
          ) : (
            <button key="skip" type="button" className="secondary" onClick={skip}>
              {preparing
                ? 'Start now'
                : !next
                  ? 'Finish'
                  : rest
                    ? 'Skip rest'
                    : main
                      ? strength
                        ? 'Skip set'
                        : 'Skip move'
                      : cooling
                        ? next.side === 2
                          ? 'Switch sides'
                          : 'Next stretch'
                        : 'Skip'}
              <ChevronRight size={16} />
            </button>
          )}
        </div>
        {cooling ? (
          next && (
            <button className="link center" onClick={() => saveSession({ ...state, feedback: true })}>
              Finish
            </button>
          )
        ) : (
          <button className="link center" onClick={() => show('stop')}>
            <CircleStop size={17} />
            End workout
          </button>
        )}
      </div>
    </SheetFrame>
  )
}
