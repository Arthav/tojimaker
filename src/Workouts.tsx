import { MediaImage } from './MediaImage'
import { useState } from 'react'
import {
  Bookmark,
  CalendarDays,
  Check,
  ChevronRight,
  Coffee,
  Dumbbell,
  Play,
  Search,
  SlidersHorizontal,
} from 'lucide-react'
import {
  banner,
  matchesSearch,
  moves,
  workouts,
  workoutKeys,
  workoutName,
  type Workout,
  type Move,
} from './catalog'
import { pretty, shift } from './dates'
import { makePlan, minutes, scheduledFor } from './engine'
import { equipment } from './model'
import { Heading, Meta, SheetFrame, TextLink, useApp } from './ui'
import { Guide, LearnButton } from './Guide'

export function Week({ edit = false }: { edit?: boolean }) {
  const { data, today, go, open } = useApp()
  const [offset, setOffset] = useState(0)
  return (
    <section className="week">
      <Heading
        art="sword"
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
          const id = completed?.plan.id ?? scheduledFor(data, date)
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
    return match && matchesSearch(search, workoutName(id), ...plan.exercises.map((m) => moves[m][0]))
  })
  return (
    <>
      <Week edit />
      <LearnButton />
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
                  <MediaImage src={banner(id)} loading="lazy" alt="" data-cover={id} />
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
  const [watch, setWatch] = useState<Move>()
  const { data, start, open } = useApp()
  const current = data.active?.plan.id === id
  const plan = current ? data.active!.plan : makePlan(id, data.profile, data.adjustment)
  if (watch) return <Guide move={watch} back={() => setWatch(undefined)} />
  const list: Move[] = ['march', 'prep', 'warm', ...plan.exercises, 'cool']
  return (
    <SheetFrame title="Workout details">
      <div className="form-body">
        <div className={'detail-cover theme-' + workouts[id].type}>
          <MediaImage src={banner(id)} alt="" data-cover={id} />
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
          <p>Warm up once, repeat the five main moves, then cool down. Tap any move to practice.</p>
        </div>
        <div className="list">
          {list.map((move, i) => (
            <button className="option drill" key={i} onClick={() => setWatch(move)}>
              <MediaImage thumbnail src={'/demos/' + move + '.webp'} alt="" />
              <span>
                {moves[move][0]}
                <small>
                  {i < 3
                    ? 'Warm-up · ' + ['3 min', '90s', '90s'][i]
                    : i === 8
                      ? 'Cool down · 4 min'
                      : 'Main · ' + plan.work + 's'}
                </small>
              </span>
              <Play size={17} />
            </button>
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
          {data.active?.feedback
            ? 'Give feedback'
            : data.active
              ? 'Resume active workout'
              : data.hold
                ? 'Review plan'
                : data.profile.configured
                  ? 'Start workout'
                  : 'Set up & start'}
        </button>
      </div>
    </SheetFrame>
  )
}
