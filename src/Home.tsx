import { useState, useRef } from 'react'
import {
  BookOpen,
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
import { builds, workoutName, workouts, type Build, type Workout } from './catalog'
import { Arena, Insignia, PlayerArt } from './Awakening'
import { nextSessionXP } from './experience'
import { BuildChoices } from './SetupQuestion'
import { feedback } from './sound'
import { formatWeight, latestWeight } from './model'
import { planForDay, mealTotals, program, scheduledFor, upcoming } from './engine'
import { pretty } from './dates'
import { Meta, SheetFrame, useApp } from './ui'
import { activity, WalkLink } from './Program'
import { LevelStrip } from './Level'
import { ChallengeOffers } from './Challenges'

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
  const { data, xp, open, today, start } = useApp()
  const { profile, active, hold, history } = data
  const [index, setIndex] = useState(0)
  const x = useRef(0)
  const completed = history.find((log) => log.day === today && log.complete)
  const id = active?.plan.id ?? items[index]
  const routine = workouts[id]
  // Your scheduled quest follows your character, even when the plan alternates training styles.
  const build = index && !active && !hold ? routine.type : profile.build
  const offer = !hold && !active && !completed && !xp.completed && id !== 'flow' && !index
  const plan = active?.plan ?? (!index && completed ? completed.plan : planForDay(data, id, today))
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
              : 'Daily quest'
  return (
    <section
      className="hero"
      data-build={build}
      aria-label="Daily workout"
      onTouchStart={(e) => {
        x.current = e.touches[0].clientX
      }}
      onTouchEnd={(e) => {
        const distance = x.current - e.changedTouches[0].clientX
        if (Math.abs(distance) > 60 && !active && !hold) next(Math.sign(distance))
      }}
    >
      <Arena />
      <PlayerArt build={build} style={profile.style} hero />
      <div className="hero-info" aria-live="polite">
        <div className="eyebrow">
          {completed && !index && !active && !hold ? <Check size={17} /> : <Insignia build={build} />}
          {profile.playerName && offer ? (
            <span className="quest-player">
              <bdi>{profile.playerName}</bdi>’s quest
            </span>
          ) : (
            label
          )}
          {offer && <b className="quest-reward">Earn +{nextSessionXP(xp.days)} XP</b>}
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
            View details <ChevronRight size={16} />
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
  const { data, update, open, today, toast } = useApp()
  const { profile, active, hold } = data
  const [picker, setPicker] = useState<'choose' | Build>()
  const preview = picker === 'choose' ? undefined : picker
  const candidate = preview && { ...data, profile: { ...profile, build: preview } }
  const progress = candidate && program(candidate, today)
  const due = candidate && scheduledFor(candidate, today)
  const later =
    candidate &&
    (active || due === 'flow' || data.history.some((log) => log.day === today && log.complete))
      ? upcoming(candidate, today)
      : undefined
  function pick(build: Build) {
    if (build === profile.build) {
      setPicker(undefined)
      open({ kind: 'profile' })
    } else if (profile.configured || data.history.length || active) {
      setPicker(build)
    } else {
      apply(build)
    }
  }
  function apply(build: Build) {
    // The original dates keep both the rotation and each build's earned days intact.
    update({ profile: { ...profile, build } })
    setPicker(undefined)
    toast(
      builds[build].name +
        (active ? ' build applies after this session' : ' build selected · Plan updated'),
    )
  }
  return (
    <>
      <button className="link" aria-haspopup="dialog" onClick={() => setPicker('choose')}>
        <SlidersHorizontal size={16} />
        Change build
      </button>
      {picker === 'choose' && (
        <SheetFrame wide title="Target build" onClose={() => setPicker(undefined)}>
          <div className="form-body">
            <BuildChoices selected={profile.build} style={profile.style} onPick={pick} />
            {!profile.configured && !active && !hold && (
              <button
                className="secondary"
                onClick={() => {
                  setPicker(undefined)
                  open({ kind: 'setup' })
                }}
              >
                Set up my plan
              </button>
            )}
          </div>
        </SheetFrame>
      )}
      {preview && candidate && progress && (
        <SheetFrame
          title={'Switch to ' + builds[preview].name + '?'}
          onBack={() => setPicker('choose')}
          onClose={() => setPicker(undefined)}
        >
          <div className="form-body">
            <div className="stack">
              <h3>
                {builds[preview].focus} · {progress.done}/{progress.total} days
              </h3>
              {!hold && due && (
                <p>
                  {later ? pretty(later.date) : 'Today'} · {workoutName(later?.plan.id ?? due)}
                </p>
              )}
              <p>Each build keeps its own progress. You can switch back anytime.</p>
            </div>
          </div>
          <div className="sheet-foot">
            <div className="stack grow">
              <button className="primary" onClick={() => apply(preview)}>
                Switch to {builds[preview].name}
              </button>
              <button className="secondary" onClick={() => setPicker(undefined)}>
                Cancel
              </button>
            </div>
          </div>
        </SheetFrame>
      )}
    </>
  )
}

function CheckIn() {
  const { data, today, open } = useApp()
  const latest = latestWeight(data.weights, today)
  const { unit } = data.profile
  const { kcal } = mealTotals(data.meals, today)
  const { walking, goal } = activity(data, today)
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
      label: 'Calories',
      value: kcal.toLocaleString('en-US'),
      unit: 'kcal',
      icon: Flame,
    },
    {
      kind: 'water',
      label: 'Water',
      value: (data.water[today] || 0).toLocaleString('en-US'),
      unit: 'ml',
      icon: Droplets,
    },
  ] as const
  return (
    <section>
      <div className="home-heading">
        <h2>Daily check-in</h2>
        <span className="date">
          {pretty(today, { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>
      </div>
      <div className="panel home-log">
        <div className="checks">
          {rows.map(({ kind, label, icon: Icon, value, unit }) => (
            <button
              className={'check-row ' + kind}
              key={kind}
              onClick={() => open({ kind, day: today })}
            >
              <Icon size={20} />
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
        <WalkLink walking={walking} goal={goal} />
      </div>
    </section>
  )
}

function Plan() {
  const { data, today, open } = useApp()
  const { week, weeks, done, total, title, finished } = program(data, today)
  return (
    <section>
      <div className="home-heading">
        <h2>{builds[data.profile.build].name} plan</h2>
        <Targets />
      </div>
      <div className="panel home-plan">
        <button className="phase" onClick={() => open({ kind: 'program' })}>
          <span className="phase-info">
            <b>{finished ? 'Program complete' : 'Week ' + week + ' of ' + weeks}</b>
            {!finished && <span>{title}</span>}
            <small>
              {done}/{total} days completed
            </small>
          </span>
          <strong>{finished ? 'Review results' : 'View program'}</strong>
          <ChevronRight size={17} />
          <progress value={done} max={total} aria-label="Program days completed" />
        </button>
      </div>
    </section>
  )
}

export default function Home() {
  const { data, today, go, open } = useApp()
  const complete = data.history.find((log) => log.day === today && log.complete)
  const first = complete?.plan.id ?? scheduledFor(data, today)
  const items = Array.from(new Set<Workout>([first, 'ignition', 'rush', 'forge'])).slice(0, 3)
  return (
    <>
      {!data.profile.configured && <Personalize />}
      <div className="quest-board">
        <Hero key={items.join('-') + data.profile.build} items={items} />
        <LevelStrip />
      </div>
      <ChallengeOffers />
      <div className="dashboard">
        <CheckIn />
        <Plan />
      </div>
      <div className="home-links">
        <button className="link" onClick={() => go('Workouts')}>
          <CalendarDays size={17} /> Weekly plan
        </button>
        <button className="link" onClick={() => open({ kind: 'learn' })}>
          <BookOpen size={17} /> Exercise guide
        </button>
        {data.profile.configured && <Personalize />}
      </div>
    </>
  )
}
