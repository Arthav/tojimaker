import { setOrder } from './routine'
import { trialAmount } from './progression'
import type { Move } from './catalog'
import type { Stage } from './engine'
import { daysBetween } from './dates'
import {
  formatWeight,
  hasSetEvidence,
  intervalTime,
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
  type Practice,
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
    if (plan.durations) {
      const min = Math.min(...plan.durations),
        max = Math.max(...plan.durations)
      return rounds + ', ' + (min === max ? min : min + '–' + max) + 's work per minute'
    }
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
export function mixedRounds(plan: Plan) {
  return plan.layout?.format === 'circuit' && !!plan.targets?.some((t) => t.sets !== plan.rounds)
}

// Unequal circuits show the actual count for each exercise.
export function previewText(plan: Plan, slot: number) {
  const target = plan.targets?.[slot]
  if (!target) return intervalTime(plan, slot) + 's'
  const move = plan.exercises[slot]
  return plan.layout?.format === 'circuit' && !mixedRounds(plan)
    ? setText(move, target)
    : targetText(move, target)
}
export function setText(move: Move, t: Target) {
  return (
    (t.seconds ? t.seconds + 's' : repText(move, t.reps!)) +
    (t.load ? ' at ' + loadText(move, t.load, t.unit) : '')
  )
}

// Strength plans use the same movement limits as circuits. Spend spare sets on lifts first.
export function targetsFor(
  plan: Plan,
  p: Profile,
  history: Log[],
  today: string,
  lighter: boolean,
  practice?: Practice[],
) {
  const prescribe = (move: Move, count: number) =>
    targetFor(
      move,
      count,
      p,
      history,
      today,
      lighter,
      practice?.find(
        (entry) =>
          (entry.promotion || entry.challenge || entry.assessment?.comfortable) &&
          entry.move === move &&
          entry.day <= today,
      ),
    )
  if (plan.layout?.format === 'circuit')
    return plan.exercises.map((move) => prescribe(move, plan.rounds))
  const order = plan.exercises
    .map((_, i) => i)
    .sort((a, b) => Number(isTimed(plan.exercises[a])) - Number(isTimed(plan.exercises[b])))
  const counts = order.map(() => 1)
  for (let i = 0; i < budgets[p.minutes] - order.length; i++) counts[order[i % order.length]]++
  return plan.exercises.map((move, i) => prescribe(move, counts[i]))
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
function usable(log: Log, move: Move) {
  return (
    log.complete &&
    !log.lighter &&
    !log.swapped &&
    !log.difficult &&
    !log.hardMoves?.includes(move) &&
    (log.rating === 'easy' || log.rating === 'right') &&
    hasSetEvidence(log.plan, log.sets)
  )
}
function converted(entry: Pick<PerformanceEntry, 'load' | 'unit'>, unit: Unit) {
  if (!entry.load) return
  const value = formatWeight(kg(entry.load, entry.unit), unit)
  return value > 0 && value <= 999 ? value : undefined
}
function commonLoad(sets: PerformanceEntry[], unit: Unit) {
  const loads = sets.map((s) => converted(s, unit))
  return loads.every((n) => n === loads[0]) ? loads[0] : undefined
}

// The session budget is an upper bound. A comfortable set worth two or four
// trials permits a second or third set. Timers use the player's 10–45s range.
function capacityTarget(
  move: Move,
  capacity: number,
  budget: number,
  promotion?: Practice['promotion'],
) {
  const trial = trialAmount(move)
  // Build toward a third set through actual workouts at the new level.
  const limit = promotion?.effort === 'limit'
  const sets = Math.min(
    budget,
    limit || capacity < trial * 2 ? 1 : !promotion && capacity >= trial * 4 ? 3 : 2,
  )
  const amount = limit
    ? Math.floor(capacity / 2)
    : promotion && capacity === 3
      ? 2
      : Math.floor((capacity * 3) / 5)
  return isHold(move)
    ? { sets, seconds: Math.max(10, Math.min(amount, 45)) }
    : { sets, reps: Math.max(1, Math.min(amount, weighted(move) ? 12 : 20)) }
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
  baseline?: Practice,
): Target {
  const { unit } = p
  const timed = isTimed(move)
  const reps = move === 'pullup' || move === 'negative' ? 1 : perSide(move) ? 5 : 8
  const seconds = move === 'hang' ? 10 : 25
  const start: Target = { sets, unit, reason: 'start', ...(timed ? { seconds } : { reps }) }
  const easy: Target = {
    sets,
    unit,
    reason: 'ease',
    ...(timed ? { seconds: Math.min(seconds, 20) } : { reps: Math.max(1, reps - 2) }),
  }
  const since = baseline?.promotion?.workouts ?? baseline?.assessment?.workouts ?? 0
  const attempts = recent(
    move,
    since ? history.slice(0, Math.max(0, history.length - since)) : history,
    today,
  )
  const last = attempts[0]
  const capacity = baseline?.promotion?.capacity ?? baseline?.assessment?.capacity
  // Missing capacity keeps the original short trial as the starting target.
  if (baseline && (!last || last.day < baseline.day)) {
    const first = lighter || p.returning ? easy : start
    if ((baseline.assessment || baseline.promotion) && baseline.load && weighted(move) && !lighter)
      first.load = converted(baseline, unit)
    if (capacity) {
      const target = capacityTarget(move, capacity, sets, baseline.promotion)
      first.sets = target.sets
      if (target.seconds)
        first.seconds = lighter ? Math.min(easy.seconds!, target.seconds) : target.seconds
      if (target.reps) first.reps = lighter ? Math.min(easy.reps!, target.reps) : target.reps
      return first
    }
    if (first.seconds && baseline.held)
      first.seconds = Math.min(first.seconds, Math.max(10, baseline.held))
    if (first.reps && baseline.reps) first.reps = Math.min(first.reps, baseline.reps)
    return first
  }
  if (!last) return lighter || p.returning ? easy : start
  // Even a return after a break must respect a previously lower capacity.
  const measured = attempts.find((log) => log.sets?.some((s) => s.move === move))
  for (const log of [last, measured]) {
    if (!log) continue
    const t = log.plan.targets?.[log.plan.exercises.indexOf(move)]
    if (capacity && t) easy.sets = Math.min(easy.sets, t.sets)
    if (easy.seconds) {
      const holds = log.sets?.filter((s) => s.move === move && s.held).map((s) => s.held!) ?? []
      easy.seconds = Math.max(10, Math.min(easy.seconds, t?.seconds ?? 45, ...holds))
    }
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
  const comparable = usable(last, move)
  const hard = last.hardMoves?.length ? last.hardMoves.includes(move) : last.rating === 'hard'
  const incomplete = !last.complete && entries.length < prior.sets
  const lowest = entries.length ? Math.min(...entries.map((s) => s.reps ?? s.held ?? s.timed ?? 0)) : 0
  const goal = prior.reps ?? prior.seconds!
  const short = lowest > 0 && lowest < goal
  // Ending early provides no evidence about an exercise the player never
  // reached. Keep its assessed target without awarding progress or a load.
  if (capacity && !hard && !last.lighter && incomplete && !entries.length) {
    return {
      sets: Math.min(sets, prior.sets),
      unit,
      reason: 'repeat',
      ...(timed ? { seconds: goal } : { reps: goal }),
    }
  }
  const before = attempts.find((log) => log.day < last.day)
  // Grow one dimension at a time. A missed target cannot add another set.
  if (capacity) {
    const met = (log: Log) => {
      const t = log.plan.targets?.[log.plan.exercises.indexOf(move)]
      return (
        t &&
        t.sets >= prior.sets &&
        daysBetween(log.day, today) <= 28 &&
        usable(log, move) &&
        log
          .sets!.filter((e) => e.move === move)
          .every(
            (e) =>
              (e.reps ?? e.held ?? 0) >= (t.reps ?? t.seconds!) &&
              (!weighted(move) || converted(e, unit) === converted(prior, unit)),
          )
      )
    }
    sets = Math.min(sets, prior.sets + 1)
    if ((hard && !short) || incomplete) {
      easy.sets = Math.max(1, Math.min(sets, prior.sets - 1))
      sets = easy.sets
    } else if (
      sets > prior.sets &&
      (!met(last) || (last.rating !== 'easy' && (!before || !met(before))))
    ) {
      sets = prior.sets
    }
    start.sets = sets
  }
  // Prefer a repeatable improvement to adding another set in the same workout.
  if (comparable && lowest > goal && sets > prior.sets && !weighted(move)) {
    sets = prior.sets
    start.sets = sets
  }
  const ready = comparable && prior.sets >= sets
  if (timed) {
    const seconds = prior.seconds ?? 25
    if (isHold(move) && short) return { ...easy, seconds: Math.max(10, lowest) }
    if (hard || incomplete) return { ...easy, seconds: Math.max(10, seconds - 5) }
    if (ready && lowest > seconds && seconds < 45)
      return { ...start, seconds: Math.min(45, lowest), reason: 'add' }
    if (isHold(move) && ready && last.rating === 'easy' && seconds < 45)
      return { ...start, seconds: Math.min(45, seconds + 5), reason: 'add' }
    return { ...start, seconds, reason: 'repeat' }
  }
  const weight = weighted(move)
  // An isolated heavy set from a partial day is not a working weight for the whole exercise.
  const scoped = last.rating === 'hard' && !hard && last.complete && !last.lighter && !last.difficult
  const load = weight && (comparable || scoped) ? commonLoad(entries, unit) : undefined
  const ceiling = perSide(move) ? 8 : weight ? 12 : 20
  const target = Math.min(prior.reps ?? reps, ceiling)
  const repeat: Target = { sets, unit, load, reps: target, reason: 'repeat' }
  if (!lowest) return easy
  const previous = before?.sets?.filter((s) => s.move === move) ?? []
  const previousGoal = before?.plan.targets?.[before.plan.exercises.indexOf(move)]
  // Allow one off day. A second near miss must be comparable, on a different
  // day, and at the same target and resistance.
  const repeatedMiss =
    lowest === target - 1 &&
    comparable &&
    before &&
    daysBetween(before.day, today) <= 28 &&
    usable(before, move) &&
    previousGoal?.reps === target &&
    previousGoal.sets === prior.sets &&
    previous.some((s) => s.reps === target - 1) &&
    (!weight || (load && commonLoad(previous, unit) === load))
  if (hard || lowest < target - 1 || repeatedMiss)
    return { ...easy, reps: Math.max(1, Math.min(lowest, target - 1)) }
  if (!ready || lowest < target || (weight && !load)) return repeat
  if (
    load &&
    lowest >= ceiling &&
    before &&
    daysBetween(before.day, last.day) <= 28 &&
    usable(before, move) &&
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
  // Match the least completed set when every set beat the prescription.
  // A set exactly at the goal still earns the normal one-rep increase.
  const earned = Math.min(ceiling, Math.max(target + 1, lowest))
  return earned > target ? { ...repeat, reps: earned, reason: 'add' } : repeat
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

// Extend just this set. The plan keeps its original target for comparison.
export function extendSet(state: Active, stages: Stage[]) {
  const stage = stages[state.index]
  const cardio = state.intervals && ['rush', 'tempo'].includes(state.plan.id)
  if (
    (!state.plan.targets && !cardio) ||
    state.feedback ||
    stage.slot === undefined ||
    stage.move === 'rest' ||
    !stage.seconds ||
    !state.left
  )
    return state
  const extra = state.extraSeconds ?? 0
  const add = Math.min(5, 45 - stage.seconds - extra)
  return add > 0 ? { ...state, left: state.left + add, extraSeconds: extra + add } : state
}

// Only an explicit early stop records a partial hold. The original timer
// stays attached so it cannot earn full credit or count as a successful set.
export function endHold(state: Active, stages: Stage[]) {
  const stage = stages[state.index]
  if (
    state.feedback ||
    stage.slot === undefined ||
    stage.move === 'rest' ||
    !isHold(stage.move) ||
    !state.plan.targets ||
    state.left <= 0 ||
    state.left >= stage.seconds + (state.extraSeconds ?? 0)
  )
    return state
  const held = stage.seconds + (state.extraSeconds ?? 0) - state.left
  const entries = append(state, stage, {
    held,
    ...(held > stage.seconds && { extraSeconds: held - stage.seconds }),
    plannedSeconds: stage.seconds,
  })
  return advanceStrength({ ...state, entries }, stages, 0, true)
}

// A clock can finish a hold, never a lift. Skipping an interval leaves a gap in the journal.
export function advanceStrength(state: Active, stages: Stage[], ticks: number, skip: boolean): Active {
  let { index, left, entries, elapsed, workSeconds = 0, extraSeconds } = state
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
        const duration = stage.seconds + (extraSeconds ?? 0)
        const actual = isHold(stage.move as Move) ? { held: duration } : { timed: duration }
        entries = append({ ...state, entries }, stage, {
          ...actual,
          plannedSeconds: stage.seconds,
          ...(extraSeconds && { extraSeconds }),
        })
      }
    }
    if (index === stages.length - 1)
      return { ...state, entries, elapsed, index, left: 0, workSeconds, feedback: true }
    skip = false
    extraSeconds = undefined
    left = stages[++index].seconds
    if (!ticks) break
  }
  return { ...state, entries, elapsed, index, left, workSeconds, extraSeconds }
}
