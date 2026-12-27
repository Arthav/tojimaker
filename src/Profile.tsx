import { useState, type FormEvent } from 'react'
import { ArrowRight, Check, Dumbbell, Play, SlidersHorizontal } from 'lucide-react'
import { buildKeys, builds, moves, type Workout } from './catalog'
import { weekNames } from './dates'
import { scheduled } from './engine'
import {
  formatWeight,
  kg,
  lengths,
  levels,
  units,
  programLengths,
  type Unit,
  type Profile,
} from './model'
import { Choices, SheetFrame, useApp } from './ui'
import { character } from './experience'

export function WeightField({
  value,
  unit,
  change,
  label,
  required = false,
}: {
  value: string
  unit: Unit
  change: (v: string) => void
  label: string
  required?: boolean
}) {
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
          value={value}
          onChange={(e) => change(e.target.value)}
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

// Setup and later edits use the same conversion, schedule and pace rules.
export function usePlanDraft(suggestedMinutes?: Profile['minutes']) {
  const { data, today } = useApp()
  const [p, setP] = useState<Profile>(() => ({
    ...data.profile,
    minutes: suggestedMinutes ?? data.profile.minutes,
  }))
  const [weight, setWeight] = useState(
    data.weights[today] ? String(formatWeight(data.weights[today], p.unit)) : '',
  )
  const [goal, setGoal] = useState(p.goal ? String(formatWeight(p.goal, p.unit)) : '')
  const edit = (patch: Partial<Profile>) => setP((old) => ({ ...old, ...patch }))
  function changeUnit(v: Unit) {
    if (v === p.unit) return
    const convert = (s: string) => (s ? String(formatWeight(kg(Number(s), p.unit), v)) : '')
    setWeight(convert(weight))
    setGoal(convert(goal))
    edit({ unit: v })
  }

  const changed = data.profile.build !== p.build || data.profile.days.join() !== p.days.join()
  const changedProgram =
    !data.profile.configured ||
    p.build !== data.profile.build ||
    (p.weeks ?? 4) !== (data.profile.weeks ?? 4)
  const profile = {
    ...p,
    started: changedProgram ? today : (data.profile.started ?? data.profile.anchor),
    weeks: p.weeks ?? 4,
    configured: true,
    goal: goal ? kg(+goal, p.unit) : null,
    anchor: changed || !data.profile.configured ? today : p.anchor,
  }
  const weights = weight ? { ...data.weights, [today]: kg(+weight, p.unit) } : data.weights
  const adjustment = data.hold ? -2 : p.level === data.profile.level ? data.adjustment : 0

  return { p, edit, weight, setWeight, goal, setGoal, changeUnit, changed, profile, weights, adjustment }
}

export function ProfileEditor({ start, reviewing = false }: { start?: Workout; reviewing?: boolean }) {
  const { data, today, update, open, toast, look } = useApp()
  const [second, setSecond] = useState(false)
  const {
    p,
    edit,
    weight,
    setWeight,
    goal,
    setGoal,
    changeUnit,
    changed,
    profile,
    weights,
    adjustment,
  } = usePlanDraft()
  function save(e: FormEvent) {
    e.preventDefault()
    if (!second) {
      setSecond(true)
      return
    }
    if (!p.days.length || p.days.length > 6) return
    const choice =
      start && changed && start === scheduled(data.profile, today) ? scheduled(profile, today) : start
    update({ profile, weights, adjustment, hold: data.hold && !reviewing })
    if (choice && !data.active && !data.hold) {
      open({ kind: 'ready', id: choice, restDay: choice === 'flow' && start !== 'flow' })
      return
    }
    open(null)
    toast(data.active ? 'Plan saved for your next session' : 'Training plan updated')
  }
  return (
    <SheetFrame
      key={String(second)}
      onBack={second ? () => setSecond(false) : undefined}
      title={second ? 'Training preferences' : 'Personalize your plan'}
    >
      <form onSubmit={save}>
        {!second ? (
          <div className="form-body">
            <div className="stack">
              <div className="line">
                <h3>Target build</h3>
                <button type="button" className="link" onClick={() => edit({ style: p.style ? 0 : 1 })}>
                  Switch artwork
                </button>
              </div>
              <div className="targets mini">
                {buildKeys.map((b) => (
                  <button
                    type="button"
                    className="target"
                    key={b}
                    aria-pressed={p.build === b}
                    onClick={() => edit({ build: b })}
                  >
                    <img alt="" src={character(b, p.style, look.letter)} />
                    {p.build === b && (
                      <span className="tick">
                        <Check size={15} strokeWidth={3} />
                      </span>
                    )}
                    <span className="target-text">
                      <span className="display">{builds[b].name}</span>
                    </span>
                  </button>
                ))}
              </div>
              <p>{builds[p.build].focus} · This sets your training focus. Results vary by person.</p>
            </div>
            <div className="stack">
              <h3>Current ability</h3>
              <Choices
                label="Current ability"
                items={levels}
                value={p.level}
                change={(level) => edit({ level })}
              />
              <p>{ability[p.level]}</p>
              <details className="limits">
                <summary>
                  Adjust individual movements <SlidersHorizontal size={16} />
                </summary>
                <div className="stack">
                  <p>
                    Set the most demanding variation you can do comfortably. The plan can still choose
                    easier options.
                  </p>
                  <b>Push-ups</b>
                  <Choices
                    label="Push-up limit"
                    items={[0, 1, 2] as const}
                    value={p.upper}
                    change={(upper) => edit({ upper })}
                    name={(i) => ['Wall', 'Knees', 'Auto'][i]}
                  />
                  <b>Leg exercises</b>
                  <Choices
                    label="Leg exercise limit"
                    items={[0, 1, 2] as const}
                    value={p.lower}
                    change={(lower) => edit({ lower })}
                    name={(i) => ['Chair stand', 'Squat', 'Auto'][i]}
                  />
                </div>
              </details>
              {!!p.easier?.length && (
                <div className="stack">
                  <b>Moves you’ve replaced</b>
                  {p.easier.map((m) => (
                    <button
                      type="button"
                      key={m}
                      className="option"
                      onClick={() => edit({ easier: p.easier?.filter((k) => k !== m) })}
                    >
                      Restore {moves[m][0]}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div className="stack">
              <div className="line">
                <h3>
                  Weight tracking <small>Optional</small>
                </h3>
                <Choices label="Weight unit" items={units} value={p.unit} change={changeUnit} />
              </div>
              <div className="pair">
                <WeightField label="Today’s weight" unit={p.unit} value={weight} change={setWeight} />
                <WeightField label="Goal weight" unit={p.unit} value={goal} change={setGoal} />
              </div>
              <p>
                Track a personal goal in Progress. Your ability and movement preferences set the
                intensity.
              </p>
            </div>
          </div>
        ) : (
          <div className="form-body">
            <div className="stack">
              <h3>Time per session</h3>
              <Choices
                label="Session length"
                items={lengths}
                name={(m) => m + ' min'}
                value={p.minutes}
                change={(minutes) => edit({ minutes })}
              />
            </div>
            <div className="stack">
              <h3>Program length</h3>
              <Choices
                label="Program length"
                items={programLengths}
                value={p.weeks ?? 4}
                name={(n) => n + ' weeks'}
                change={(weeks) => edit({ weeks })}
              />
              <p>Start with 4 weeks. Missed days won’t advance the program.</p>
            </div>
            <div className="stack">
              <h3>Training days</h3>
              <div className="week-picker">
                {weekNames.map((day, i) => (
                  <button
                    key={day}
                    type="button"
                    aria-label={day}
                    aria-pressed={p.days.includes(i)}
                    onClick={() =>
                      edit({
                        days: p.days.includes(i) ? p.days.filter((d) => d !== i) : [...p.days, i].sort(),
                      })
                    }
                  >
                    {day.slice(0, 2)}
                  </button>
                ))}
              </div>
              {p.days.length === 0 || p.days.length > 6 ? (
                <p className="error">Pick 1–6 days and leave time for recovery.</p>
              ) : (
                <p>
                  {p.days.length} training {p.days.length === 1 ? 'day' : 'days'} each week. Leave rest
                  days between strength sessions.
                </p>
              )}
            </div>
            <div className="stack">
              <h3>Equipment</h3>
              <Choices
                label="Available equipment"
                items={['Bodyweight', 'Dumbbells']}
                value={p.dumbbells ? 'Dumbbells' : 'Bodyweight'}
                change={(v) => edit({ dumbbells: v === 'Dumbbells' })}
              />
              <p>Some exercises use a wall or a sturdy chair. Choose light weights you can control.</p>
            </div>
            <div className="stack">
              <h3>Movement preferences</h3>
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
            <p className="notice">
              For adults. Stop if you feel pain or unwell. Check with a healthcare professional before
              training if you have symptoms, health concerns, an injury or are pregnant or recently gave
              birth.
            </p>
          </div>
        )}
        <div className="sheet-foot">
          <button
            className="primary"
            type="submit"
            data-cue={!second ? 'page' : 'save'}
            disabled={second && (!p.days.length || p.days.length > 6)}
          >
            {!second ? (
              <>
                Continue
                <ArrowRight size={18} />
              </>
            ) : start ? (
              <>
                <Play size={17} fill="currentColor" />
                Review session
              </>
            ) : (
              <>
                <Check size={19} />
                {reviewing ? 'Resume plan' : 'Save plan'}
              </>
            )}
          </button>
        </div>
      </form>
    </SheetFrame>
  )
}
export function ProfileSummary() {
  const {
    data: { profile: p },
    look,
    open,
  } = useApp()
  return (
    <div className="profile-summary">
      <img src={character(p.build, p.style, look.letter, true)} alt="" />
      <div>
        <h3>{builds[p.build].name} build</h3>
        <p>
          {p.level} · {p.days.length} days a week
        </p>
      </div>
      <button
        className="icon subtle"
        aria-label="Edit training preferences"
        onClick={() => open({ kind: 'profile' })}
      >
        <SlidersHorizontal />
      </button>
    </div>
  )
}
export function AdjustPlanButton() {
  const { open } = useApp()
  return (
    <button className="option" onClick={() => open({ kind: 'profile' })}>
      <Dumbbell />
      Personalize training plan
    </button>
  )
}
