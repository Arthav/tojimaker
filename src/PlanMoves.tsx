import { Play } from 'lucide-react'
import { moves, type Move } from './catalog'
import { clock } from './dates'
import { MediaImage } from './MediaImage'
import { type Plan } from './model'
import { cooldownStages, warmupStages, type Guidance } from './routine'
import { mixedRounds, previewText } from './strength'
import { actualSets, targetReason } from './setReview'
import { revealInSheet, useApp } from './ui'

export function PlanMoves({ plan, watch }: { plan: Plan; watch: (m: Move) => void }) {
  const { data, today } = useApp()
  const reasons = plan.exercises.flatMap((move, i) => {
    const target = plan.targets?.[i]
    if (!target || target.reason === 'start') return []
    const log = data.history.find(
      (entry) => entry.day <= today && entry.plan.targets && entry.plan.exercises.includes(move),
    )
    const reason = log && targetReason(log, move, target)
    return log && reason ? [{ move, reason, actual: actualSets(log, move) }] : []
  })
  const rows = (move: Move, amount: string, key: string) => (
    <button className="drill" key={key} onClick={() => watch(move)}>
      <MediaImage thumbnail src={'/demos/' + move + '.webp'} alt="" />
      <span>{moves[move][0]}</span>
      <small>{amount}</small>
      <Play size={14} />
    </button>
  )
  const guide = (stages: Guidance[]) =>
    stages
      .filter((s) => s.side !== 2)
      .map(({ move, seconds, side }, i) =>
        rows(
          move,
          (seconds >= 60 ? clock(seconds) : seconds + 's') + (side ? ' each side' : ''),
          move + i,
        ),
      )
  const circuit = plan.layout?.format === 'circuit'
  return (
    <div className="practice-list strength-preview">
      <details className="limits">
        <summary>
          Warm-up <small>6 min</small>
        </summary>
        {guide(warmupStages(plan))}
      </details>
      {circuit && plan.rounds > 1 && (
        <div className="round-header">{mixedRounds(plan) ? 'Sets per exercise' : 'Each round'}</div>
      )}
      {plan.exercises.map((move, i) => rows(move, previewText(plan, i), move + i))}
      {reasons.length > 0 && (
        <details
          className="limits target-history"
          onToggle={(e) => {
            if (e.currentTarget.open) revealInSheet(e.currentTarget)
          }}
        >
          <summary>Why these targets?</summary>
          {reasons.map(({ move, reason, actual }) => (
            <div key={move}>
              <b>{moves[move][0]}</b>
              <span>Last time {actual}</span>
              <p>{reason}</p>
            </div>
          ))}
        </details>
      )}
      <details className="limits">
        <summary>
          Cooldown <small>4 min</small>
        </summary>
        {guide(cooldownStages(plan))}
      </details>
    </div>
  )
}
