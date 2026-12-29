import { useLayoutEffect, useRef, useState } from 'react'
import { pretty } from './dates'
import { isHold, weighted, type Practice, type Promotion } from './model'
import { trialAmount, type Skill } from './progression'
import { promotionCheck } from './readiness'
import { revealInSheet, useApp } from './ui'
import { scheduledDose } from './volume'

const choices = { limit: 'At my limit', comfortable: 'Comfortable', more: 'Could do more' }
type Effort = Promotion['effort']

// Preview a temporary practice entry using the same calendar and plan as Home.
// The estimate never replaces the actual result in records or training volume.
export function useLevelCheck(move: Skill, amount: string, load: string, enabled: boolean) {
  const { data, today } = useApp()
  const [effort, select] = useState<Effort>()
  const [estimate, change] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const hold = isHold(move)
  const ready =
    enabled &&
    Number.isInteger(+amount) &&
    +amount >= trialAmount(move) &&
    +amount <= 999 &&
    (!weighted(move) || (+load >= 0.1 && +load <= 999 && Number.isInteger(+load * 10)))
  const promotion =
    ready && effort
      ? promotionCheck(data, move, +amount, effort, effort === 'more' ? +estimate : +amount)
      : undefined
  const entry: Practice | undefined = promotion
    ? {
        move,
        day: today,
        unit: data.profile.unit,
        promotion,
        ...(hold ? { held: +amount } : { reps: +amount }),
        ...(weighted(move) ? { load: +load } : {}),
      }
    : undefined
  const preview =
    entry && scheduledDose({ ...data, practice: [entry, ...(data.practice ?? [])] }, today, move)
  useLayoutEffect(() => {
    if (effort) revealInSheet(panel.current)
  }, [effort, !!preview])
  function reset() {
    select(undefined)
    change('')
  }
  const unit = hold ? 'seconds' : 'reps'
  const fields = ready && (
    <div className="level-check" ref={panel}>
      <b>How did this set feel?</b>
      <div role="group" aria-label="Set effort">
        {(Object.keys(choices) as Effort[]).map((key) => (
          <button
            type="button"
            key={key}
            aria-pressed={effort === key}
            disabled={key === 'more' && +amount === 999}
            onClick={() => select(key)}
          >
            {choices[key]}
          </button>
        ))}
      </div>
      {effort === 'more' && (
        <label className="field">
          Comfortable {unit} in one set{weighted(move) ? ' at ' + load + ' ' + data.profile.unit : ''}
          <input
            type="number"
            required
            min={+amount + 1}
            max={999}
            step="1"
            inputMode="numeric"
            value={estimate}
            onChange={(e) => change(e.target.value)}
          />
          <small>
            {estimate && !promotion
              ? 'Enter a whole number from ' + (+amount + 1) + ' to 999.'
              : 'Estimate the total, including what you just did. No extra set needed.'}
          </small>
        </label>
      )}
      <div aria-live="polite">
        {preview && (
          <div className="level-preview">
            <span>First target on {pretty(preview.day)}</span>
            <strong>{preview.text}</strong>
          </div>
        )}
        {entry && !preview && <small>Your next workout with this exercise will use this result.</small>}
      </div>
    </div>
  )
  return { entry, fields, reset }
}
