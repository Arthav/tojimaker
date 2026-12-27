import { useState, useRef } from 'react'
import {
  CalendarDays,
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Flame,
  Play,
  Plus,
  Scale,
  SlidersHorizontal,
  UserRoundPen,
} from 'lucide-react'
import { banner, buildKeys, builds, workoutName, workouts, type Workout } from './catalog'
import { character } from './experience'
import { feedback } from './sound'
import { formatWeight, latestWeight } from './model'
import { makePlan, mealTotals, scheduledFor } from './engine'
import { pretty } from './dates'
import { Heading, Meta, useApp } from './ui'
import { Week } from './Workouts'
import { ProgramCard } from './Program'
import { LearnButton } from './Guide'
import { LevelStrip } from './Level'

function Personalize() {
  const {
    data: { profile },
    open,
  } = useApp()
  const days = profile.days.length
  return (
    <button
      className={profile.configured ? 'personalize' : 'personalize pending'}
      onClick={() => open({ kind: 'profile' })}
    >
      <UserRoundPen size={22} />
      <span className="grow">
        <strong>Personalize myself</strong>
        <small>
          {profile.configured
            ? `${profile.level} · ${days} ${days === 1 ? 'day' : 'days'} a week`
            : 'Set up your profile before training.'}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}

function Hero({ items }: { items: Workout[] }) {
  const {
    data: { profile, adjustment, active, hold, history },
    open,
    today,
    start,
  } = useApp()
  const [index, setIndex] = useState(0)
  const x = useRef(0)
  const completed = history.find((log) => log.day === today && log.complete)
  const id = active?.plan.id ?? items[index]
  const routine = workouts[id]
  const plan = active?.plan ?? (!index && completed ? completed.plan : makePlan(id, profile, adjustment))
  const next = (delta: number) => {
    feedback('select')
    setIndex((i) => (i + delta + items.length) % items.length)
  }
  const label = active?.feedback
    ? 'Feedback pending'
    : active
      ? 'Workout in progress'
      : hold
        ? 'Training on hold'
        : index
          ? 'Alternative workout'
          : completed
            ? 'Workout complete'
            : id === 'flow'
              ? 'Recovery day'
              : 'Today’s workout'
  return (
    <section
      className={'hero theme-' + routine.type}
      aria-label="Daily workout"
      onTouchStart={(e) => {
        x.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        const distance = x.current - e.changedTouches[0].clientX
        if (Math.abs(distance) > 60 && !active && !hold) next(Math.sign(distance))
      }}
    >
      <img className="hero-art" data-cover={id} key={id} src={banner(id)} alt="" fetchPriority="high" />
      <div className="hero-info" aria-live="polite">
        <div className="eyebrow">
          {completed && !index && !active && !hold ? <Check size={17} /> : <span />}
          {label}
        </div>
        <h1 className={'display hero-title' + (routine.name.length > 9 ? ' long' : '')}>
          {routine.name} <em>{routine.title}</em>
        </h1>
        <Meta plan={plan} />
        <div className="hero-actions">
          <button
            className="primary"
            onClick={() =>
              completed && !index && !active && !hold ? open({ kind: 'summary', day: today }) : start(id)
            }
          >
            {completed && !index && !active && !hold ? (
              <Check size={18} />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
            {active?.feedback
              ? 'Give feedback'
              : active
                ? 'Resume workout'
                : hold
                  ? 'Review plan'
                  : completed && !index
                    ? 'View summary'
                    : !profile.configured
                      ? 'Set up & start'
                      : id === 'flow'
                        ? 'Optional recovery'
                        : 'Start workout'}
          </button>
          <button className="secondary" onClick={() => open({ kind: 'workout', id })}>
            View details
          </button>
        </div>
      </div>
      {!active && !hold && (
        <div className="carousel">
          <div className="dots">
            {items.map((item, n) => (
              <button
                key={item}
                aria-pressed={index === n}
                aria-label={'Show ' + workoutName(item)}
                onClick={() => setIndex(n)}
              >
                <i />
              </button>
            ))}
          </div>
          <button aria-label="Previous workout" className="icon" onClick={() => next(-1)}>
            <ChevronLeft />
          </button>
          <button aria-label="Next workout" className="icon" onClick={() => next(1)}>
            <ChevronRight />
          </button>
        </div>
      )}
    </section>
  )
}

function Targets() {
  const {
    look,
    data: { profile, active, hold },
    update,
    open,
    today,
    toast,
  } = useApp()
  return (
    <section>
      <Heading
        action={
          !profile.configured &&
          !active &&
          !hold && (
            <button className="link" onClick={() => open({ kind: 'setup' })}>
              <SlidersHorizontal size={16} />
              Set up my plan
            </button>
          )
        }
      >
        Target build
      </Heading>
      <div className="targets">
        {buildKeys.map((key) => {
          const selected = key === profile.build
          return (
            <button
              type="button"
              className="target"
              aria-pressed={selected}
              key={key}
              onClick={() => {
                if (selected) {
                  open({ kind: 'profile' })
                  return
                }
                update({ profile: { ...profile, build: key, anchor: today, started: today } })
                toast(
                  builds[key].name +
                    (active ? ' build applies after this session' : ' build selected · Plan updated'),
                )
              }}
            >
              <img src={character(key, profile.style, look.letter)} alt="" />
              {selected && (
                <span className="tick">
                  <Check size={16} strokeWidth={3.4} />
                </span>
              )}
              <span className="target-text">
                <span className="display">{builds[key].name}</span>
                <span className="focus">{builds[key].focus}</span>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}
function CheckIn() {
  const { data, today, open } = useApp()
  const latest = latestWeight(data.weights, today)
  const { unit } = data.profile
  const { kcal } = mealTotals(data.meals, today)
  const rows = [
    {
      kind: 'weight',
      label: latest && latest.day !== today ? 'Last weight' : 'Body weight',
      value: latest ? formatWeight(latest.value, unit) : '—',
      unit,
      icon: Scale,
    },
    {
      kind: 'meal',
      label: 'Calories eaten',
      value: kcal.toLocaleString('en-US'),
      unit: 'kcal',
      icon: Flame,
    },
    {
      kind: 'water',
      label: 'Water intake',
      value: (data.water[today] || 0).toLocaleString('en-US'),
      unit: 'ml',
      icon: Droplets,
    },
  ] as const
  return (
    <section>
      <Heading
        action={
          <span className="date">
            <CalendarDays size={16} />
            {pretty(today, { weekday: 'short', month: 'short', day: 'numeric' })}
          </span>
        }
      >
        Daily check-in
      </Heading>
      <div className="checks panel">
        {rows.map(({ kind, label, icon: Icon, value, unit }) => (
          <button className={'check-row ' + kind} key={kind} onClick={() => open({ kind, day: today })}>
            <span className="square">
              <Icon />
            </span>
            <span className="check-label">
              {label}
              <strong>
                {value} <small>{unit}</small>
              </strong>
            </span>
            <span className="round">
              <Plus size={19} />
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
export default function Home() {
  const { data, today } = useApp()
  const complete = data.history.find((log) => log.day === today && log.complete)
  const first = complete?.plan.id ?? scheduledFor(data, today)
  const items = Array.from(new Set<Workout>([first, 'ignition', 'rush', 'forge'])).slice(0, 3)
  return (
    <>
      <div className="home-overview">
        <Personalize />
        <LevelStrip />
      </div>
      <Hero key={items.join('-') + data.profile.build} items={items} />
      <div className="dashboard">
        <Targets />
        <LearnButton />
        <CheckIn />
      </div>
      <Week />
      <ProgramCard />
    </>
  )
}
