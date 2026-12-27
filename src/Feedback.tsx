import { useState } from 'react'
import { preload } from 'react-dom'
import { PlayerArt } from './Awakening'
import { Check, Frown, HeartPulse, Meh, Smile, Timer } from 'lucide-react'
import { moves, workoutName, type Move } from './catalog'
import { clock, pretty } from './dates'
import { adaptation, completedWork, finish, prescription } from './engine'
import { ratings, isHold, type Active, type Rating, type PerformanceEntry } from './model'
import { feedback } from './sound'
import { arenaPortrait, experience, levelAt, nextSessionXP, xpGain } from './experience'
import { performanceText } from './Program'
import { SheetFrame, useApp } from './ui'

export function Feedback({ state }: { state: Active }) {
  const { data, update, today, open, xp } = useApp()
  const [rating, setRating] = useState<Rating>()
  const [difficult, flag] = useState<Move>()
  const [sets, record] = useState<Partial<Record<Move, { reps?: string; load?: string }>>>({})
  const [note, setNote] = useState('')
  const icons = { easy: Smile, right: Meh, hard: Frown, pain: HeartPulse }
  const chosen = rating === 'easy' ? undefined : difficult
  const day = state.finishedOn ?? today
  const next = rating && prescription(data, state, day, rating, chosen)
  const unit = data.profile.unit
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
  const save = () => {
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
    const patch = finish(data, state, today, rating, note, chosen, numbers)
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
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="form-body">
          <div className="feedback-summary" data-build={data.profile.build}>
            <PlayerArt build={data.profile.build} style={data.profile.style} />
            <b>{workoutName(state.plan.id)}</b>
            <span>
              <Timer size={17} />
              {clock(state.elapsed)} {day !== today && ' · ' + pretty(day)}
            </span>
          </div>
          {!completedWork(state) && (
            <p className="notice">
              Partial session · Finish the timed main exercises to count a full workout. Rest breaks are
              optional.
            </p>
          )}
          <div className="stack">
            <h3>How did that feel?</h3>
            <div className="ratings">
              {(Object.keys(ratings) as Rating[]).map((k) => {
                const Icon = icons[k]
                return (
                  <button key={k} type="button" aria-pressed={rating === k} onClick={() => setRating(k)}>
                    <Icon size={21} />
                    {ratings[k]}
                  </button>
                )
              })}
            </div>
          </div>
          {rating && next !== undefined && (
            <p className="notice" role="status">
              {adaptation(data.profile, next, rating)}
            </p>
          )}
          {rating && rating !== 'easy' && (
            <label className="field">
              Which move should we replace?
              <select value={chosen ?? ''} onChange={(e) => flag((e.target.value as Move) || undefined)}>
                <option value="">Keep all moves</option>
                {state.plan.exercises.map((m) => (
                  <option value={m} key={m}>
                    {moves[m][0]}
                  </option>
                ))}
              </select>
              <small>This preference is saved until you restore the move in your plan.</small>
            </label>
          )}
          <details className="limits">
            <summary>
              Record reps and weight <small>Optional</small>
            </summary>
            <div className="stack">
              <p>
                Log one representative set per move. For two dumbbells, enter the weight of one. Include
                reps and weight for dumbbell records.
              </p>
              {state.plan.exercises.map((move) => {
                const prev = data.history
                  .find((l) => l.sets?.some((s) => s.move === move))
                  ?.sets?.find((s) => s.move === move)
                const name = moves[move][0]
                return (
                  <div key={move} className="stack">
                    <b>{name}</b>
                    {prev && <small>Last time · {performanceText(prev)}</small>}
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
