import { MediaImage } from './MediaImage'
import { useLayoutEffect, useRef, useState, type FormEvent, type Ref } from 'react'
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
import { arenaPortrait, character } from './experience'
import { ability, headings, PlanFocus, SetupProgress, SetupQuestion, WeightField } from './SetupQuestion'
import { nextStep, type Question } from './setupDraft'
import { AssessmentSheet } from './AssessmentSheet'
import { assessmentPatch, type Assessment } from './assessment'
export { ability, WeightField } from './SetupQuestion'

// Setup and later edits use the same conversion, schedule and pace rules.
export function usePlanDraft(suggestedMinutes?: Profile['minutes'], restored?: Partial<Profile>) {
  const { data, today } = useApp()
  const [p, setP] = useState<Profile>(() => ({
    ...data.profile,
    minutes: suggestedMinutes ?? data.profile.minutes,
    // Cleared optional fields are absent from the serialized draft.
    ...(restored && { playerName: undefined, priority: undefined, returning: undefined }),
    ...restored,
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

  const daysChanged =
    p.days.length !== data.profile.days.length || p.days.some((d) => !data.profile.days.includes(d))
  const focusChanged = data.profile.priority !== p.priority
  const changed = data.profile.build !== p.build || daysChanged || focusChanged
  // Switching training focus alone must not restart the current program.
  const changedProgram = !data.profile.configured || (p.weeks ?? 4) !== (data.profile.weeks ?? 4)
  const profile = {
    ...p,
    playerName: p.playerName?.trim() || undefined,
    started: changedProgram ? today : (data.profile.started ?? data.profile.anchor),
    weeks: p.weeks ?? 4,
    configured: true,
    goal: goal ? kg(+goal, p.unit) : null,
    anchor: daysChanged || focusChanged || !data.profile.configured ? today : p.anchor,
  }
  const weights = weight ? { ...data.weights, [today]: kg(+weight, p.unit) } : data.weights
  // Start a returner gently once, then keep any pace earned through feedback.
  const sameStart = p.level === data.profile.level && p.returning === data.profile.returning
  const adjustment = data.hold
    ? -2
    : sameStart
      ? data.adjustment
      : p.returning
        ? Math.min(-1, data.adjustment)
        : 0

  return { p, edit, weight, setWeight, goal, setGoal, changeUnit, changed, profile, weights, adjustment }
}

type PlanDraft = ReturnType<typeof usePlanDraft>

function ProfileBuild({ draft, title }: { draft: PlanDraft; title?: Ref<HTMLHeadingElement> }) {
  const { look } = useApp()
  const { p, edit } = draft
  return (
    <div className="stack">
      <div className="line">
        <h3 ref={title} tabIndex={-1}>
          Target build
        </h3>
        <button type="button" className="link" onClick={() => edit({ style: p.style ? 0 : 1 })}>
          Switch artwork
        </button>
      </div>
      <div className="targets mini" role="group" aria-label="Target build">
        {buildKeys.map((b) => (
          <button
            type="button"
            className="target"
            key={b}
            aria-pressed={p.build === b}
            onClick={() => edit({ build: b })}
          >
            <MediaImage alt="" src={arenaPortrait(b, p.style, look.letter)} />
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
      <p>{builds[p.build].focus} · Results vary by person.</p>
      <details className="limits">
        <summary>
          Player name & training focus <SlidersHorizontal size={16} />
        </summary>
        <div className="stack">
          <PlanFocus draft={draft} />
        </div>
      </details>
    </div>
  )
}

function PlanSafety() {
  return (
    <p className="notice">
      For adults. Stop if you feel pain or unwell. Check with a healthcare professional before training
      if you have symptoms, health concerns, an injury or are pregnant or recently gave birth.
    </p>
  )
}

// A workout can start with the four essentials. Expanding the setup keeps
// those answers and the selected workout, including rest-day confirmation.
function SetupSheet({
  draft,
  start,
  save,
}: {
  draft: PlanDraft
  start?: Workout
  save: (results: Assessment) => void
}) {
  const { data } = useApp()
  const [assessing, assess] = useState(false)
  const [path, setPath] = useState<Question[]>([start ? 'ability' : 'build'])
  const [timeChosen, chooseTime] = useState(false)
  const title = useRef<HTMLHeadingElement>(null)
  const step = path[path.length - 1]
  const quick = !path.includes('build')
  const following = nextStep(step)
  const last = (quick && step === 'minutes') || following === 'review'
  const validDays = draft.p.days.length > 0 && draft.p.days.length < 7
  const next = (to: Question) => setPath([...path, to])

  function back() {
    // The short path has no day picker to repair an unfinished schedule.
    if (step === 'build' && !validDays) draft.edit({ days: data.profile.days })
    setPath(path.slice(0, -1))
  }

  useLayoutEffect(() => {
    title.current?.focus({ preventScroll: true })
    const dialog = title.current?.closest('dialog')
    if (dialog) dialog.scrollTop = 0
  }, [step])

  function submit(event: FormEvent) {
    event.preventDefault()
    if (last) assess(true)
    else next(following)
  }

  if (assessing)
    return (
      <AssessmentSheet
        player={{ ...data, profile: draft.profile }}
        finish={save}
        cancel={() => assess(false)}
      />
    )
  return (
    <SheetFrame title="Personalize your plan" onBack={path.length > 1 ? back : undefined}>
      <form className={'setup-sheet stage-' + step} onSubmit={submit}>
        <div className="form-body" key={step}>
          <SetupProgress step={step} quick={quick} />
          {step === 'build' ? (
            <ProfileBuild draft={draft} title={title} />
          ) : (
            <>
              <h3 ref={title} tabIndex={-1}>
                {headings[step].join(' ')}
              </h3>
              <div className="questions">
                <SetupQuestion
                  step={step}
                  draft={draft}
                  next={next}
                  timeChosen={timeChosen}
                  chooseTime={chooseTime}
                />
              </div>
            </>
          )}
          {quick && (
            <button type="button" className="link setup-extra" onClick={() => next('build')}>
              All plan settings <ArrowRight size={16} />
            </button>
          )}
          {last && <PlanSafety />}
        </div>
        <div className="sheet-foot">
          <button
            className="primary"
            type="submit"
            data-cue={last ? 'save' : 'page'}
            disabled={(step === 'days' || last) && !validDays}
          >
            {!last ? (
              <>
                Continue <ArrowRight size={18} />
              </>
            ) : start ? (
              <>
                <Play size={17} fill="currentColor" /> Review session
              </>
            ) : (
              <>
                <Check size={19} /> Save plan
              </>
            )}
          </button>
        </div>
      </form>
    </SheetFrame>
  )
}

export function ProfileEditor({ start, reviewing = false }: { start?: Workout; reviewing?: boolean }) {
  const { data, today, update, open, toast } = useApp()
  const [mode, setMode] = useState<'profile' | 'preferences'>('profile')
  const draft = usePlanDraft()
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
  } = draft
  function applyPlan(results?: Assessment) {
    if (!p.days.length || p.days.length > 6) return
    const choice =
      start && changed && start === scheduled(data.profile, today) ? scheduled(profile, today) : start
    const assessed = results ? assessmentPatch({ ...data, profile }, today, results) : {}
    update({ profile, weights, adjustment, hold: data.hold && !reviewing, ...assessed })
    if (choice && !data.active && !data.hold) {
      open({ kind: 'ready', id: choice, restDay: choice === 'flow' && start !== 'flow' })
      return
    }
    open(null)
    toast(data.active ? 'Plan saved for your next session' : 'Training plan updated')
  }
  // Leave the two-page editor available for changing an already saved plan.
  if (!data.profile.configured && !data.active && !data.hold) {
    return <SetupSheet draft={draft} start={start} save={applyPlan} />
  }
  function save(e: FormEvent) {
    e.preventDefault()
    if (mode === 'profile') setMode('preferences')
    else applyPlan()
  }
  return (
    <SheetFrame
      key={mode}
      onBack={mode === 'preferences' ? () => setMode('profile') : undefined}
      title={mode === 'preferences' ? 'Training preferences' : 'Personalize your plan'}
    >
      <form onSubmit={save}>
        <div className="form-body">
          {mode === 'profile' && <ProfileBuild draft={draft} />}
          {mode === 'profile' && (
            <div className="stack">
              <h3>Current ability</h3>
              <Choices
                label="Current ability"
                items={levels}
                value={p.level}
                change={(level) => edit({ level, returning: undefined })}
              />
              <p>
                {p.returning
                  ? 'Returning after a break. Your feedback sets the pace.'
                  : ability[p.level]}
              </p>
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
          )}
          {mode === 'profile' && (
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
          )}
          {mode === 'preferences' && (
            <>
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
                          days: p.days.includes(i)
                            ? p.days.filter((d) => d !== i)
                            : [...p.days, i].sort(),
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
              <PlanSafety />
            </>
          )}
        </div>
        <div className="sheet-foot">
          <button
            className="primary"
            type="submit"
            data-cue={mode === 'profile' ? 'page' : 'save'}
            disabled={mode !== 'profile' && (!p.days.length || p.days.length > 6)}
          >
            {mode === 'profile' ? (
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
      <MediaImage src={character(p.build, p.style, look.letter, true)} alt="" />
      <div>
        <h3>{p.playerName || builds[p.build].name + ' build'}</h3>
        <p>
          {p.returning ? 'Returning' : p.level} · {p.days.length} {p.days.length === 1 ? 'day' : 'days'}{' '}
          a week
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
