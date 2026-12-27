import { useState } from 'react'
import { ChevronRight, Footprints, Trophy } from 'lucide-react'
import { moves, workoutName } from './catalog'
import { clock, pretty, shift, weekday } from './dates'
import { adaptation, makePlan, minutes, program, scheduledFor, upcoming, weeklyStreak } from './engine'
import { type Data, type PerformanceEntry } from './model'
import { Heading, SheetFrame, useApp } from './ui'
import { ResultActions, Victory } from './Victory'
import { experience, xpGain, type Gain } from './experience'
import { NewRecords } from './Records'
import { feedback } from './sound'

export function performanceText(set: PerformanceEntry) {
  return [
    set.held && set.held + 's held',
    set.reps && set.reps + (set.reps === 1 ? ' rep' : ' reps'),
    set.load && set.load + ' ' + set.unit,
  ]
    .filter(Boolean)
    .join(' · ')
}
export function activity(data: Data, today: string) {
  const monday = shift(today, -weekday(today))
  const inWeek = (d: string) => d >= monday && d <= today
  const logs = data.history.filter((l) => inWeek(l.day))
  const training = logs.reduce((n, l) => n + l.seconds, 0)
  const walking = Object.entries(data.walks ?? {}).reduce(
    (n, [day, min]) => n + (inWeek(day) ? min : 0),
    0,
  )
  const goal = data.walkingGoal ?? 0
  const rest = Object.keys(data.restDays ?? {}).filter(inWeek).length
  const recovery = logs.filter((l) => l.complete && (l.lighter || l.plan.id === 'flow')).length
  return { training, walking, goal, sessions: logs.filter((l) => l.complete).length, rest, recovery }
}
export function WalkLink({ walking, goal }: { walking: number; goal: number }) {
  const { open } = useApp()
  return (
    <button className="walk-link" onClick={() => open({ kind: 'walk' })}>
      <Footprints size={21} />
      <span>
        Walking{' '}
        <small>
          {walking}
          {goal ? ' / ' + goal : ''} min this week
        </small>
      </span>
      <strong>{goal || walking ? 'Log walk' : 'Set goal'}</strong>
    </button>
  )
}

export function ProgramCard({ report = false }: { report?: boolean }) {
  const { data, today, open } = useApp()
  const { week, weeks, title, done, total, finished } = program(data, today)
  const { training, walking, goal, sessions, rest, recovery } = activity(data, today)
  return (
    <section className="journey">
      <Heading
        action={
          <button className="link" onClick={() => open({ kind: 'program' })}>
            View plan
            <ChevronRight size={16} />
          </button>
        }
      >
        {report ? 'This week' : 'My program'}
      </Heading>
      <div className="panel program-card">
        <button className="phase" onClick={() => open({ kind: 'program' })}>
          <span className="phase-info">
            <span className="over">
              {finished ? 'Program complete' : 'Week ' + week + ' of ' + weeks}
            </span>
            <b>{finished ? 'Review results' : title}</b>
          </span>
          <small>
            {done}/{total} days
          </small>
          <progress value={done} max={total} aria-label="Program progress" />
        </button>
        {report && (
          <p>
            {sessions} completed this week · {Math.floor(training / 60)} workout min · {walking} walking
            min
          </p>
        )}
        {report && (rest > 0 || recovery > 0) && (
          <p>
            {rest} rest {rest === 1 ? 'day' : 'days'} logged · {recovery} lighter or recovery{' '}
            {recovery === 1 ? 'session' : 'sessions'}
          </p>
        )}
        <WalkLink walking={walking} goal={goal} />
      </div>
    </section>
  )
}

export function ProgramSheet() {
  const { data, update, today, open, go, toast } = useApp()
  const { weeks, phase, focus, done, total, days, finished } = program(data, today)
  const next = upcoming(data, today)
  return (
    <SheetFrame title={weeks + '-week program'}>
      <div className="form-body">
        <div className="stack">
          <h3>
            {done} of {total} training days
          </h3>
          <p>
            Each program week includes {days} training {days === 1 ? 'day' : 'days'}. Each date counts
            once. Recovery sessions are optional.
          </p>
        </div>
        <div className="steps">
          {['Learn the moves', 'Build consistency', 'Build endurance', 'Review your progress'].map(
            (name, i) => {
              const first = (i * weeks) / 4 + 1,
                last = ((i + 1) * weeks) / 4
              return (
                <div key={name} aria-current={!finished && i === phase ? 'step' : undefined}>
                  <span>{last === first ? 'Week ' + first : 'Weeks ' + first + '–' + last}</span>
                  <strong>{name}</strong>
                  {!finished && i === phase && <p>{focus}</p>}
                </div>
              )
            },
          )}
        </div>
        <p>
          After the first two phases, comfortable sessions can add 5 seconds of work per minute. Hard
          sessions reduce the pace. Skips never increase it.
        </p>
        {data.hold ? (
          <p className="notice">Training is on hold.</p>
        ) : (
          <div className="stack">
            <h3>Next training day · {pretty(next.date)}</h3>
            <p>
              {workoutName(next.plan.id)} · {minutes(next.plan)} min · {next.plan.work}s work /{' '}
              {60 - next.plan.work}s rest
            </p>
          </div>
        )}
        {finished && (
          <button
            className="primary"
            onClick={() => {
              update({
                profile: { ...data.profile, started: shift(today, 1), anchor: shift(today, 1) },
                adjustment: Math.min(0, data.adjustment),
              })
              open(null)
              toast('New program starts tomorrow')
            }}
          >
            Start a new program tomorrow
          </button>
        )}
        <button className="secondary" onClick={() => open({ kind: 'profile' })}>
          Edit training plan
        </button>
        <button className="link center" onClick={() => go('Progress')}>
          See progress
        </button>
      </div>
    </SheetFrame>
  )
}

export function WalkEditor() {
  const { data, today, open, toast, update, xp } = useApp()
  const [date, changeDate] = useState(today)
  const [walk, setWalk] = useState(String(data.walks?.[today] ?? ''))
  const [goal, setGoal] = useState(String(data.walkingGoal || ''))
  const week = activity(data, today)
  const total =
    week.walking +
    (date >= shift(today, -weekday(today)) && date <= today
      ? Number(walk) - (data.walks?.[date] ?? 0)
      : 0)
  const remaining = Math.max(0, +goal - total)
  return (
    <SheetFrame title="Walking">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!date || date > today) return
          const walks = { ...data.walks }
          if (+walk) walks[date] = +walk
          else delete walks[date]
          update({ walks, walkingGoal: +goal })
          const after = experience({ history: data.history, walks }, today)
          const gain = xpGain(xp.xp, after.xp)
          if (gain && after.level > xp.level) {
            feedback('ascend')
            open({ kind: 'walkReward', gain })
          } else {
            open(null)
            toast(gain ? 'Walk logged · +' + gain.amount + ' XP' : 'Walking updated')
          }
        }}
      >
        <div className="form-body">
          <label className="field">
            Weekly goal in minutes <small>Optional</small>
            <input
              type="number"
              inputMode="numeric"
              value={goal}
              placeholder="Off"
              min="0"
              max="1000"
              onChange={(e) => setGoal(e.target.value)}
            />
          </label>
          <div className="choices">
            {[0, 30, 60, 90].map((v) => (
              <button
                type="button"
                key={v}
                aria-pressed={+goal === v}
                onClick={() => setGoal(v ? String(v) : '')}
              >
                {v ? v + ' min' : 'Off'}
              </button>
            ))}
          </div>
          <p>
            {total} min this week.{' '}
            {+goal > 0 && (remaining ? remaining + ' min to go.' : 'Goal reached.')}{' '}
            {+goal > 0 &&
              remaining > 0 &&
              'Try ' +
                Math.min(10, Math.ceil(remaining / (7 - weekday(today)))) +
                ' min on your next walk if comfortable. No need to catch up.'}
          </p>
          <label className="field">
            Walk date
            <input
              type="date"
              value={date}
              required
              max={today}
              onChange={(e) => {
                changeDate(e.target.value)
                setWalk(String(data.walks?.[e.target.value] ?? ''))
              }}
            />
          </label>
          <label className="field">
            Total walking minutes for this date
            <input
              type="number"
              inputMode="numeric"
              placeholder="0"
              min="0"
              max="1440"
              value={walk}
              onChange={(e) => setWalk(e.target.value)}
            />
          </label>
          <p>Log walks outside workouts here. Set the total to zero to clear that day.</p>
        </div>
        <div className="sheet-foot">
          <button className="primary">Save walking</button>
        </div>
      </form>
    </SheetFrame>
  )
}

export function Summary({ day, gain }: { day?: string; gain?: Gain }) {
  const { data, today, xp } = useApp()
  const log = (day && data.history.find((l) => l.complete && l.day === day)) || data.history[0]
  const earned = !data.hold && log.complete ? xp.earned.get(log) : undefined
  // A late rating leaves today's scheduled workout available.
  const due = scheduledFor(data, today)
  const next =
    log.day < today &&
    due !== 'flow' &&
    !data.history.some((entry) => entry.day === today && entry.complete)
      ? { date: today, plan: makePlan(due, data.profile, data.adjustment) }
      : upcoming(data, today)
  const count = data.history.filter((l) => l.complete).length
  const streak = weeklyStreak(data.history, today)
  const p = program(data, today)
  const award =
    log.complete &&
    (count === 1
      ? 'First workout'
      : count % 5 === 0
        ? count + ' workouts'
        : streak > 1
          ? streak + '-week streak'
          : '')
  return (
    <SheetFrame
      title={
        data.hold
          ? 'Training paused'
          : log.complete
            ? 'Workout complete' + (data.profile.playerName ? ', ' + data.profile.playerName : '')
            : 'Partial workout'
      }
    >
      <div className="results">
        {!!earned && <Victory gain={gain} earned={earned} />}
        <div className="form-body result-details">
          <div className="scoreboard">
            <b className="display">{workoutName(log.plan.id)}</b>
            <span>
              {clock(log.seconds)} logged ·{' '}
              {log.workSeconds === undefined ? log.plan.level : clock(log.workSeconds) + ' main work'}
            </span>
            {award && !data.hold && (
              <div className="award">
                <Trophy size={20} />
                {award}
              </div>
            )}
          </div>
          {!data.hold && log.complete && !earned && (
            <p className="notice">Workout XP is awarded once per day.</p>
          )}
          {!data.hold && log.complete && <NewRecords log={log} />}
          {!log.complete && !data.hold && (
            <p>Partial sessions stay in your history. They don’t earn streaks or increase difficulty.</p>
          )}
          {!data.hold && (
            <div className="stack">
              <span className="over">
                {p.finished ? 'Program complete' : 'Next training day · ' + pretty(next.date)}
              </span>
              <h3>
                {workoutName(next.plan.id)} · {minutes(next.plan)} min
              </h3>
              <p>{adaptation(data.profile, data.adjustment, 'right')}</p>
              {log.plan.id !== 'flow' && !log.lighter && next.plan.work !== log.plan.work && (
                <p>
                  Work time changed from {log.plan.work}s to {next.plan.work}s per move.
                </p>
              )}
              {log.difficult && <p>{moves[log.difficult][0]} will be replaced with a gentler option.</p>}
            </div>
          )}
          {data.hold && <p>{adaptation(data.profile, data.adjustment, 'pain')}</p>}
          {!!log.sets?.length && (
            <div>
              {log.sets.map((s) => (
                <p key={s.move}>
                  {moves[s.move][0]} · {performanceText(s)}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>
      <ResultActions />
    </SheetFrame>
  )
}
