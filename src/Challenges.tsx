import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ChevronRight, Trophy } from 'lucide-react'
import { moves } from './catalog'
import { challenges, challengeResult, readiness, wallEndurance } from './readiness'
import { Guide } from './Guide'
import { useLevelCheck } from './LevelCheck'
import { isHold, weighted, type Log } from './model'
import type { Branch, Skill } from './progression'
import { feedback } from './sound'
import { revealInSheet, SheetFrame, useApp } from './ui'

type Trial = NonNullable<ReturnType<typeof readiness>>

function ChallengeButton({ trial }: { trial: Trial }) {
  const { open } = useApp()
  return (
    <button
      className="challenge-offer"
      onClick={() => open({ kind: 'challenge', move: trial.next.move })}
    >
      <Trophy size={19} />
      <span>
        <strong>Level {trial.next.level} challenge</strong>
        <small>
          {moves[trial.current.move][0]} → {moves[trial.next.move][0]}
        </small>
      </span>
      <ChevronRight size={18} />
    </button>
  )
}

export function ChallengeOffers({ earned }: { earned?: Log }) {
  const { data, today } = useApp()
  const offers = challenges(data, today).filter(
    (trial) => !earned || earned.plan.exercises.includes(trial.current.move),
  )
  if (!offers.length) return null
  return (
    <section className="challenge-offers" aria-label="Level-up challenges">
      {offers.map((trial) => (
        <ChallengeButton key={trial.next.move} trial={trial} />
      ))}
    </section>
  )
}

export function SkillGoals({ branch, trial }: { branch: Branch; trial?: Trial }) {
  const { data, today } = useApp()
  const wall = branch.name === 'Push-ups' ? wallEndurance(data, today) : 0
  return (
    <>
      {trial?.ready ? (
        <ChallengeButton trial={trial} />
      ) : (
        trial &&
        !trial.paused && (
          <div className="skill-goal">
            <strong>Level {trial.next.level} challenge</strong>
            {trial.waiting ? (
              'Meet your targets on another day to retry.'
            ) : (
              <span>{trial.days} of 2 days</span>
            )}
            <small>
              Meet every {moves[trial.current.move][0].toLowerCase()} target
              {isHold(trial.current.move) ? '' : ' with at least ' + trial.minimum + ' reps per set'}.
              Rate the workout Just right or Too easy.
            </small>
          </div>
        )
      )}
      {(wall > 0 || branch.working?.move === 'wall') && (
        <div className="skill-goal endurance">
          {wall === 50 && <Trophy size={16} />}
          <strong>Wall push-up endurance</strong>
          <span>{wall} / 50 total reps</span>
          <progress aria-label="Wall push-up endurance" max="50" value={wall} />
        </div>
      )}
    </>
  )
}

export function ChallengeSheet({ move }: { move: Skill }) {
  const { data, today, open, update, toast } = useApp()
  const trial = challenges(data, today).find((t) => t.next.move === move)
  const [accepted, accept] = useState(false)
  const [amount, change] = useState('')
  const [load, weigh] = useState('')
  const [controlled, confirm] = useState(false)
  const check = useLevelCheck(move, amount, load, accepted)
  const confirmation = useRef<HTMLLabelElement>(null)
  const readyToConfirm = !!check.entry
  useLayoutEffect(() => {
    if (readyToConfirm) revealInSheet(confirmation.current)
  }, [readyToConfirm])
  const form = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (accepted) form.current?.scrollIntoView({ block: 'start' })
  }, [accepted])
  const close = () => open(null)
  if (!trial)
    return (
      <SheetFrame title="Challenge unavailable">
        <div className="form-body">
          Your training plan or progress changed. Check Skills for your current goals.
        </div>
        <div className="sheet-foot">
          <button className="primary" onClick={close}>
            Close challenge
          </button>
        </div>
      </SheetFrame>
    )
  const hold = isHold(move)
  const metric = hold ? 'Seconds held' : 'Reps completed'
  const goal = trial.amount + (hold ? ' seconds' : trial.amount === 1 ? ' rep' : ' reps')
  function finish(result: 'pass' | 'miss' | 'pain') {
    if (result === 'pass' && !check.entry) return
    const patch = challengeResult(
      data,
      today,
      move,
      result === 'pass'
        ? { result, amount: +amount, load: +load, controlled, ...check.entry?.promotion }
        : { result },
    )
    if (!patch) return
    update(patch)
    if (result === 'pain') {
      open({ kind: 'hold' })
      return
    }
    feedback(result === 'pass' ? 'award' : 'save')
    close()
    toast(
      result === 'pass'
        ? moves[move][0] + ' unlocked for future workouts'
        : 'Level unchanged. Meet your targets on another training day to retry.',
    )
  }
  const missed = !!amount && Number(amount) < trial.amount
  return (
    <Guide
      move={move}
      back={close}
      before={
        <div className="trial-intro">
          <strong>Level-up challenge</strong>
          <span>
            You met your {moves[trial.current.move][0].toLowerCase()} targets on two training days.
          </span>
          <b>Try one set of {goal}.</b>
          <span>Warm up first. Stop if you feel pain or lose control.</span>
        </div>
      }
      footer={
        accepted ? (
          <button
            type="submit"
            form="trial-result"
            className="primary"
            disabled={!amount || (!missed && (!controlled || !check.entry))}
          >
            {missed ? 'Keep current level' : 'Save result'}
          </button>
        ) : (
          <button className="primary" onClick={() => accept(true)}>
            Accept challenge
          </button>
        )
      }
    >
      {accepted ? (
        <form
          id="trial-result"
          ref={form}
          className="stack"
          onSubmit={(e) => {
            e.preventDefault()
            finish(missed ? 'miss' : 'pass')
          }}
        >
          <strong>Target {goal}</strong>
          <div className={weighted(move) ? 'pair' : ''}>
            <label className="field">
              {metric}
              <input
                type="number"
                inputMode="numeric"
                min="0"
                max="999"
                required
                value={amount}
                onChange={(e) => {
                  change(e.target.value)
                  check.reset()
                  confirm(false)
                }}
              />
            </label>
            {weighted(move) && (
              <label className="field">
                Weight ({data.profile.unit})
                <input
                  type="number"
                  inputMode="decimal"
                  min="0.1"
                  max="999"
                  step="0.1"
                  required={!missed}
                  value={load}
                  onChange={(e) => {
                    weigh(e.target.value)
                    check.reset()
                    confirm(false)
                  }}
                />
              </label>
            )}
          </div>
          {check.fields}
          {missed ? (
            <p>Keep training at your current level. You can try again after another successful day.</p>
          ) : (
            <label className="switch" ref={confirmation}>
              <input type="checkbox" checked={controlled} onChange={(e) => confirm(e.target.checked)} />I
              finished with control and without pain.
            </label>
          )}
          <button type="button" className="secondary" onClick={() => finish('miss')}>
            Not ready yet
          </button>
          <button type="button" className="link" onClick={() => finish('pain')}>
            I felt pain
          </button>
        </form>
      ) : (
        <button className="secondary" onClick={close}>
          Maybe later
        </button>
      )}
    </Guide>
  )
}
