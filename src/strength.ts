import { setOrder } from './routine'
import type { Move } from './catalog'
import type { Stage } from './engine'
import { daysBetween } from './dates'
import {
  formatWeight,
  hasSetEvidence,
  isHold,
  isTimed,
  kg,
  perSide,
  setCount,
  weighted,
  type Active,
  type Log,
  type PerformanceEntry,
  type Plan,
  type Profile,
  type Target,
  type Unit,
} from './model'

const budgets = { 15: 5, 20: 8, 25: 10, 30: 12 }
export const setRest = 90
const transition = 30

export function planText(plan: Plan) {
  if (plan.layout?.format === 'mobility') return 'Guided mobility'
  if (plan.layout?.format === 'circuit') {
    const rounds = plan.rounds + (plan.rounds === 1 ? ' round' : ' rounds')
    return plan.targets
      ? 'Circuit · ' + rounds + ' · ' + plan.exercises.length + ' moves'
      : 'Circuit · ' + rounds + ' · ' + plan.work + 's work / ' + (60 - plan.work) + 's rest'
  }
  if (plan.targets)
    return (
      (plan.layout ? 'Straight sets' : setCount(plan) + ' sets') +
      ' · ' +
      (plan.targets.some((t) => t.sets > 1)
        ? setRest + 's between sets'
        : transition + 's between moves')
    )
  return (
    plan.rounds +
    (plan.rounds === 1 ? ' round' : ' rounds') +
    ' · ' +
    plan.work +
    's work / ' +
    (60 - plan.work) +
    's rest'
  )
}
export function repText(move: Move, n: number) {
  return n + (perSide(move) ? ' per side' : n === 1 ? ' rep' : ' reps')
}
export function loadText(move: Move, n: number, unit: Unit) {
  return n + ' ' + unit + (move === 'goblet' ? '' : ' each')
}
export function targetText(move: Move, t: Target) {
  return t.sets + ' × ' + setText(move, t)
}
// Circuit previews show a single pass. The heading already counts the rounds.
export function previewText(plan: Plan, slot: number) {
  const target = plan.targets?.[slot]
  if (!target) return plan.work + 's'
  const move = plan.exercises[slot]
  return plan.layout?.format === 'circuit' ? setText(move, target) : targetText(move, target)
}
export function setText(move: Move, t: Target) {
  return (
    (t.seconds ? t.seconds + 's' : repText(move, t.reps!)) +
    (t.load ? ' · ' + loadText(move, t.load, t.unit) : '')
  )
}

// Strength plans use the same movement limits as circuits. Spend spare sets on lifts first.
export function targetsFor(plan: Plan, p: Profile, history: Log[], today: string, lighter: boolean) {
  if (plan.layout?.format === 'circuit')
    return plan.exercises.map((move) => targetFor(move, plan.rounds, p, history, today, lighter))
  const order = plan.exercises
    .map((_, i) => i)
    .sort((a, b) => Number(isTimed(plan.exercises[a])) - Number(isTimed(plan.exercises[b])))
  const counts = order.map(() => 1)
  for (let i = 0; i < budgets[p.minutes] - order.length; i++) counts[order[i % order.length]]++
  return plan.exercises.map((move, i) => targetFor(move, counts[i], p, history, today, lighter))
}

function recent(move: Move, history: Log[], today: string) {
  // Keep the most recent attempt, even if partial. Do not silently promote an older success.
  return history
    .filter(
      (log) =>
        log.day <= today &&
        log.plan.targets &&
        (log.plan.exercises.includes(move) || log.sets?.some((s) => s.move === move)),
    )
    .sort((a, b) => b.day.localeCompare(a.day))
}
export function lastSet(move: Move, ordinal: number, history: Log[], today: string) {
  return recent(move, history, today)[0]?.sets?.find((s) => s.move === move && s.set === ordinal)
}
function usable(log: Log) {
  return (
    log.complete &&
    !log.lighter &&
    !log.swapped &&
    !log.difficult &&
    (log.rating === 'easy' || log.rating === 'right') &&
    hasSetEvidence(log.plan, log.sets)
  )
}
function converted(entry: PerformanceEntry, unit: Unit) {
  if (!entry.load) return
  const value = formatWeight(kg(entry.load, entry.unit), unit)
  return value > 0 && value <= 999 ? value : undefined
}
function commonLoad(sets: PerformanceEntry[], unit: Unit) {
  const loads = sets.map((s) => converted(s, unit))
  return loads.every((n) => n === loads[0]) ? loads[0] : undefined
}

// Double progression is an app heuristic. Each movement earns its own next target.
// A second comfortable day at the ceiling earns a small, editable weight suggestion.
export function targetFor(
  move: Move,
  sets: number,
  p: Profile,
  history: Log[],
  today: string,
  lighter = false,
): Target {
  const { unit } = p
  const timed = isTimed(move)
  const reps = perSide(move) ? 5 : 8
  const start: Target = { sets, unit, reason: 'start', ...(timed ? { seconds: 25 } : { reps }) }
  const easy: Target = { sets, unit, reason: 'ease', ...(timed ? { seconds: 20 } : { reps: reps - 2 }) }
  const attempts = recent(move, history, today)
  const last = attempts[0]
  if (!last) return lighter || p.returning ? easy : start
  // Even a return after a break must respect a previously lower capacity.
  const measured = attempts.find((log) => log.sets?.some((s) => s.move === move))
  for (const log of [last, measured]) {
    if (!log) continue
    const t = log.plan.targets?.[log.plan.exercises.indexOf(move)]
    if (easy.seconds) easy.seconds = Math.min(easy.seconds, t?.seconds ?? 45)
    if (easy.reps) {
      const done = log.sets?.filter((s) => s.move === move && s.reps).map((s) => s.reps!) ?? []
      easy.reps = Math.min(easy.reps, t?.reps ?? 20, ...done)
    }
  }
  if (lighter) return easy
  if (daysBetween(last.day, today) > 28 || last.rating === 'pain') return { ...easy, reason: 'return' }
  const slot = last.plan.exercises.indexOf(move)
  const prior = last.plan.targets![slot]
  if (!prior || last.swapped || last.difficult === move) return easy
  const entries = last.sets?.filter((s) => s.slot === slot && s.move === move) ?? []
  const comparable = usable(last)
  const ready = comparable && prior.sets >= sets
  if (timed) {
    const seconds = prior.seconds ?? 25
    if (last.rating === 'hard' || !last.complete) return { ...easy, seconds: Math.max(10, seconds - 5) }
    if (isHold(move) && ready && last.rating === 'easy' && seconds < 45)
      return { ...start, seconds: Math.min(45, seconds + 5), reason: 'add' }
    return { ...start, seconds, reason: 'repeat' }
  }
  const weight = weighted(move)
  // An isolated heavy set from a partial day is not a working weight for the whole exercise.
  const load = weight && comparable ? commonLoad(entries, unit) : undefined
  const ceiling = perSide(move) ? 8 : 12
  const target = Math.min(prior.reps ?? reps, ceiling)
  const lowest = entries.length ? Math.min(...entries.map((s) => s.reps ?? 0)) : 0
  const repeat: Target = { sets, unit, load, reps: target, reason: 'repeat' }
  if (!lowest) return easy
  if (last.rating === 'hard' || lowest < target - 1)
    return { ...easy, reps: Math.max(1, Math.min(lowest, target - 1)) }
  if (!ready || lowest < target || (weight && !load)) return repeat
  const before = attempts.find((log) => log.day < last.day)
  const previous = before?.sets?.filter((s) => s.move === move) ?? []
  if (
    load &&
    lowest >= ceiling &&
    before &&
    daysBetween(before.day, last.day) <= 28 &&
    usable(before) &&
    previous.length >= sets &&
    previous.every((s) => (s.reps ?? 0) >= ceiling) &&
    commonLoad(previous, unit) === load
  ) {
    const increment = unit === 'kg' ? 0.5 : 1
    const next = Number(
      (load + Math.max(1, Math.round((load * 0.05) / increment)) * increment).toFixed(1),
    )
    if (next > load && next <= 999 && next <= load * 1.1) return { ...start, load: next, reason: 'load' }
  }
  return lowest < ceiling ? { ...repeat, reps: lowest + 1, reason: 'add' } : { ...repeat, reps: ceiling }
}

export function strengthStages(plan: Plan, list: Stage[]) {
  const circuit = plan.layout?.format === 'circuit'
  const slots = setOrder(plan.targets!, plan.layout?.format)
  // Keep the warm-up and cooldown fixed. Short circuits use shorter transitions.
  const [change, between] = { 15: [15, 45], 20: [25, 60], 25: [25, 60], 30: [40, 90] }[
    plan.layout?.minutes ?? 25
  ]
  slots.forEach(({ slot, set }, i) => {
    const target = plan.targets![slot]
    const label = circuit ? 'Round ' + set + ' of ' + plan.rounds : 'Set ' + set + ' of ' + target.sets
    list.push({
      phase: 'main',
      move: plan.exercises[slot],
      slot,
      set,
      seconds: target.seconds ?? 0,
      reps: target.reps,
      label,
    })
    const next = slots[i + 1]
    if (!next) return
    const newRound = circuit && next.set !== set
    const seconds = circuit ? (newRound ? between : change) : next.slot === slot ? setRest : transition
    list.push({ phase: 'main', move: 'rest', seconds, label: newRound ? 'Round complete' : 'Rest' })
  })
}
function append(state: Active, stage: Stage, actual: Partial<PerformanceEntry>) {
  const entry: PerformanceEntry = {
    slot: stage.slot,
    set: stage.set,
    move: stage.move as Move,
    unit: state.plan.targets![stage.slot!].unit,
    ...actual,
  }
  return [...(state.entries ?? []), entry]
}

export function logSet(state: Active, stages: Stage[], reps: number, load?: number): Active {
  const stage = stages[state.index]
  if (
    state.feedback ||
    !stage.reps ||
    stage.move === 'rest' ||
    !Number.isInteger(reps) ||
    reps < 1 ||
    reps > 999
  )
    return state
  if (weighted(stage.move)) {
    if (!load || !(load >= 0.1 && load <= 999) || !Number.isInteger(load * 10)) return state
  } else load = undefined
  return advanceStrength({ ...state, entries: append(state, stage, { reps, load }) }, stages, 0, true)
}

// A clock can finish a hold, never a lift. Skipping an interval leaves a gap in the journal.
export function advanceStrength(state: Active, stages: Stage[], ticks: number, skip: boolean): Active {
  let { index, left, entries, elapsed, workSeconds = 0 } = state
  ticks = Math.max(0, Math.min(ticks, 86400 - elapsed))
  while (true) {
    const stage = stages[index]
    if (!skip) {
      const spent = stage.reps ? ticks : Math.min(ticks, left)
      elapsed += spent
      if (stage.reps) break
      if (stage.slot !== undefined) workSeconds += spent
      left -= spent
      ticks -= spent
      if (left > 0) break
      if (stage.slot !== undefined) {
        const actual = isHold(stage.move as Move) ? { held: stage.seconds } : { timed: stage.seconds }
        entries = append({ ...state, entries }, stage, { ...actual, plannedSeconds: stage.seconds })
      }
    }
    if (index === stages.length - 1)
      return { ...state, entries, elapsed, index, left: 0, workSeconds, feedback: true }
    skip = false
    left = stages[++index].seconds
    if (!ticks) break
  }
  return { ...state, entries, elapsed, index, left, workSeconds }
}
