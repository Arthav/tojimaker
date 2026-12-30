import { MediaImage } from './MediaImage'
import { useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, Trophy } from 'lucide-react'
import { moves } from './catalog'
import { pretty } from './dates'
import { eligible } from './experience'
import { formatWeight, kg, type Log, type Unit } from './model'
import { improvements, records, type Series } from './progression'
import { Heading, SheetFrame, useApp } from './ui'

function useRecords() {
  const {
    data: { history, practice },
    today,
  } = useApp()
  return useMemo(() => records({ history, practice }, today), [history, practice, today])
}

function score(series: Series, value: number, unit: Unit) {
  if (series.metric === 'load') {
    if (unit === 'lb') return value + ' lb'
    const metric = kg(value, 'lb')
    // Show enough precision to distinguish two adjacent tenth-pound entries in kg.
    const rounded = formatWeight(metric, 'kg')
    return (formatWeight(rounded, 'lb') === value ? rounded : Number(metric.toFixed(2))) + ' kg'
  }
  if (series.metric === 'seconds') return value + 's'
  return value + (value === 1 ? ' rep' : ' reps')
}

export function NewRecords({ log }: { log: Log }) {
  const { data, open } = useApp()
  const wins = improvements(useRecords(), log)
  return wins.map(({ series: s, point }) => (
    <button className="new-best" key={s.key} onClick={() => open({ kind: 'records', series: s.key })}>
      <Trophy />
      <span className="grow">
        <small>New personal record</small>
        <strong>{moves[s.move][0]}</strong>
        <span>
          {score(s, point.previous!, data.profile.unit)} → {score(s, point.value, data.profile.unit)} ·{' '}
          {s.context}
        </span>
      </span>
      <ChevronRight size={16} />
    </button>
  ))
}

function RecordRow({ series: s, select }: { series: Series; select: () => void }) {
  const { data } = useApp()
  return (
    <button className="record-row" onClick={select}>
      <MediaImage thumbnail src={'/demos/' + s.move + '.webp'} alt="" />
      <span className="grow">
        {moves[s.move][0]}
        <small>{s.context}</small>
      </span>
      <strong>{score(s, s.best.value, data.profile.unit)}</strong>
      <ChevronRight size={16} />
    </button>
  )
}
export function RecordPreview() {
  const { open } = useApp()
  const list = useRecords()
  const preview: Series[] = []
  for (const s of list) {
    if (!preview.some((r) => r.move === s.move)) preview.push(s)
    if (preview.length === 3) break
  }
  return (
    <section>
      <Heading
        action={
          <button className="link" onClick={() => open({ kind: 'records' })}>
            View all <ChevronRight size={16} />
          </button>
        }
      >
        Personal records
      </Heading>
      <div className="panel record-list">
        {preview.length ? (
          preview.map((s) => (
            <RecordRow key={s.key} series={s} select={() => open({ kind: 'records', series: s.key })} />
          ))
        ) : (
          <button className="record-row" onClick={() => open({ kind: 'records' })}>
            <Trophy size={23} />
            <span className="grow">
              Track your first set<small>Log reps or a hold in a workout or in Skills.</small>
            </span>
            <ChevronRight size={16} />
          </button>
        )}
      </div>
    </section>
  )
}

function Chart({ series: s }: { series: Series }) {
  const {
    data: {
      profile: { unit },
    },
  } = useApp()
  const { points, best } = s
  const latest = points.at(-1)!
  const label = (n: number) => score(s, n, unit)
  const min = points.reduce((low, p) => Math.min(low, p.value), best.value)
  const xy = points.map((p, i) => [
    10 + (380 * i) / (points.length - 1 || 1),
    best.value === min ? 55 : 96 - (80 * (p.value - min)) / (best.value - min),
  ])
  const metric = s.metric === 'load' ? 'Heaviest' : s.metric === 'seconds' ? 'Longest hold' : 'Most reps'
  return (
    <section className="record-chart panel">
      <small>{s.context}</small>
      <div className="chart-totals">
        <span>
          <small>{metric}</small>
          <strong>{label(best.value)}</strong>
          <small>{pretty(best.day)}</small>
        </span>
        <span>
          <small>Latest</small>
          <strong>{label(latest.value)}</strong>
          <small>{pretty(latest.day)}</small>
        </span>
      </div>
      {points.length > 1 ? (
        <>
          <svg
            role="img"
            aria-label={
              moves[s.move][0] +
              ', ' +
              points.length +
              ' sets from ' +
              label(points[0].value) +
              ' to ' +
              label(latest.value)
            }
            viewBox="0 0 400 112"
          >
            {[16, 56, 96].map((y) => (
              <path key={y} d={'M10 ' + y + 'H390'} stroke="#46464e" strokeDasharray="4 5" />
            ))}
            <polyline
              points={xy.map((p) => p.join(',')).join(' ')}
              stroke="var(--ice)"
              strokeWidth="3"
              fill="none"
              strokeLinejoin="round"
            />
            {xy.map(([x, y], i) => (
              <circle
                key={i}
                cx={x}
                cy={y}
                r={points[i] === best ? 5 : 3.5}
                fill={points[i] === best ? '#ffcf76' : 'var(--ice)'}
              />
            ))}
          </svg>
          <div className="line record-dates">
            <small>
              {pretty(points[0].day)} · {label(points[0].value)}
            </small>
            <small>
              {pretty(latest.day)} · {label(latest.value)}
            </small>
          </div>
        </>
      ) : (
        <p>First set saved. Log another matching set to see a trend.</p>
      )}
      <details>
        <summary>
          Set history ({points.length}) <ChevronDown size={16} />
        </summary>
        {points
          .slice()
          .reverse()
          .map((p, i) => (
            <div className="line" key={i}>
              <span>{pretty(p.day, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <b>{label(p.value)}</b>
              {p === best && <Trophy size={15} />}
            </div>
          ))}
      </details>
    </section>
  )
}

export function RecordSheet({ series }: { series?: string }) {
  const { data, today, go } = useApp()
  const [selected, choose] = useState(series)
  const [month, setMonth] = useState(today.slice(0, 7))
  const list = useRecords()
  const currentSet = list.find((s) => s.key === selected)
  const workouts = data.history.filter((l) => eligible(l, today))
  const practice =
    data.practice?.filter((p) => p.day <= today && p.assessment?.comfortable !== false) ?? []
  const months = [
    ...new Set(
      [today, ...workouts.map((l) => l.day), ...practice.map((p) => p.day)].map((d) => d.slice(0, 7)),
    ),
  ]
    .sort()
    .reverse()
  const current = months.includes(month) ? month : months[0]
  const wins = list
    .flatMap((s) => s.points)
    .filter((p) => p.previous !== undefined && p.day.startsWith(current))
  if (currentSet)
    return (
      <SheetFrame
        key={currentSet.key}
        title={moves[currentSet.move][0]}
        onBack={() => choose(undefined)}
      >
        <div className="form-body">
          <Chart series={currentSet} />
          {list
            .filter((s) => s.move === currentSet.move && s !== currentSet)
            .map((s) => (
              <Chart series={s} key={s.key} />
            ))}
        </div>
      </SheetFrame>
    )
  return (
    <SheetFrame title="Personal records">
      <div className="form-body">
        <div className="stack">
          <div className="line">
            <h3>Monthly report</h3>
            <select aria-label="Report month" value={current} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {pretty(m + '-01', { month: 'short', year: 'numeric' })}
                </option>
              ))}
            </select>
          </div>
          <div className="record-stats" aria-live="polite">
            <div>
              <b>{workouts.filter((l) => l.day.startsWith(current)).length}</b>Workouts
            </div>
            <div>
              <b>{practice.filter((p) => p.day.startsWith(current)).length}</b>Practices
            </div>
            <div>
              <b>{wins.length}</b>New bests
            </div>
          </div>
        </div>
        <div className="stack">
          <h3>All-time bests</h3>
          <p>
            Compare your best set at the same weight or your heaviest weight for the same reps. Timed
            intervals and skill practice count separately.
          </p>
          {list.length ? (
            <div className="record-list">
              {list.map((s) => (
                <RecordRow key={s.key} series={s} select={() => choose(s.key)} />
              ))}
            </div>
          ) : (
            <div className="stack">
              <p>
                Log a set during a workout or in the skill tree. For dumbbell moves, include both reps
                and weight.
              </p>
              <button className="primary" onClick={() => go('Skills')}>
                Open skill tree
              </button>
            </div>
          )}
        </div>
      </div>
    </SheetFrame>
  )
}
