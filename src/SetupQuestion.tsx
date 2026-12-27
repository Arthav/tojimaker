import { useState } from 'react'
import { Check, ChevronRight, Scale, SlidersHorizontal } from 'lucide-react'
import { buildKeys, builds, type Build } from './catalog'
import { Insignia, PlayerArt } from './Awakening'
import { weekNames } from './dates'
import { lengths, levels, programLengths, suggestedMinutes, units, type Unit } from './model'
import type { usePlanDraft } from './Profile'
import { questions, quickQuestions, type Question, type SetupStep } from './setupDraft'
import { Choices } from './ui'

export function BuildChoices({
  selected,
  style,
  onPick,
}: {
  selected?: Build
  style: number
  onPick: (build: Build) => void
}) {
  return (
    <div className="setup-builds" role="group" aria-label="Target build">
      {buildKeys.map((b) => (
        <button
          type="button"
          key={b}
          className={'build-pick theme-' + b}
          aria-pressed={b === selected}
          onClick={() => onPick(b)}
        >
          <PlayerArt build={b} style={style} />
          {b === selected && (
            <span className="build-check">
              <Check size={19} strokeWidth={3} />
            </span>
          )}
          <span className="build-label">
            <span className="build-emblem" aria-hidden="true">
              <Insignia build={b} />
            </span>
            <span className="display">{builds[b].name}</span>
            <span>{builds[b].focus}</span>
          </span>
        </button>
      ))}
    </div>
  )
}

export function WeightField({
  value,
  unit,
  change,
  label,
  required = false,
  validOnly = false,
}: {
  value: string
  unit: Unit
  change: (v: string) => void
  label: string
  required?: boolean
  validOnly?: boolean
}) {
  // If the user leaves a half-typed number, keep the value from entry to this
  // screen. An earlier valid prefix of the new number is not a measurement.
  const [original] = useState(value)
  const [invalid, setInvalid] = useState<string>()
  return (
    <label className="field">
      {label}
      <span className="input-unit">
        <input
          type="number"
          inputMode="decimal"
          aria-label={label}
          min={unit === 'kg' ? 10 : 23}
          max={unit === 'kg' ? 900 : 1984}
          step="0.1"
          required={required}
          placeholder="—"
          value={invalid ?? value}
          onChange={({ target }) => {
            if (validOnly && !target.validity.valid) {
              setInvalid(target.value)
              change(original)
              return
            }
            setInvalid(undefined)
            change(target.value)
          }}
        />
        <span>{unit}</span>
      </span>
    </label>
  )
}
export const ability = {
  Beginner: 'Short walks or a few supported squats feel manageable.',
  Intermediate: 'You can comfortably do a set of squats and knee push-ups.',
  Advanced: 'You regularly train with lunges, full push-ups and planks.',
}

export const headings = {
  build: ['Choose your', 'build'],
  ability: ['Find your', 'starting point'],
  equipment: ['What equipment', 'will you use?'],
  movement: ['Any movement', 'limits?'],
  upper: ['Choose your', 'push-up limit'],
  lower: ['Choose your', 'leg exercise limit'],
  minutes: ['How long', 'per session?'],
  days: ['Which days', 'can you train?'],
  weeks: ['How many', 'weeks?'],
  weight: ['What’s your', 'weight today?'],
  goal: ['Have a', 'goal weight?'],
  review: ['Your plan is', 'ready'],
} satisfies Record<SetupStep, [string, string]>

export function SetupProgress({ step, quick = false }: { step: SetupStep; quick?: boolean }) {
  const order: readonly Question[] = quick ? quickQuestions : questions
  const current =
    step === 'upper' || step === 'lower'
      ? 'movement'
      : step === 'weight' || step === 'goal'
        ? 'weeks'
        : step
  const count = current === 'review' ? order.length : order.indexOf(current) + 1
  const labels: Partial<Record<SetupStep, string>> = {
    upper: 'Limits 1 of 2',
    lower: 'Limits 2 of 2',
    weight: 'Weight 1 of 2',
    goal: 'Weight 2 of 2',
    review: 'Review',
  }
  const label = labels[step] ?? 'Step ' + count + ' of ' + order.length
  return (
    <div
      className="setup-progress"
      aria-label="Plan setup"
      role="progressbar"
      aria-valuenow={count}
      aria-valuemin={0}
      aria-valuemax={order.length}
      aria-valuetext={label}
    >
      <div className="setup-track">
        {order.map((item, i) => (
          <span
            className={i < count ? 'filled' : ''}
            key={item}
            aria-current={i === count - 1 ? 'step' : undefined}
          />
        ))}
      </div>
      <span>{label}</span>
    </div>
  )
}

function Options<T extends string | number>({
  label,
  items,
  value,
  change,
  name = String,
  description,
}: {
  label: string
  items: readonly T[]
  value: T
  change: (item: T) => void
  name?: (item: T) => string
  description?: (item: T) => string
}) {
  return (
    <div className="setup-options" role="group" aria-label={label}>
      {items.map((item) => (
        <button type="button" key={item} aria-pressed={item === value} onClick={() => change(item)}>
          <span className="pick-ring" />
          <span>
            <b>{name(item)}</b>
            {description && <small>{description(item)}</small>}
          </span>
        </button>
      ))}
    </div>
  )
}

// Only mount the current question. Both the full page and the shorter setup
// sheet keep their answers in the parent draft when users go back.
export function SetupQuestion({
  step,
  draft,
  next,
  timeChosen,
  chooseTime,
}: {
  step: Exclude<Question, 'build'>
  draft: ReturnType<typeof usePlanDraft>
  next: (target: Question) => void
  timeChosen: boolean
  chooseTime: (chosen: boolean) => void
}) {
  const { p, edit, weight, setWeight, goal, setGoal, changeUnit } = draft
  switch (step) {
    case 'ability':
      return (
        <Options
          label="Current ability"
          items={levels}
          value={p.level}
          change={(level) => edit({ level, minutes: timeChosen ? p.minutes : suggestedMinutes[level] })}
          description={(level) => ability[level]}
        />
      )
    case 'equipment':
      return (
        <>
          <Options
            label="Equipment"
            items={['Bodyweight', 'Dumbbells'] as const}
            value={p.dumbbells ? 'Dumbbells' : 'Bodyweight'}
            change={(item) => edit({ dumbbells: item === 'Dumbbells' })}
          />
          <p>Some exercises use a wall or a sturdy chair. Choose light weights you can control.</p>
        </>
      )
    case 'movement':
      return (
        <>
          <div className="setup-options" role="group" aria-label="Movement preferences">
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
          </div>
          <button type="button" className="link setup-extra" onClick={() => next('upper')}>
            <SlidersHorizontal size={17} /> Adjust individual movements <ChevronRight size={17} />
          </button>
        </>
      )
    case 'upper':
    case 'lower':
      return (
        <>
          <Options
            label={step === 'upper' ? 'Push-up limit' : 'Leg exercise limit'}
            items={[0, 1, 2] as const}
            value={p[step]}
            change={(limit) => edit({ [step]: limit })}
            name={(i) =>
              (step === 'upper' ? ['Wall', 'Knees', 'Auto'] : ['Chair stand', 'Squat', 'Auto'])[i]
            }
          />
          <p>Choose the hardest variation you can do comfortably, or use Auto to follow your level.</p>
        </>
      )
    case 'minutes':
      return (
        <Options
          label="Session length"
          items={lengths}
          value={p.minutes}
          name={(n) => n + ' min'}
          change={(minutes) => {
            chooseTime(true)
            edit({ minutes })
          }}
        />
      )
    case 'days':
      return (
        <>
          <div className="week-picker" role="group" aria-label="Training days">
            {weekNames.map((day, i) => (
              <button
                type="button"
                key={day}
                aria-pressed={p.days.includes(i)}
                onClick={() =>
                  edit({
                    days: p.days.includes(i) ? p.days.filter((d) => d !== i) : [...p.days, i].sort(),
                  })
                }
              >
                {day}
              </button>
            ))}
          </div>
          {p.days.length === 0 || p.days.length > 6 ? (
            <p className="error" role="alert">
              Choose 1–6 days and leave time for rest.
            </p>
          ) : (
            <p aria-live="polite">
              {p.days.length} training {p.days.length === 1 ? 'day' : 'days'} per week
            </p>
          )}
        </>
      )
    case 'weeks':
      return (
        <>
          <Options
            label="Program length"
            items={programLengths}
            value={p.weeks ?? 4}
            name={(n) => n + ' weeks'}
            change={(weeks) => edit({ weeks })}
          />
          <button type="button" className="link setup-extra" onClick={() => next('weight')}>
            <Scale size={17} /> Track weight <ChevronRight size={17} />
          </button>
        </>
      )
    case 'weight':
    case 'goal':
      return (
        <>
          <div className="line">
            <small>Optional</small>
            <Choices label="Weight unit" items={units} value={p.unit} change={changeUnit} />
          </div>
          <WeightField
            key={p.unit}
            validOnly
            unit={p.unit}
            label={step === 'weight' ? 'Today’s weight' : 'Goal weight'}
            value={step === 'weight' ? weight : goal}
            change={step === 'weight' ? setWeight : setGoal}
          />
          <p>Weight is for progress tracking only.</p>
        </>
      )
  }
}
