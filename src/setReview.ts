import type { Move, Workout } from './catalog'
import { shift } from './dates'
import { planForDay, scheduledFor } from './engine'
import {
  isHold,
  perSide,
  type Data,
  type Log,
  type PerformanceEntry,
  type Plan,
  type Target,
} from './model'
import { repText } from './strength'

// A shortened timer informs the next target without counting as a full hold.
export function shortHoldCount(entries: PerformanceEntry[] = []) {
  return entries.filter((e) => e.held && e.plannedSeconds && e.held < e.plannedSeconds).length
}

// A move may next appear in a different routine with a different set budget.
// Look through four weeks of the saved rotation, without creating workout logs.
export function nextSets(data: Data, log: Log, today: string) {
  const result = new Map<Move, { target: Target; date?: string }>()
  if (data.hold || !log.plan.targets || log.swapped || log.lighter || log.difficult) return result
  const remaining = new Set(log.sets?.map((s) => s.move))
  const seen = new Set<Workout>()
  function include(plan: Plan, date?: string) {
    plan.targets?.forEach((target, i) => {
      const move = plan.exercises[i]
      if (remaining.delete(move)) result.set(move, { target, date })
    })
  }
  const start = log.day < today && !data.history.some((l) => l.day === today && l.complete) ? 0 : 1
  for (let offset = start; offset <= 28 && remaining.size; offset++) {
    const date = shift(today, offset)
    const id = scheduledFor(data, date)
    if (seen.has(id) || id === 'flow') continue
    seen.add(id)
    include(planForDay(data, id, date), date)
  }
  if (remaining.size) include(planForDay(data, log.plan.id, today))
  return result
}

export function actualSets(log: Log, move: Move) {
  const sets = log.sets?.filter((e) => e.move === move) ?? []
  const amounts = sets.map((e) => e.reps ?? e.held ?? e.timed)
  if (!amounts.length || amounts.some((n) => !n)) return ''
  const unit = !sets[0].reps ? ' seconds' : perSide(move) ? ' per side' : ' reps'
  return amounts.length === 1 && sets[0].reps ? repText(move, amounts[0]!) : amounts.join(' / ') + unit
}

// Explain only evidence from the matching exercise. Don't attribute a
// reassessment, swap or return from a break to a stale set.
export function targetReason(log: Log, move: Move, next: Target) {
  if (log.swapped || log.lighter || log.difficult || next.reason === 'start' || next.reason === 'return')
    return
  const prior = log.plan.targets?.[log.plan.exercises.indexOf(move)]
  if (!prior) return
  const goal = prior.reps ?? prior.seconds!
  const target = next.reps ?? next.seconds!
  const sets = log.sets?.filter((s) => s.move === move && (s.reps || s.held || s.timed)) ?? []
  const result = (s: PerformanceEntry) => s.reps ?? s.held ?? s.timed!
  const lowest = sets.reduce<(typeof sets)[number] | undefined>(
    (low, s) => (!low || result(s) < result(low) ? s : low),
    undefined,
  )
  if (!lowest) return
  const amount = result(lowest)
  const unit = prior.seconds ? ' seconds' : perSide(move) ? ' per side' : ' reps'
  if (amount < goal) {
    const fact = 'Set ' + lowest.set + ' reached ' + amount + ' of ' + goal + unit + '.'
    if (target < goal) return fact
    if (goal === 10 && isHold(move)) return fact + ' You’re at the shortest timer.'
    return fact + ' Try the same goal again.'
  }
  if (log.hardMoves?.includes(move)) return 'You marked this exercise too hard.'
  if (next.reason === 'add' && amount > goal && target > goal)
    return 'You reached at least ' + amount + unit + ' on every set. Your goal was ' + goal + '.'
  if (log.complete && next.sets > prior.sets && target === goal)
    return 'You met every set. The extra set keeps the same target.'
  if (next.reason === 'add' && target > goal) return 'You met the goal on every set.'
}
