import { Play } from 'lucide-react'
import { moves, type Move } from './catalog'
import { clock } from './dates'
import { MediaImage } from './MediaImage'
import { type Plan } from './model'
import { cooldownStages, warmupStages, type Guidance } from './routine'
import { previewText } from './strength'

export function PlanMoves({ plan, watch }: { plan: Plan; watch: (m: Move) => void }) {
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
      {circuit && plan.rounds > 1 && <div className="round-header">Each round</div>}
      {plan.exercises.map((move, i) => rows(move, previewText(plan, i), move + i))}
      <details className="limits">
        <summary>
          Cooldown <small>4 min</small>
        </summary>
        {guide(cooldownStages(plan))}
      </details>
    </div>
  )
}
