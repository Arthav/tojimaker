import { useEffect, useRef, useState, type FormEvent } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Check,
  ChevronDown,
  Clock3,
  Dumbbell,
  Image as ImageIcon,
  Import,
  ShieldCheck,
} from 'lucide-react'
import { buildKeys, builds, moves, workoutName, type Build } from './catalog'
import { pretty, weekNames } from './dates'
import { makePlan, scheduledFor, upcoming } from './engine'
import { character, experience, rewards } from './experience'
import { equipment, lengths, levels, programLengths, units, type Data, type Profile } from './model'
import { ability, WeightField, usePlanDraft } from './Profile'
import { SoundButton } from './sound'
import { Choices, useApp } from './ui'

export function setupMode(data: Data) {
  if (data.profile.configured || data.active || data.hold) return null
  return data.skippedIntro || data.history.length ? 'profile' : 'intro'
}

const steps = ['Build', 'Ability', 'Schedule', 'Plan']
const headings = [
  ['Choose your', 'build'],
  ['Find your', 'starting point'],
  ['Set your', 'schedule'],
  ['Your plan is', 'ready'],
]
const suggested = { Beginner: 15, Intermediate: 20, Advanced: 25 } as const

function FirstQuest({ profile, adjustment }: { profile: Profile; adjustment: number }) {
  const { data, today } = useApp()
  const draft = { ...data, profile, adjustment }
  const status = experience(data, today)
  const prize = rewards.session + ((status.days + 1) % rewards.cycle === 0 ? rewards.bonus : 0)
  const id = scheduledFor(draft, today)
  const { date, plan } =
    id === 'flow' || status.completed
      ? upcoming(draft, today)
      : { date: today, plan: makePlan(id, profile, draft.adjustment) }
  return (
    <div className="first-quest">
      <div className="quest-title">
        <span>
          {data.profile.configured ? 'Next' : 'First'} quest ·{' '}
          {date === today ? 'Today' : pretty(date, { weekday: 'short', month: 'short', day: 'numeric' })}
        </span>
        <b>+{prize} XP</b>
      </div>
      <h2 className="display">{workoutName(plan.id)}</h2>
      <p>
        <Clock3 size={16} />
        {profile.minutes} min · {plan.rounds} {plan.rounds === 1 ? 'round' : 'rounds'} · {plan.work}s
        work / {60 - plan.work}s rest
      </p>
      <p>
        <Dumbbell size={16} />
        {equipment(plan.exercises)}
      </p>
      <div className="quest-moves">
        {plan.exercises.map((m) => (
          <div key={m}>
            <img alt="" src={'/demos/' + m + '.webp'} />
            <span>{moves[m][0]}</span>
          </div>
        ))}
      </div>
      <p>
        {date !== today && !status.completed && 'Today is a rest day. '}Includes a 6-minute warm-up and
        4-minute cooldown.
      </p>
    </div>
  )
}

export function Onboarding({ error, guided }: { error: boolean; guided: boolean }) {
  const { data, update, go, open, look } = useApp()
  const [step, setStep] = useState(0)
  const existing = data.profile.configured
  const [build, setBuild] = useState<Build | undefined>(existing ? data.profile.build : undefined)
  const [timeChosen, chooseTime] = useState(existing)
  const { p, edit, weight, setWeight, goal, setGoal, changeUnit, profile, weights, adjustment } =
    usePlanDraft(existing ? undefined : suggested[data.profile.level])
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo(0, 0)
    title.current?.focus({ preventScroll: true })
  }, [step])

  const validDays = p.days.length > 0 && p.days.length < 7
  const canContinue = !!build && (step < 2 || validDays)
  function submit(e: FormEvent) {
    e.preventDefault()
    if (!canContinue) return
    if (step < 3) {
      setStep(step + 1)
      return
    }
    // Apply the reviewed choices together and preserve the rest of the local journal.
    update({ profile, weights, adjustment, skippedIntro: undefined })
    go('Home')
  }
  return (
    <div className={'intro stage-' + step + ' theme-' + profile.build}>
      <header className="intro-bar">
        <div className="logo">
          <img src="/mark.svg" alt="" />
          <span className="display">
            Toji<em>Maker</em>
          </span>
        </div>
        <SoundButton />
        {step === 0 && guided ? (
          <button type="button" className="link" onClick={() => open(null)}>
            Cancel
          </button>
        ) : step === 0 ? (
          <button
            data-cue="page"
            type="button"
            className="link"
            onClick={() => {
              update({ skippedIntro: true })
              window.scrollTo(0, 0)
            }}
          >
            Explore first
            <ArrowRight size={16} />
          </button>
        ) : (
          <button type="button" className="link" data-cue="close" onClick={() => setStep(step - 1)}>
            <ArrowLeft size={16} />
            Back
          </button>
        )}
      </header>
      <main className="intro-main">
        <ol className="setup-steps" aria-label="Plan setup">
          {steps.map((label, i) => (
            <li
              key={label}
              aria-current={step === i ? 'step' : undefined}
              className={step > i ? 'done' : ''}
            >
              <span>{step > i ? <Check size={14} strokeWidth={3} /> : '0' + (i + 1)}</span>
              {label}
            </li>
          ))}
        </ol>
        {error && (
          <p role="alert" className="notice">
            Browser storage is unavailable. Changes will only last until you close this page.
          </p>
        )}
        <form className="intro-form" onSubmit={submit}>
          <div className="setup-content" key={step}>
            <div className="setup-heading">
              {step !== 0 && (
                <div className="setup-art">
                  <img src={character(profile.build, p.style, look.letter)} alt="" />
                </div>
              )}
              <h1 className="display" tabIndex={-1} ref={title}>
                {headings[step][0]} <em>{headings[step][1]}</em>
              </h1>
              {step === 0 && (
                <div className="intro-switch">
                  <p>What do you want to train for?</p>
                  <button
                    type="button"
                    className="link"
                    onClick={() => edit({ style: p.style ? 0 : 1 })}
                  >
                    <ImageIcon size={16} />
                    Switch artwork
                  </button>
                </div>
              )}
              {step === 1 && <p>Choose what feels comfortable today.</p>}
              {step === 2 && <p>Choose days and times you can stick to.</p>}
              {step === 3 && (
                <p>
                  {builds[profile.build].name} · {profile.level} · {profile.weeks} weeks
                </p>
              )}
            </div>
            {step === 0 && (
              <div className="setup-builds" role="group" aria-label="Target build">
                {buildKeys.map((b) => (
                  <button
                    type="button"
                    key={b}
                    className={'build-pick theme-' + b}
                    aria-pressed={b === build}
                    onClick={() => {
                      setBuild(b)
                      edit({ build: b })
                    }}
                  >
                    <img src={character(b, p.style, look.letter)} alt="" fetchPriority="high" />
                    <span className="build-check">
                      {b === build && <Check size={19} strokeWidth={3} />}
                    </span>
                    <span className="build-label">
                      <span className="display">{builds[b].name}</span>
                      <span>{builds[b].focus}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {step === 1 && (
              <div className="questions">
                <div className="ability-options" role="group" aria-label="Current ability">
                  {levels.map((level) => (
                    <button
                      key={level}
                      type="button"
                      aria-pressed={p.level === level}
                      onClick={() => edit({ level, minutes: timeChosen ? p.minutes : suggested[level] })}
                    >
                      <span className="pick-ring" />
                      <span>
                        <b>{level}</b>
                        <small>{ability[level]}</small>
                      </span>
                    </button>
                  ))}
                </div>
                <div className="stack tight">
                  <h2>Equipment</h2>
                  <Choices
                    label="Equipment"
                    items={['Bodyweight', 'Dumbbells'] as const}
                    value={p.dumbbells ? 'Dumbbells' : 'Bodyweight'}
                    change={(v) => edit({ dumbbells: v === 'Dumbbells' })}
                  />
                </div>
                <div className="movement-choices">
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={p.standing}
                      onChange={(e) => edit({ standing: e.target.checked })}
                    />
                    Standing exercises only
                  </label>
                  <label className="switch">
                    <input
                      type="checkbox"
                      checked={p.gentle}
                      onChange={(e) => edit({ gentle: e.target.checked })}
                    />
                    Avoid squats and lunges
                  </label>
                  <details className="limits">
                    <summary>
                      Adjust individual movements
                      <ChevronDown size={16} />
                    </summary>
                    <div className="stack">
                      <b>Push-up limit</b>
                      <Choices
                        label="Push-up limit"
                        items={[0, 1, 2] as const}
                        value={p.upper}
                        change={(upper) => edit({ upper })}
                        name={(v) => ['Wall', 'Knees', 'Auto'][v]}
                      />
                      <b>Leg exercise limit</b>
                      <Choices
                        label="Leg exercise limit"
                        items={[0, 1, 2] as const}
                        value={p.lower}
                        change={(lower) => edit({ lower })}
                        name={(v) => ['Chair stand', 'Squat', 'Auto'][v]}
                      />
                    </div>
                  </details>
                </div>
              </div>
            )}
            {step === 2 && (
              <div className="questions">
                <div className="stack">
                  <h2>Time per session</h2>
                  <Choices
                    label="Session length"
                    items={lengths}
                    name={(v) => v + ' min'}
                    value={p.minutes}
                    change={(minutes) => {
                      chooseTime(true)
                      edit({ minutes })
                    }}
                  />
                </div>
                <div className="stack">
                  <div className="line">
                    <h2>Training days</h2>
                    <small>{p.days.length} per week</small>
                  </div>
                  <div className="week-picker">
                    {weekNames.map((day, i) => (
                      <button
                        type="button"
                        key={day}
                        aria-pressed={p.days.includes(i)}
                        onClick={() =>
                          edit({
                            days: p.days.includes(i)
                              ? p.days.filter((n) => n !== i)
                              : [...p.days, i].sort(),
                          })
                        }
                      >
                        {day}
                      </button>
                    ))}
                  </div>
                  {!validDays && (
                    <p className="error" role="alert">
                      Choose 1–6 days and leave time for rest.
                    </p>
                  )}
                </div>
                <div className="stack">
                  <h2>Program length</h2>
                  <Choices
                    label="Program length"
                    items={programLengths}
                    name={(v) => v + ' weeks'}
                    value={p.weeks ?? 4}
                    change={(weeks) => edit({ weeks })}
                  />
                </div>
                <div className="stack">
                  <div className="line">
                    <h2>
                      Weight tracking <small>Optional</small>
                    </h2>
                    <Choices label="Weight unit" items={units} value={p.unit} change={changeUnit} />
                  </div>
                  <div className="pair">
                    <WeightField
                      label="Today’s weight"
                      unit={p.unit}
                      value={weight}
                      change={setWeight}
                    />
                    <WeightField label="Goal weight" unit={p.unit} value={goal} change={setGoal} />
                  </div>
                  <small>For progress tracking only. Your current ability sets the pace.</small>
                </div>
              </div>
            )}
            {step === 3 && (
              <div className="questions review-plan">
                <div className="plan-days" aria-label="Weekly schedule">
                  {weekNames.map((day, i) => (
                    <div key={day} className={profile.days.includes(i) ? 'training' : ''}>
                      {day}
                      <span>
                        {profile.days.includes(i) ? (
                          <Dumbbell aria-label="Training" size={17} />
                        ) : (
                          <span aria-label="Rest">–</span>
                        )}
                      </span>
                    </div>
                  ))}
                </div>
                <FirstQuest profile={profile} adjustment={adjustment} />
                <p className="setup-hint">
                  <BadgeCheck size={20} />
                  {!existing && 'Finish a session to reach Level 2. '}Your feedback sets the pace for the
                  next workout.
                </p>
              </div>
            )}
          </div>
          <div className="setup-actions">
            {step === 0 && !guided ? (
              <button
                type="button"
                className="link import-intro"
                onClick={() => open({ kind: 'settings' })}
              >
                <Import size={16} />
                Import backup
              </button>
            ) : (
              <span className="local-hint">
                <ShieldCheck size={17} />
                Stays on this device
              </span>
            )}
            <button
              type="submit"
              className="primary"
              data-cue={step < 3 ? 'page' : 'save'}
              disabled={!canContinue}
            >
              {step === 3 ? 'Save my plan' : step === 2 ? 'Preview plan' : 'Continue'}
              <ArrowRight size={19} />
            </button>
          </div>
        </form>
      </main>
    </div>
  )
}
