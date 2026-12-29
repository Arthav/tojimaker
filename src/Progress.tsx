import { planText } from './strength'
import { useState } from 'react'
import { ChevronDown, Clock3, Dumbbell, Flame, Pencil, Plus, Scale } from 'lucide-react'
import { moves, workoutName } from './catalog'
import { ProgramCard, SetReport } from './Program'
import { LevelStrip } from './Level'
import { RecordPreview } from './Records'
import { VolumePreview } from './TrainingStats'
import { clock, daysBetween, pretty, shift } from './dates'
import { adaptation, weeklyStreak, weightWindows } from './engine'
import { formatWeight, ratings } from './model'
import { Choices, Heading, SheetFrame, useApp } from './ui'

export function Streak() {
  const { data, today, go } = useApp()
  const count = weeklyStreak(data.history, today)
  return (
    <SheetFrame title="Training streak">
      <div className="form-body">
        <div className="streak-large">
          <Flame fill="currentColor" size={42} />
          {count} {count === 1 ? 'week' : 'weeks'}
        </div>
        <p>
          Complete a session each calendar week to keep your streak. Weeks start on Monday. Rest days
          never break it.
        </p>
        <button className="primary" onClick={() => go('Progress')}>
          View progress
        </button>
      </div>
    </SheetFrame>
  )
}
function WeightTrend() {
  const {
    data: {
      profile: { unit, goal },
      weights,
    },
    today,
    open,
  } = useApp()
  const [period, setPeriod] = useState('All')
  const dates = Object.keys(weights)
    .filter((d) => d <= today)
    .sort()
  const filtered = dates.filter(
    (d) => period === 'All' || d >= shift(today, period === '7 days' ? -6 : -29),
  )
  const values = filtered.map((d) => formatWeight(weights[d], unit))
  const min = Math.min(...values)
  const max = Math.max(...values)
  const current = dates.length ? formatWeight(weights[dates.at(-1)!], unit) : null
  const [thisWeek, lastWeek] = weightWindows(weights, today)
  const delta = values.at(-1)! - values[0]
  const span = filtered.length ? daysBetween(filtered[0], filtered.at(-1)!) : 0
  const points = values.map((v, i) => {
    const x = 8 + (daysBetween(filtered[0], filtered[i]) * 584) / (span || 1)
    const y = max === min ? 75 : 134 - ((v - min) * 118) / (max - min)
    return x + ',' + y
  })
  return (
    <section>
      <Heading
        action={
          <button className="primary small" onClick={() => open({ kind: 'weight', day: today })}>
            <Plus size={17} />
            Log weight
          </button>
        }
      >
        Weight trend
      </Heading>
      <div className="panel weight-panel">
        <div className="trend-head">
          <div>
            <strong>
              {current ?? '—'} <small>{unit}</small>
            </strong>
            {values.length > 1 && (
              <span className="delta">
                {delta > 0 ? '+' : ''}
                {delta.toFixed(1)} {unit} in period
              </span>
            )}
            <button className="link" onClick={() => open({ kind: 'profile' })}>
              {goal ? 'Goal · ' + formatWeight(goal, unit) + ' ' + unit : 'Set a weight goal'}{' '}
              <Pencil size={14} />
            </button>
          </div>
          <Choices
            label="Chart period"
            items={['7 days', '30 days', 'All']}
            value={period}
            change={setPeriod}
          />
        </div>
        {values.length > 1 ? (
          <div className="chart">
            <div className="axis">
              <span>{max}</span>
              <span>{min}</span>
            </div>
            <svg
              role="img"
              aria-label={'Weight in ' + unit + ', ' + values[0] + ' to ' + values.at(-1)}
              viewBox="0 0 600 150"
              preserveAspectRatio="none"
            >
              <defs>
                <linearGradient id="shade" x2="0" y2="1">
                  <stop stopColor="var(--ice)" stopOpacity=".36" />
                  <stop offset="1" stopColor="var(--ice)" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[16, 75, 134].map((y) => (
                <path d={'M0 ' + y + ' h600'} key={y} stroke="var(--edge)" strokeDasharray="3 4" />
              ))}
              <polygon fill="url(#shade)" points={'8,150 ' + points.join(' ') + ' 592,150'} />
              <polyline
                fill="none"
                points={points.join(' ')}
                stroke="var(--ice)"
                strokeWidth={3}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
            <div className="line">
              <small>{pretty(filtered[0])}</small>
              <small>{pretty(filtered.at(-1)!)}</small>
            </div>
          </div>
        ) : (
          <div className="empty">
            <Scale />
            Log weight on two days in this period to see a trend.
          </div>
        )}
        {thisWeek.average !== null && (
          <div className="weight-averages">
            <div>
              <small>7-day average</small>
              <b>
                {formatWeight(thisWeek.average, unit)} {unit}
              </b>
              <small>{thisWeek.days} of 7 days logged</small>
            </div>
            {lastWeek.average !== null && (
              <div>
                <small>Previous 7 days</small>
                <b>
                  {formatWeight(lastWeek.average, unit)} {unit}
                </b>
                <small>{lastWeek.days} of 7 days logged</small>
              </div>
            )}
            {goal && current && (
              <div>
                <small>Distance to goal</small>
                <b>
                  {Math.abs(current - formatWeight(goal, unit)).toFixed(1)} {unit}
                </b>
                <small>From last entry</small>
              </div>
            )}
          </div>
        )}
        {!!dates.length && (
          <details className="weigh-ins">
            <summary>
              Weight history ({dates.length})<ChevronDown size={18} />
            </summary>
            {dates.reverse().map((day) => (
              <button className="line" key={day} onClick={() => open({ kind: 'weight', day })}>
                {pretty(day, { month: 'short', day: 'numeric', year: 'numeric' })}
                <b>
                  {formatWeight(weights[day], unit)} {unit}
                </b>
                <Pencil size={15} />
              </button>
            ))}
          </details>
        )}
      </div>
    </section>
  )
}
export default function Progress() {
  const { data, today, open, xp } = useApp()
  const pending = data.active?.feedback ? data.active : null
  const complete = data.history.filter((log) => log.complete)
  const minutes = Math.floor(data.history.reduce((n, log) => n + log.seconds, 0) / 60)
  return (
    <>
      <section>
        <div className="quest-board">
          <Heading
            art="medal"
            action={
              <span className="lifetime-xp">
                {xp.xp.toLocaleString()} XP <small>All time</small>
              </span>
            }
          >
            Progress
          </Heading>
          <LevelStrip />
        </div>
        <div className="stats">
          <div className="panel weight">
            <span className="square">
              <Dumbbell />
            </span>
            <strong>{complete.length}</strong>Workouts
          </div>
          <div className="panel water">
            <span className="square">
              <Clock3 />
            </span>
            <strong>{minutes}</strong>Minutes
          </div>
          <div className="panel meal">
            <span className="square">
              <Flame />
            </span>
            <strong>{weeklyStreak(data.history, today)}</strong>Week streak
          </div>
        </div>
      </section>
      {pending && (
        <div className="panel list">
          <button className="option" onClick={() => open({ kind: 'session' })}>
            <span className="grow">
              <b>{workoutName(pending.plan.id)}</b>
              <small>
                {pending.finishedOn && pretty(pending.finishedOn) + ' · '}
                {clock(pending.elapsed)} · Feedback pending
              </small>
            </span>
            Give feedback
          </button>
        </div>
      )}
      <VolumePreview />
      <ProgramCard report />
      <RecordPreview />
      <WeightTrend />
      <section>
        <Heading>Session history</Heading>
        {!data.history.length ? (
          <div className="panel empty">
            <Dumbbell />
            Completed and partial workouts will appear here.
          </div>
        ) : (
          <div className="panel list">
            {data.history.map((log, i) => (
              <details key={i}>
                <summary>
                  <span className="grow">
                    <b>{workoutName(log.plan.id)}</b>
                    <small>
                      {pretty(log.day, { day: 'numeric', month: 'short', year: 'numeric' })} ·{' '}
                      {clock(log.seconds)} · {log.complete ? 'Completed' : 'Partial'}
                    </small>
                  </span>
                  <span>{ratings[log.rating]}</span>
                  <ChevronDown size={17} />
                </summary>
                {log.note && <p className="note">{log.note}</p>}
                {log.lighter && <p>Lighter session</p>}
                {log.swapped && <p>Used an alternative exercise</p>}
                {log.hardMoves && (
                  <p>Felt too hard — {log.hardMoves.map((m) => moves[m][0]).join(', ')}</p>
                )}
                {log.difficult && <p>Found difficult · {moves[log.difficult][0]}</p>}
                <SetReport log={log} showNext={i === 0} />
                {xp.earned.has(log) && <p className="log-xp">+{xp.earned.get(log)} XP</p>}
                <p>
                  {log.plan.level} · {planText(log.plan)}
                </p>
                {i === 0 && !log.plan.targets && !data.hold && (
                  <p>{adaptation(data.profile, data.adjustment, 'right')}</p>
                )}
              </details>
            ))}
          </div>
        )}
      </section>
    </>
  )
}
