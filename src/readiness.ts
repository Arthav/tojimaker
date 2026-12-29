import { daysBetween } from './dates'
import { eligible } from './experience'
import { isHold, weighted, type Data, type Practice, type Promotion } from './model'
import { skillTree, trialAmount, type Branch, type Skill } from './progression'

// A prompt to try one set, never an automatic judgment of form. Require the
// prescribed work on two distinct days, without combining different variations.
export function readiness(data: Data, today: string, branch: Branch) {
  const current = branch.working
  if (!current || current.limit || current.needsBar || data.hold) return
  const next = branch.nodes[current.level]
  if (!next || next.limit || next.needsBar) return
  const move = current.move
  const minimum = isHold(move) ? 10 : move === 'negative' ? 3 : 10
  const first = current.entries.find((e) => e.promotion) ?? current.entries.at(-1)
  const since = first?.day
  const days = new Set<string>()
  const attempts = data.history
    .filter(
      (log, index) =>
        index < data.history.length - (first?.promotion?.workouts ?? first?.assessment?.workouts ?? 0) &&
        log.day <= today &&
        (!since || log.day >= since) &&
        daysBetween(log.day, today) < 28 &&
        (log.plan.exercises.includes(move) || log.sets?.some((s) => s.move === move)),
    )
    .sort((a, b) => b.day.localeCompare(a.day))
  for (const log of attempts) {
    const slot = log.plan.exercises.indexOf(move)
    const target = log.plan.targets?.[slot]
    // A recent setback must not reveal a challenge earned before it.
    if (
      !target ||
      !eligible(log, today) ||
      log.lighter ||
      log.swapped ||
      log.difficult ||
      log.hardMoves?.includes(move) ||
      (log.rating !== 'easy' && log.rating !== 'right')
    )
      break
    const sets = log.sets!.filter((entry) => entry.move === move)
    const goal = Math.max(minimum, target.reps ?? target.seconds!)
    if (!sets.length || sets.some((s) => (s.reps ?? s.held ?? 0) < goal)) break
    days.add(log.day)
    if (days.size === 2) break
  }
  const retry = data.retryAfter?.[next.move]
  const waiting = !!retry && retry <= today && !Array.from(days).some((day) => day > retry)
  const paused = !!data.active || data.adjustment < 0 || !!data.restDays?.[today]
  const amount = trialAmount(next.move)
  return {
    current,
    next,
    minimum,
    amount,
    days: days.size,
    waiting,
    paused,
    ready: !paused && !waiting && days.size === 2,
  }
}

export function challenges(data: Data, today: string) {
  return skillTree(data, today).flatMap((branch) => {
    const trial = readiness(data, today, branch)
    return trial?.ready ? [trial] : []
  })
}

type Outcome =
  | { result: 'miss' | 'pain' }
  | {
      result: 'pass'
      amount: number
      load?: number
      controlled: boolean
      effort?: Promotion['effort']
      capacity?: number
    }

// The completed set is sufficient unless the player reports extra capacity.
export function promotionCheck(
  data: Data,
  move: Skill,
  amount: number,
  effort: Promotion['effort'],
  capacity = amount,
): Promotion | undefined {
  if (
    !Number.isInteger(amount) ||
    amount < trialAmount(move) ||
    amount > 999 ||
    !Number.isInteger(capacity) ||
    capacity > 999 ||
    (effort === 'more' ? capacity <= amount : capacity !== amount)
  )
    return
  return { workouts: data.history.length, capacity, effort }
}

// Recheck against the live journal on submission, including equipment changes
// from another tab. A failed attempt is never a comfortable practice entry.
export function challengeResult(
  data: Data,
  today: string,
  move: Skill,
  outcome: Outcome,
): Partial<Data> | undefined {
  const trial = challenges(data, today).find((t) => t.next.move === move)
  if (!trial) return
  if (outcome.result !== 'pass') {
    const retryAfter = { ...data.retryAfter, [move]: today }
    return outcome.result === 'pain' ? { retryAfter, hold: true, adjustment: -2 } : { retryAfter }
  }
  const { amount, load, controlled } = outcome
  const promotion = promotionCheck(data, move, amount, outcome.effort ?? 'comfortable', outcome.capacity)
  if (!controlled || !promotion) return
  if (weighted(move) && (!load || load < 0.1 || load > 999 || !Number.isInteger(load * 10))) return
  const entry: Practice = {
    move,
    day: today,
    unit: data.profile.unit,
    challenge: true,
    promotion,
    ...(isHold(move) ? { held: amount } : { reps: amount }),
    ...(weighted(move) ? { load } : {}),
  }
  return { practice: [entry, ...(data.practice ?? [])] }
}

// Endurance is cumulative across completed workouts. It never unlocks a skill.
export function wallEndurance(data: Data, today: string) {
  let reps = 0
  for (const log of data.history) {
    if (!eligible(log, today)) continue
    const wall = log.sets?.filter((s) => s.move === 'wall') ?? []
    if (log.plan.targets) reps += wall.reduce((sum, s) => sum + (s.reps ?? 0), 0)
    else if (log.plan.exercises.includes('wall')) reps += wall[0]?.reps ?? 0
    if (reps >= 50) return 50
  }
  return reps
}
