import { useMemo, useState } from 'react'
import { ChevronRight, ChartNoAxesColumn } from 'lucide-react'
import { moves, type Move } from './catalog'
import { pretty } from './dates'
import { formatWeight, perSide, type Unit } from './model'
import { MediaImage } from './MediaImage'
import { skillTree } from './progression'
import { readiness } from './readiness'
import { Heading, SheetFrame, useApp } from './ui'
import {
  measured,
  periods,
  scheduledDose,
  startOf,
  trainingVolume,
  weeklyChange,
  type Period,
  type Totals,
  type Visit,
} from './volume'
import './volume.css'

function time(seconds: number) {
  const h = Math.floor(seconds / 3600),
    m = Math.floor(seconds / 60) % 60,
    s = seconds % 60
  return [h && h + 'h', m && m + 'm', !h && s && s + 's'].filter(Boolean).join(' ') || '0s'
}
const metrics = {
  reps: 'Reps',
  kg: 'Weight lifted',
  held: 'Hold time',
  timed: 'Timed work',
  sets: 'Logged sets',
}
type Metric = keyof typeof metrics
const keys = Object.keys(metrics) as Metric[]
const num = (n: number) => n.toLocaleString('en-US')
function value(k: Metric, n: number, unit: Unit) {
  if (k === 'held' || k === 'timed') return time(n)
  if (k === 'kg') return num(formatWeight(n, unit)) + ' ' + unit
  return num(n)
}
function Range({ period, set }: { period: Period; set: (p: Period) => void }) {
  return (
    <div className="volume-tabs" role="group" aria-label="Training period">
      {periods.map((p) => (
        <button key={p} aria-pressed={period === p} onClick={() => set(p)}>
          {p}
        </button>
      ))}
    </div>
  )
}
function Stat({ label, amount }: { label: string; amount: string }) {
  return (
    <div>
      <small>{label}</small>
      <strong>{amount}</strong>
    </div>
  )
}

function Comparison({ metric, move }: { metric: Metric; move?: Move }) {
  const { data, today } = useApp()
  const { now, last } = useMemo(
    () => weeklyChange(data, today, move),
    [data.history, data.practice, data.walks, today, move],
  )
  const delta = last[metric] ? Math.round((now[metric] / last[metric] - 1) * 100) : null
  if (!now[metric] && !last[metric]) return null
  const label = (n: number) => value(metric, n, data.profile.unit)
  return (
    <div className="volume-change">
      <span>
        <b>{metrics[metric]} this week</b>
        <small>
          {label(now[metric])} so far, {label(last[metric])} at this point last week
        </small>
      </span>
      {delta !== null && (
        <strong>
          {delta > 0 ? '+' : ''}
          {num(delta)}%
        </strong>
      )}
    </div>
  )
}

function summary(t: Totals, unit: Unit) {
  const parts: string[] = []
  if (t.reps) parts.push(num(t.reps) + (t.reps === 1 ? ' rep' : ' reps'))
  if (t.kg) parts.push(value('kg', t.kg, unit))
  if (t.held) parts.push(time(t.held) + ' held')
  if (t.timed) parts.push(time(t.timed) + ' timed')
  return parts.join(', ')
}

export function VolumePreview() {
  const { data, today, open } = useApp()
  const [period, set] = useState<Period>('All time')
  const [all, expand] = useState(false)
  const [search, filter] = useState('')
  const {
    totals: t,
    activities,
    byMove,
  } = useMemo(
    () => trainingVolume(data, today, startOf(period, today)),
    [data.history, data.practice, data.walks, today, period],
  )
  const unit = data.profile.unit
  const normalized = (s: string) => s.toLowerCase().replace(/[-\s]/g, '')
  const list = all
    ? activities.filter((m) => normalized(moves[m][0]).includes(normalized(search)))
    : activities.slice(0, 3)
  return (
    <section aria-label="Training volume" className="volume">
      <Heading>Training volume</Heading>
      <div className="panel volume-panel">
        <Range
          period={period}
          set={(p) => {
            set(p)
            filter('')
            expand(false)
          }}
        />
        <div className="volume-grid" aria-live="polite">
          <Stat label="Workouts" amount={num(t.workouts)} />
          <Stat label="Logged sets" amount={num(t.sets)} />
          <Stat label="Reps" amount={num(t.reps)} />
          <Stat label="Weight lifted" amount={value('kg', t.kg, unit)} />
          <Stat label="Hold time" amount={time(t.held)} />
          <Stat label="Workout time" amount={time(t.seconds)} />
          {!!t.timed && <Stat label="Timed work" amount={time(t.timed)} />}
          {!!t.walk && <Stat label="Walking" amount={time(t.walk)} />}
        </div>
        {(period === 'All time' || period === 'This week') && (
          <Comparison metric={keys.find((k) => t[k]) ?? 'reps'} />
        )}
        {!!activities.length && (
          <div className="volume-head">
            <h3>By activity</h3>
            {activities.length > 3 && (
              <button
                className="link"
                onClick={() => {
                  expand(!all)
                  filter('')
                }}
              >
                {all ? 'Show less' : 'See all (' + activities.length + ')'}
              </button>
            )}
          </div>
        )}
        {all && (
          <input
            type="search"
            aria-label="Search activities"
            placeholder="Search activities"
            value={search}
            onChange={(e) => filter(e.target.value)}
          />
        )}
        <div className="volume-list">
          {list.map((move) => {
            const visits = byMove.get(move)!
            return (
              <button key={move} onClick={() => open({ kind: 'volume', move, period })}>
                <MediaImage thumbnail src={'/demos/' + move + '.webp'} alt="" />
                <span>
                  <b>{moves[move][0]}</b>
                  <small>{summary(measured(visits.flatMap((v) => v.entries)), unit)}</small>
                </span>
                <ChevronRight size={17} />
              </button>
            )
          })}
        </div>
        {!!t.walk && !search && (
          <details>
            <summary>Walking history</summary>
            <div className="volume-trend">
              {Object.entries(data.walks ?? {})
                .filter(([day, n]) => day >= startOf(period, today) && day <= today && n > 0)
                .sort(([a], [b]) => b.localeCompare(a))
                .map(([day, n]) => (
                  <div key={day}>
                    <span>{pretty(day)}</span>
                    <span />
                    <b>{time(n * 60)}</b>
                  </div>
                ))}
            </div>
          </details>
        )}
        {!list.length && (
          <p>
            {search ? 'No matching activities.' : 'No exercise sets or intervals logged in this period.'}
          </p>
        )}
        <details>
          <summary>How totals are counted</summary>
          <p>
            Workouts count completed sessions. Workout time includes breaks and partial sessions. Sets
            include logged practice, challenges and partial sets. Assessments are excluded.
          </p>
          <p>
            Reps per side count both sides. Weight lifted is reps times the external weight, including
            both dumbbells for paired lifts. Body weight is excluded.
          </p>
          <p>
            Timed work tracks main intervals, excluding rests. A representative set counts once, even
            across several rounds. Older partial workouts may lack an activity breakdown.
          </p>
        </details>
      </div>
    </section>
  )
}

function Trend({ visits, metric, unit }: { visits: Visit[]; metric: Metric; unit: Unit }) {
  const daily = new Map<string, number>()
  for (const v of visits)
    if (v.totals[metric]) daily.set(v.day, (daily.get(v.day) ?? 0) + v.totals[metric])
  const points = [...daily].slice(0, 8).reverse()
  if (points.length < 2) return <p>Log another day to compare daily totals.</p>
  const max = Math.max(...points.map((p) => p[1]))
  return (
    <div className="volume-trend">
      <small>Daily totals on the last {points.length} active days</small>
      {points.map(([day, amount]) => (
        <div key={day}>
          <span>{pretty(day)}</span>
          <i>
            <span style={{ width: (100 * amount) / max + '%' }} />
          </i>
          <b>{value(metric, amount, unit)}</b>
        </div>
      ))}
    </div>
  )
}

function ActivityStats({ visits, move, period }: { visits: Visit[]; move: Move; period: Period }) {
  const { data } = useApp()
  const unit = data.profile.unit
  const [selected, select] = useState<Metric>()
  const all = visits.flatMap((v) => v.entries)
  const total = measured(all)
  const valid = keys.filter((k) => total[k])
  const metric = selected && valid.includes(selected) ? selected : valid[0]
  const best = all.reduce((max, e) => Math.max(max, measured([e])[metric]), 0)
  const top = visits
    .filter((v) => v.source === 'Workout')
    .reduce((max, v) => Math.max(max, v.totals[metric]), 0)
  const line = (v: Visit) =>
    v.entries
      .map((e) => {
        const amount = e.reps
          ? num(e.reps) + (perSide(e.move) ? ' per side' : e.reps === 1 ? ' rep' : ' reps')
          : time(e.held ?? e.timed ?? 0)
        return (
          amount + (e.load ? ' at ' + e.load + ' ' + e.unit + (e.move === 'goblet' ? '' : ' each') : '')
        )
      })
      .join(' / ')
  const recent = visits.find(
    (v) =>
      v.entries.length > 1 &&
      v.entries.every((e) => e.set && e.load === v.entries[0].load && e.unit === v.entries[0].unit),
  )
  const amounts = recent?.entries.map((e) => e.reps ?? e.held ?? e.timed!) ?? []
  const spread = Math.max(...amounts) - Math.min(...amounts)
  return (
    <>
      <div className="volume-metrics" role="group" aria-label="Progress metric">
        {valid.map((k) => (
          <button key={k} aria-pressed={metric === k} onClick={() => select(k)}>
            {metrics[k]}
          </button>
        ))}
      </div>
      <div className="volume-grid detail" aria-live="polite">
        <Stat
          label={'Total ' + metrics[metric].toLowerCase()}
          amount={value(metric, total[metric], unit)}
        />
        <Stat label="Active days" amount={num(new Set(visits.map((v) => v.day)).size)} />
        {metric !== 'sets' && (
          <Stat
            label={
              metric === 'timed'
                ? 'Longest interval'
                : metric === 'kg'
                  ? 'Most lifted in a set'
                  : 'Best set'
            }
            amount={value(metric, best, unit)}
          />
        )}
        {!!top && <Stat label="Best workout" amount={value(metric, top, unit)} />}
      </div>
      <div className="volume-latest">
        <small>Last logged on {pretty(visits[0].day)}</small>
        <b>{line(visits[0])}</b>
        {recent === visits[0] && (
          <small>
            {!spread
              ? 'All sets matched.'
              : (recent.entries[0].reps ? spread + (spread === 1 ? ' rep' : ' reps') : time(spread)) +
                ' between your highest and lowest sets.'}
          </small>
        )}
      </div>
      {(period === 'All time' || period === 'This week') && <Comparison metric={metric} move={move} />}
      <Trend visits={visits} metric={metric} unit={unit} />
      <div className="volume-log">
        <h3>Activity history</h3>
        {visits.map((v, i) => (
          <div key={i}>
            <small>
              {pretty(v.day, { month: 'short', day: 'numeric', year: 'numeric' })} ({v.source})
            </small>
            <b>{summary(v.totals, unit)}</b>
            {(v.entries.length > 1 || v.totals.kg > 0 || perSide(move)) && <span>{line(v)}</span>}
          </div>
        ))}
      </div>
    </>
  )
}

export function VolumeSheet({ move, period: initial }: { move: Move; period: Period }) {
  const { data, today } = useApp()
  const [period, set] = useState(initial)
  const { byMove } = useMemo(
    () => trainingVolume(data, today, startOf(period, today)),
    [data.history, data.practice, data.walks, today, period],
  )
  const visits = byMove.get(move)
  const branch = skillTree(data, today).find((b) => b.nodes.some((n) => n.move === move))
  const trial = branch?.working?.move === move ? readiness(data, today, branch) : undefined
  const next = scheduledDose(data, today, move)
  return (
    <SheetFrame title={moves[move][0]}>
      <div className="form-body volume volume-detail">
        {(next || branch?.working) && (
          <div className="volume-next">
            <ChartNoAxesColumn size={22} />
            <div>
              {branch?.working && (
                <small>
                  {branch.name} level {branch.working.level} of {branch.nodes.length} (
                  {moves[branch.working.move][0]})
                </small>
              )}
              {next && (
                <b>
                  Next on {pretty(next.day)}
                  <span>{next.text}</span>
                </b>
              )}
              {trial && (
                <p>
                  {trial.ready
                    ? 'Challenge ready'
                    : trial.waiting
                      ? 'Retry after another qualifying day'
                      : trial.days + ' of 2 qualifying days'}{' '}
                  for {moves[trial.next.move][0]}
                </p>
              )}
            </div>
          </div>
        )}
        <Range period={period} set={set} />
        {visits ? (
          <ActivityStats visits={visits} move={move} period={period} />
        ) : (
          <p>No entries for this period.</p>
        )}
      </div>
    </SheetFrame>
  )
}
