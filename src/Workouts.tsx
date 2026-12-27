import { useState } from 'react'
import {
  Bookmark,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronRight,
  Coffee,
  Dumbbell,
  Play,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import { banner, moves, workouts, workoutKeys, workoutName, type Workout } from './catalog'
import { pretty, shift } from './dates'
import { makePlan, minutes, scheduled } from './engine'
import { equipment } from './model'
import { Heading, Meta, SheetFrame, TextLink, useApp } from './ui'

export function Week({ edit = false }: { edit?: boolean }) {
  const { data, today, go, open } = useApp()
  const [offset, setOffset] = useState(0)
  return (
    <section className="week">
      <Heading
        action={
          edit ? (
            <button className="link" onClick={() => open({ kind: 'profile' })}>
              <SlidersHorizontal size={16} />
              Edit plan
            </button>
          ) : (
            <TextLink onClick={() => go('Workouts')}>All workouts</TextLink>
          )
        }
      >
        {offset ? 'Next week' : 'Weekly plan'}
      </Heading>
      <div className="days">
        {Array.from({ length: 7 }, (_, i) => {
          const date = shift(today, i + offset)
          const completed = data.history.find((log) => log.day === date && log.complete)
          const id = completed?.plan.id ?? scheduled(data.profile, date)
          const rest = id === 'flow' && !completed
          const Icon = completed ? Check : rest ? Coffee : Dumbbell
          return (
            <button
              className={'day panel' + (date === today ? ' today' : '')}
              key={date}
              onClick={() => open({ kind: 'workout', id })}
            >
              <span>
                {date === today ? 'Today' : pretty(date, { weekday: 'short' })} ·{' '}
                {pretty(date, { day: 'numeric' })}
              </span>
              <Icon size={21} className={completed ? 'success' : ''} />
              <b>{rest ? 'Recovery' : workouts[id].name}</b>
              <small>
                {completed
                  ? 'Completed'
                  : rest
                    ? 'Rest or stretch'
                    : minutes(makePlan(id, data.profile, data.adjustment)) + ' min'}
              </small>
            </button>
          )
        })}
      </div>
      {edit && (
        <button className="link next-week" onClick={() => setOffset((n) => (n ? 0 : 7))}>
          <CalendarDays size={16} />
          {offset ? 'Back to today' : 'Next 7 days'}
        </button>
      )}
    </section>
  )
}

function BookmarkButton({ id }: { id: Workout }) {
  const { data, update, toast } = useApp()
  const saved = data.saved.includes(id)
  return (
    <button
      className="icon mark"
      aria-pressed={saved}
      aria-label={(saved ? 'Unsave ' : 'Save ') + workoutName(id)}
      onClick={() => {
        update({ saved: saved ? data.saved.filter((w) => w !== id) : [...data.saved, id] })
        toast(saved ? 'Removed from saved workouts' : 'Workout saved')
      }}
    >
      <Bookmark size={19} fill={saved ? 'currentColor' : 'none'} />
    </button>
  )
}
const filters = {
  all: 'All',
  athletic: 'Balanced',
  lean: 'Cardio',
  power: 'Strength',
  flow: 'Recovery',
  saved: 'Saved',
}
export function Workouts() {
  const { data, open } = useApp()
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const found = workoutKeys.filter((id) => {
    const plan = makePlan(id, data.profile, data.adjustment)
    const match =
      filter === 'all' ||
      (filter === 'saved'
        ? data.saved.includes(id)
        : id === 'flow'
          ? filter === id
          : workouts[id].type === filter)
    return (
      match &&
      [workoutName(id), ...plan.exercises.map((m) => moves[m][0])]
        .join(' ')
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
  })
  return (
    <>
      <Week edit />
      <section>
        <Heading
          action={
            <label className="search">
              <Search size={16} />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a workout"
                aria-label="Search exercises or workouts"
              />
            </label>
          }
        >
          Library
        </Heading>
        <div className="filters">
          {Object.entries(filters).map(([key, value]) => (
            <button key={key} aria-pressed={filter === key} onClick={() => setFilter(key)}>
              {value}
            </button>
          ))}
        </div>
        <div className="library">
          {found.map((id) => {
            const plan = makePlan(id, data.profile, data.adjustment)
            return (
              <article key={id} className={'workout panel theme-' + workouts[id].type}>
                <button className="cover" onClick={() => open({ kind: 'workout', id })}>
                  <img src={banner(id)} alt="" data-cover={id} />
                  <span className="display">
                    {workouts[id].name} <em>{workouts[id].title}</em>
                  </span>
                  <Meta plan={plan} />
                </button>
                <BookmarkButton id={id} />
              </article>
            )
          })}
        </div>
        {!found.length && (
          <div className="empty panel">
            {filter === 'saved' && !data.saved.length
              ? 'Tap the bookmark on a workout to save it here.'
              : 'No matches. Try a different exercise or filter.'}
          </div>
        )}
      </section>
    </>
  )
}

export function Details({ id }: { id: Workout }) {
  const { data, start, open } = useApp()
  const current = data.active?.plan.id === id
  const plan = current ? data.active!.plan : makePlan(id, data.profile, data.adjustment)
  const list = [
    {
      label: 'Warm-up',
      extra: '6 min',
      cue: 'March gently for 3 minutes, then spend 90 seconds each on heel taps with shoulder rolls and step & reach.',
    },
    ...plan.exercises.map((key) => ({
      label: moves[key][0],
      extra: plan.work + 's',
      cue: moves[key][1],
    })),
    { label: 'Cool down', extra: '4 min', cue: moves.cool[1] },
  ]
  return (
    <SheetFrame title="Workout details">
      <div className="form-body">
        <div className={'detail-cover theme-' + workouts[id].type}>
          <img src={banner(id)} alt="" data-cover={id} />
          <div className="display">
            {workouts[id].name} <em>{workouts[id].title}</em>
          </div>
          <BookmarkButton id={id} />
        </div>
        <Meta plan={plan} />
        {id === 'flow' && (
          <p>
            This is a rest day. Take the day off or try this optional gentle session if you feel up to
            it.
          </p>
        )}
        <p className="equipment">
          <Dumbbell size={18} />
          {equipment(plan.exercises)}
        </p>
        <div className="stack tight">
          <h3>
            {plan.rounds} {plan.rounds === 1 ? 'round' : 'rounds'} · {plan.work}s work / {60 - plan.work}
            s rest
          </h3>
          <p>Warm up once, repeat the five moves, then cool down. Tap a move for form cues.</p>
        </div>
        <div className="list">
          {list.map(({ label, extra, cue }, i) => (
            <details key={i}>
              <summary>
                <b>{label}</b>
                <small>{extra}</small>
                <ChevronDown size={17} />
              </summary>
              <p>{cue}</p>
            </details>
          ))}
        </div>
        <button className="link" onClick={() => open({ kind: 'safety' })}>
          Training safety
          <ChevronRight size={16} />
        </button>
      </div>
      <div className="sheet-foot">
        <button className="primary" onClick={() => start(id)}>
          <Play size={18} fill="currentColor" />
          {data.active ? 'Resume active workout' : data.hold ? 'Review plan' : 'Start workout'}
        </button>
      </div>
    </SheetFrame>
  )
}
