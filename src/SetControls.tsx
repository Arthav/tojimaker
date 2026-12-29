import { useState } from 'react'
import { Minus, Plus } from 'lucide-react'
import { perSide, weighted, type Active } from './model'
import { lastSet, loadText, logSet, repText } from './strength'
import type { Stage } from './engine'
import { useApp } from './ui'

export function SetControls({
  state,
  stages,
  save,
}: {
  state: Active
  stages: Stage[]
  save: (a: Active) => void
}) {
  const { data, today } = useApp()
  const stage = stages[state.index]
  const slot = stage.slot!
  const move = state.plan.exercises[slot]
  const target = state.plan.targets![slot]
  const previous = lastSet(move, stage.set!, data.history, today)
  const latest = state.entries?.findLast((entry) => entry.move === move)
  const [reps, changeReps] = useState(String(stage.reps))
  const [load, changeLoad] = useState(String(latest?.load ?? target.load ?? ''))
  const below = Number.isInteger(+reps) && +reps > 0 && +reps < stage.reps!
  const suggestion =
    target.reason === 'load'
      ? 'Heavier if comfortable'
      : target.reason === 'add'
        ? 'New goal'
        : target.reason === 'ease'
          ? weighted(move)
            ? 'Choose a lighter weight'
            : 'Easier target'
          : target.reason === 'return'
            ? 'Ease back in'
            : target.reason === 'repeat'
              ? 'Repeat target'
              : ''
  return (
    <form
      id="set-log"
      className="set-log"
      onSubmit={(e) => {
        e.preventDefault()
        save(logSet(state, stages, Number(reps), Number(load)))
      }}
    >
      <div className="set-inputs">
        <div>
          <div className="set-label">
            <label htmlFor="reps">{perSide(move) ? 'Reps per side' : 'Reps completed'}</label>
            {state.plan.layout?.format === 'circuit' && (
              <span>
                Set {stage.set} of {target.sets}
              </span>
            )}
          </div>
          <div className="stepper">
            <button
              type="button"
              aria-label="One fewer rep"
              onClick={() => changeReps(String(Math.max(1, Math.floor(Number(reps)) - 1)))}
            >
              <Minus size={18} />
            </button>
            <input
              type="number"
              inputMode="numeric"
              id="reps"
              aria-label={perSide(move) ? 'Reps per side completed' : 'Reps completed'}
              min={1}
              max={999}
              step={1}
              required
              value={reps}
              onFocus={(e) => e.target.select()}
              onChange={(e) => changeReps(e.target.value)}
            />
            <button
              type="button"
              aria-label="One more rep"
              onClick={() => changeReps(String(Math.min(999, Math.floor(Number(reps)) + 1)))}
            >
              <Plus size={18} />
            </button>
          </div>
        </div>
        {weighted(move) && (
          <label>
            Weight ({target.unit}
            {move === 'goblet' ? '' : ' each'})
            <input
              type="number"
              inputMode="decimal"
              required
              aria-label={'Weight in ' + target.unit + (move === 'goblet' ? '' : ' each')}
              step={0.1}
              min={0.1}
              max={999}
              placeholder="Enter"
              value={load}
              onFocus={(e) => e.target.select()}
              onChange={(e) => changeLoad(e.target.value)}
            />
          </label>
        )}
      </div>
      <small className="set-hint" aria-live="polite">
        {below ? (
          <span>
            {reps} of {stage.reps} {perSide(move) ? 'per side' : 'reps'}. Log what you completed.
          </span>
        ) : (
          <>
            {latest?.reps && (
              <span>
                Set {latest.set} today was {repText(move, latest.reps)}
              </span>
            )}
            {previous?.reps && (
              <span>
                Last time {repText(move, previous.reps)}
                {previous.load ? ' at ' + loadText(move, previous.load, previous.unit) : ''}
              </span>
            )}
            {!latest && (
              <span>
                {suggestion ||
                  (!previous &&
                    (weighted(move)
                      ? 'Start light. Leave a couple of reps in reserve.'
                      : 'Stop with a couple of good reps left.'))}
              </span>
            )}
          </>
        )}
      </small>
    </form>
  )
}
