import { useLayoutEffect, useMemo, useRef, useState } from 'react'
import { preload } from 'react-dom'
import { PlayerArt } from './Awakening'
import { Check, ChevronDown, Frown, HeartPulse, Meh, Pencil, Smile, Timer } from 'lucide-react'
import { moves, workoutName, type Move } from './catalog'
import { clock, pretty } from './dates'
import { adaptation, completedWork, finish, planForDay, prescription } from './engine'
import {
  setCount,
  intervalTime,
  ratings,
  isHold,
  perSide,
  type Active,
  type Rating,
  type PerformanceEntry,
} from './model'
import { feedback } from './sound'
import { arenaPortrait, experience, levelAt, nextSessionXP, xpGain } from './experience'
import { performanceText } from './Program'
import { targetText } from './strength'
import { nextSets, shortHoldCount, targetReason } from './setReview'
import { revealInSheet, SheetFrame, useApp } from './ui'

function ReviewEntry({ entry, index }: { entry: PerformanceEntry; index: number }) {
  const [edit, setEdit] = useState(false)
  const name = moves[entry.move][0]
  const label = name + ', Set ' + entry.set
  if (!entry.reps)
    return (
      <p>
        {name}, {performanceText(entry)}
      </p>
    )
  if (!edit)
    return (
      <button
        type="button"
        className="set-review"
        aria-label={'Edit ' + name + ', ' + performanceText(entry)}
        onClick={() => setEdit(true)}
      >
        <span>
          {name}, {performanceText(entry)}
        </span>
        <Pencil size={15} />
      </button>
    )
  return (
    <div className="stack tight">
      <b>{label}</b>
      <div className="pair">
        <label className="field">
          {perSide(entry.move) ? 'Reps per side' : 'Reps'}
          <input
            name={'reps-' + index}
            type="number"
            inputMode="numeric"
            step={1}
            min={1}
            max={999}
            required
            defaultValue={entry.reps}
          />
        </label>
        {entry.load && (
          <label className="field">
            Weight ({entry.unit}
            {entry.move === 'goblet' ? '' : ' each'})
            <input
              name={'load-' + index}
              type="number"
              inputMode="decimal"
              step={0.1}
              min={0.1}
              max={999}
              required
              defaultValue={entry.load}
            />
          </label>
        )}
      </div>
    </div>
  )
}

function correctedSets(state: Active, form: FormData) {
  return state.entries?.map((entry, i) =>
    form.has('reps-' + i)
      ? {
          ...entry,
          reps: Number(form.get('reps-' + i)),
          load: entry.load ? Number(form.get('load-' + i)) : undefined,
        }
      : entry,
  )
}

export function Feedback({ state }: { state: Active }) {
  const { data, update, today, open, xp } = useApp()
  const [rating, setRating] = useState<Rating>()
  const [difficult, flag] = useState<Move>()
  const [hardMoves, setHardMoves] = useState<Move[]>([])
  const [reviewed, review] = useState(state.entries)
  const formRef = useRef<HTMLFormElement>(null)
  const shortHolds = shortHoldCount(state.entries)
  const [sets, record] = useState<Partial<Record<Move, { reps?: string; load?: string }>>>({})
  const [note, setNote] = useState('')
  const icons = { easy: Smile, right: Meh, hard: Frown, pain: HeartPulse }
  const chosen = rating === 'easy' ? undefined : difficult
  const strength = !!state.plan.targets
  const day = state.finishedOn ?? today
  const next = rating && prescription(data, state, day, rating, chosen)
  const unit = data.profile.unit
  const adjustable = state.plan.exercises.filter((move) =>
    reviewed?.some((entry) => entry.move === move && (entry.reps || entry.held || entry.timed)),
  )
  // Preview the same journal entry that Save will create, including corrections.
  const changes = useMemo(() => {
    if (
      !strength &&
      rating &&
      (rating === 'right' || rating === 'easy') &&
      state.intervals &&
      !state.lighter &&
      !state.swaps?.length &&
      !chosen &&
      completedWork(state)
    ) {
      const draft = finish(data, state, today, rating, '')
      const plan = planForDay({ ...data, ...draft }, state.plan.id, today)
      return state.plan.exercises.flatMap((move, i) => {
        const prior = intervalTime(state.plan, i)
        const slot = plan.exercises.indexOf(move)
        const spans = state.intervals!.filter((s) => s.move === move)
        if (slot < 0 || spans.length !== state.plan.rounds || spans.some((s) => s.seconds <= prior))
          return []
        const seconds = intervalTime(plan, slot)
        if (seconds <= prior) return []
        return [
          {
            move,
            text: plan.rounds + ' × ' + seconds + 's',
            reason: 'You beat the ' + prior + 's timer in every round.',
          },
        ]
      })
    }
    if (
      !rating ||
      rating === 'pain' ||
      !strength ||
      !reviewed ||
      state.lighter ||
      state.swaps?.length ||
      chosen
    )
      return []
    const draft = finish(
      data,
      { ...state, entries: reviewed },
      today,
      rating,
      '',
      undefined,
      undefined,
      hardMoves,
    )
    const log = draft.history![0]
    return Array.from(nextSets({ ...data, ...draft }, log, today)).flatMap(([move, { target }]) => {
      const reason = targetReason(log, move, target)
      const prior = state.plan.targets?.[state.plan.exercises.indexOf(move)]
      if (
        !reason ||
        !prior ||
        (!hardMoves.includes(move) &&
          !reviewed.some(
            (s) => s.move === move && (s.reps ?? s.held ?? s.timed) !== (prior.reps ?? prior.seconds!),
          ))
      )
        return []
      return [{ move, text: targetText(move, target), reason }]
    })
  }, [data, state, strength, today, rating, reviewed, chosen, hardMoves])
  useLayoutEffect(() => {
    if (!rating) return
    const content = formRef.current?.querySelector<HTMLElement>(
      hardMoves.length ? '.set-adjustments' : '.set-adjustments, .effort-choice[open]',
    )
    if (content) revealInSheet(content)
  }, [rating, hardMoves])
  // Prepare the artwork while the player rates the session. Credit still depends on the saved log.
  if (completedWork(state) && !data.hold && !rating) {
    const potential = levelAt(xp.xp + nextSessionXP(xp.days))
    if (potential.level > xp.level) preload('/art/victory.webp', { as: 'image' })
    if (potential.rank !== xp.rank) {
      preload(arenaPortrait(data.profile.build, data.profile.style, potential.rank.letter), {
        as: 'image',
      })
    }
  }
  const save = (form: FormData) => {
    if (!rating) return
    const numbers: PerformanceEntry[] = []
    for (const move of state.plan.exercises) {
      const entry = sets[move]
      if (entry && (entry.reps || entry.load))
        numbers.push({
          move,
          unit,
          reps: entry.reps && !isHold(move) ? +entry.reps : undefined,
          held: entry.reps && isHold(move) ? +entry.reps : undefined,
          load: entry.load ? +entry.load : undefined,
        })
    }
    const entries = correctedSets(state, form)
    const patch = finish(data, { ...state, entries }, today, rating, note, chosen, numbers, hardMoves)
    const gain =
      patch.history?.[0].complete && !patch.hold
        ? xpGain(xp.xp, experience({ history: patch.history, walks: data.walks }, today).xp)
        : undefined
    if (gain) feedback(gain.event === 'workout' ? 'award' : 'ascend')
    update(patch)
    open({ kind: 'summary', gain })
  }
  return (
    <SheetFrame title="Session feedback">
      <form
        ref={formRef}
        onSubmit={(e) => {
          e.preventDefault()
          save(new FormData(e.currentTarget))
        }}
      >
        <div className="form-body">
          <div className="feedback-summary" data-build={data.profile.build}>
            <PlayerArt build={data.profile.build} style={data.profile.style} />
            <b>{workoutName(state.plan.id)}</b>
            <span>
              <Timer size={17} />
              {strength
                ? (state.entries?.length ?? 0) - shortHolds + '/' + setCount(state.plan) + ' sets in '
                : ''}
              {clock(state.elapsed)} {day !== today && 'on ' + pretty(day)}
            </span>
          </div>
          {!completedWork(state) && (
            <p className="notice">
              Partial session.{' '}
              {shortHolds
                ? 'Short holds are saved. Finish every timer and log every set for workout credit.'
                : strength
                  ? 'Log every set and finish timed moves for workout credit.'
                  : 'Finish the timed main exercises to count a full workout. Rest breaks are optional.'}
            </p>
          )}
          <div className="stack">
            <h3>How did that feel?</h3>
            <div className="ratings">
              {(Object.keys(ratings) as Rating[]).map((k) => {
                const Icon = icons[k]
                return (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={rating === k}
                    onClick={() => {
                      if (rating !== k) setHardMoves([])
                      setRating(k)
                    }}
                  >
                    <Icon size={21} />
                    {ratings[k]}
                  </button>
                )
              })}
            </div>
          </div>
          {rating && next !== undefined && !changes.length && (!strength || rating === 'pain') && (
            <p className="notice" role="status">
              {adaptation(data.profile, next, rating)}
            </p>
          )}
          {strength &&
            rating &&
            rating !== 'pain' &&
            !state.swaps?.length &&
            !state.lighter &&
            adjustable.length > 0 && (
              <details
                key={rating}
                className="limits effort-choice"
                open={rating === 'hard'}
                onToggle={(event) => {
                  if (event.currentTarget.open) revealInSheet(event.currentTarget)
                }}
              >
                <summary>
                  {rating === 'hard' ? 'What felt too hard?' : 'Adjust individual exercises'}
                  <small>
                    {hardMoves.length
                      ? hardMoves.length + ' selected'
                      : rating === 'hard'
                        ? 'All'
                        : 'Optional'}
                  </small>
                  <ChevronDown size={16} />
                </summary>
                {rating !== 'hard' && <p>Select any exercises that need an easier target.</p>}
                <div className="effort-options" role="group" aria-label="Exercises to ease">
                  {rating === 'hard' && (
                    <button
                      type="button"
                      aria-pressed={!hardMoves.length}
                      onClick={() => setHardMoves([])}
                    >
                      {!hardMoves.length && <Check size={15} />}Whole workout
                    </button>
                  )}
                  {adjustable.map((move) => (
                    <button
                      type="button"
                      key={move}
                      aria-pressed={hardMoves.includes(move)}
                      onClick={() =>
                        setHardMoves(
                          hardMoves.includes(move)
                            ? hardMoves.filter((m) => m !== move)
                            : [...hardMoves, move],
                        )
                      }
                    >
                      {hardMoves.includes(move) && <Check size={15} />}
                      {moves[move][0]}
                    </button>
                  ))}
                </div>
              </details>
            )}
          {changes.length > 0 && (
            <section className="set-adjustments" aria-label="Next targets" aria-live="polite">
              <h3>Next targets</h3>
              {changes.map(({ move, text, reason }) => (
                <div key={move}>
                  <b>{moves[move][0]}</b>
                  <strong>{text}</strong>
                  <p>{reason}</p>
                </div>
              ))}
            </section>
          )}
          {strength ? (
            !!state.entries?.length && (
              <details
                className="limits"
                onInput={(event) => {
                  const form = event.currentTarget.closest('form')!
                  review(
                    event.currentTarget.querySelector(':invalid')
                      ? undefined
                      : correctedSets(state, new FormData(form)),
                  )
                }}
                onInvalid={(e) => {
                  e.currentTarget.open = true
                }}
              >
                <summary>
                  Review sets <small>{state.entries.length} logged</small>
                </summary>
                {state.entries.map((entry, i) => (
                  <ReviewEntry key={i} entry={entry} index={i} />
                ))}
              </details>
            )
          ) : (
            <details className="limits">
              <summary>
                Record reps and weight <small>Optional</small>
              </summary>
              <div className="stack">
                <p>
                  Log one representative set per move. For two dumbbells, enter the weight of one.
                  Include reps and weight for dumbbell records.
                </p>
                {state.plan.exercises.map((move) => {
                  const prev = data.history
                    .find((l) => l.sets?.some((s) => s.move === move))
                    ?.sets?.find((s) => s.move === move)
                  const name = moves[move][0]
                  return (
                    <div key={move} className="stack">
                      <b>{name}</b>
                      {prev && <small>Last time {performanceText(prev)}</small>}
                      <div className="pair">
                        {(['reps', 'load'] as const)
                          .filter((key) => key !== 'load' || !isHold(move))
                          .map((key) => (
                            <label className="field" key={key}>
                              {isHold(move)
                                ? 'Seconds held'
                                : key === 'reps'
                                  ? 'Reps'
                                  : 'Weight (' + unit + ')'}
                              <input
                                aria-label={name + ' ' + (isHold(move) ? 'seconds held' : key)}
                                value={sets[move]?.[key] ?? ''}
                                type="number"
                                inputMode={key === 'reps' ? 'numeric' : 'decimal'}
                                min={key === 'reps' ? 1 : 0.1}
                                max={isHold(move) ? state.plan.work : 999}
                                step={key === 'reps' ? 1 : 0.1}
                                onChange={(e) =>
                                  record({ ...sets, [move]: { ...sets[move], [key]: e.target.value } })
                                }
                              />
                            </label>
                          ))}
                      </div>
                    </div>
                  )
                })}
              </div>
            </details>
          )}
          {rating && rating !== 'easy' && (
            <label className="field">
              Replace a move in future workouts?
              <select value={chosen ?? ''} onChange={(e) => flag((e.target.value as Move) || undefined)}>
                <option value="">Keep all moves</option>
                {state.plan.exercises.map((m) => (
                  <option value={m} key={m}>
                    {moves[m][0]}
                  </option>
                ))}
              </select>
              {chosen && (
                <small>This preference is saved until you restore the move in your plan.</small>
              )}
            </label>
          )}
          <label className="field">
            Session notes <small>Optional</small>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              maxLength={500}
              placeholder="What felt different today?"
            />
          </label>
        </div>
        <div className="sheet-foot">
          <button className="primary" type="submit" disabled={!rating}>
            <Check size={19} />
            Save feedback
          </button>
        </div>
      </form>
    </SheetFrame>
  )
}
