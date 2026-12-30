import { setOrder } from './routine'
import { trialAmount } from './progression'
import type { Move } from './catalog'
import type { Stage } from './engine'
import { daysBetween } from './dates'
import { analytics, tryBatch, type Analytics } from './analytics'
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

// Check ordering once per batch. Imports can arrive out of order, and in-place
// edits between calls must invalidate any evidence from a previous prescription.
function journalContext(history: Log[]) {
  return {
    ordered: history.every((log, i) => !i || history[i - 1].day >= log.day),
    evidence: new Map<Log, boolean>(),
  }
}
type JournalContext = ReturnType<typeof journalContext>

// Strength plans use the same movement limits as circuits. Spend spare sets on lifts first.
export function targetsFor(
  plan: Plan,
  p: Profile,
  history: Log[],
  today: string,
  lighter: boolean,
  practice?: Practice[],
  engine: Analytics | null = analytics,
) {
  const context = journalContext(history)
  const baselines = plan.exercises.map((move) =>
    practice?.find(
      (entry) =>
        (entry.promotion || entry.challenge || entry.assessment?.comfortable) &&
        entry.move === move &&
        entry.day <= today,
    ),
  )
  if (engine) {
    const circuit = plan.layout?.format === 'circuit'
    const result = batchTargets(
      engine,
      plan.exercises,
      circuit ? plan.rounds : 0,
      p,
      history,
      today,
      lighter,
      baselines,
      context,
    )
    if (result) return result
  }
  const prescribe = (move: Move, count: number, index: number) =>
    targetFromHistory(move, count, p, history, today, lighter, baselines[index], context)
  if (plan.layout?.format === 'circuit')
    return plan.exercises.map((move, i) => prescribe(move, plan.rounds, i))
  const order = plan.exercises
    .map((_, i) => i)
    .sort((a, b) => Number(isTimed(plan.exercises[a])) - Number(isTimed(plan.exercises[b])))
  const counts = order.map(() => 1)
  for (let i = 0; i < budgets[p.minutes] - order.length; i++) counts[order[i % order.length]]++
  return plan.exercises.map((move, i) => prescribe(move, counts[i], i))
}

// Only three observations can affect a target. Keep the first log on a tie,
// even when an imported journal is out of order or the latest attempt is partial.
function recent(move: Move, history: Log[], today: string, baseline?: Practice, ordered = false) {
  const since = baseline?.promotion?.workouts ?? baseline?.assessment?.workouts ?? 0
  let last: Log | undefined, before: Log | undefined, measured: Log | undefined
  for (let i = 0; i < history.length - since; i++) {
    const log = history[i]
    if (
      log.day > today ||
      !log.plan.targets ||
      (before && log.day <= before.day && measured && log.day <= measured.day)
    )
      continue
    const recorded = log.sets?.some((set) => set.move === move)
    if (!recorded && !log.plan.exercises.includes(move)) continue
    if (recorded && (!measured || log.day > measured.day)) measured = log
    if (!last || log.day > last.day) {
      before = last
      last = log
    } else if (log.day < last.day && (!before || log.day > before.day)) before = log
    if (ordered && before && measured) break
  }
  return { last, before, measured }
}
export function lastSet(move: Move, ordinal: number, history: Log[], today: string) {
  return recent(move, history, today).last?.sets?.find((s) => s.move === move && s.set === ordinal)
}
function usable(log: Log, move: Move, evidence?: Map<Log, boolean>) {
  function validSets() {
    const known = evidence?.get(log)
    if (known !== undefined) return known
    const valid = hasSetEvidence(log.plan, log.sets)
    evidence?.set(log, valid)
    return valid
  }
  return (
    log.complete &&
    !log.lighter &&
    !log.swapped &&
    !log.difficult &&
    !log.hardMoves?.includes(move) &&
    (log.rating === 'easy' || log.rating === 'right') &&
    validSets()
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

// Send only relevant attempts. Dates, unit rounding and evidence validation
// stay identical to the journal and XP code. See rust/src/strength.rs for the wire format.
function batchTargets(
  engine: Analytics,
  exercises: Move[],
  fixed: number,
  p: Profile,
  history: Log[],
  today: string,
  lighter: boolean,
  baselines: (Practice | undefined)[],
  context: JournalContext,
) {
  const input = [
    budgets[p.minutes],
    fixed,
    Number(lighter),
    Number(!!p.returning),
    Number(p.unit === 'lb'),
    exercises.length,
    ...exercises.map((move) => Number(isTimed(move))),
  ]
  const { evidence, ordered } = context
  const ages = new Map<Log, number>()
  // Several movements often share the same pair of sessions and resistance.
  // Cache within this batch only, including the journal's exact decimal rounding.
  const loads = { kg: new Map<number, number>(), lb: new Map<number, number>() }
  function normalized(entry: Pick<PerformanceEntry, 'load' | 'unit'>) {
    if (!entry.load) return 0
    const cache = loads[entry.unit]
    const saved = cache.get(entry.load)
    if (saved !== undefined) return saved
    const value = converted(entry, p.unit) ?? 0
    cache.set(entry.load, value)
    return value
  }
  let previousPair: { from: string; to: string; days: number } | undefined
  function gap(from: string, to: string) {
    if (previousPair?.from === from && previousPair.to === to) return previousPair.days
    const days = daysBetween(from, to)
    previousPair = { from, to, days }
    return days
  }
  function age(log: Log) {
    const cached = ages.get(log)
    if (cached !== undefined) return cached
    const days = daysBetween(log.day, today)
    ages.set(log, days)
    return days
  }
  function attempt(log: Log, move: Move, latest: Log) {
    const slot = log.plan.exercises.indexOf(move)
    const target = log.plan.targets![slot]
    const hard = log.hardMoves?.length ? log.hardMoves.includes(move) : log.rating === 'hard'
    const scoped = log.rating === 'hard' && !hard && log.complete && !log.lighter && !log.difficult
    input.push(
      age(log),
      log === latest ? 0 : gap(log.day, latest.day),
      target?.sets ?? 0,
      target?.reps ?? target?.seconds ?? 0,
      target ? normalized(target) : 0,
      Number(log.complete),
      Number(!!log.lighter),
      Number(!!log.swapped || log.difficult === move),
      Number(log.rating === 'pain'),
      Number(log.rating === 'easy'),
      Number(hard),
      Number(scoped),
      Number(usable(log, move, evidence)),
      0,
    )
    const count = input.length - 1
    for (const set of log.sets ?? []) {
      if (set.move !== move) continue
      input[count]++
      input.push(
        Number(set.slot === slot),
        set.reps ?? 0,
        set.held ?? 0,
        set.timed ?? 0,
        normalized(set),
      )
    }
  }
  exercises.forEach((move, i) => {
    const baseline = baselines[i]
    const { last, before, measured } = recent(move, history, today, baseline, ordered)
    const promotion = baseline?.promotion
    const capacity = promotion?.capacity ?? baseline?.assessment?.capacity
    const first = !last || (baseline && last.day < baseline.day)
    const load =
      baseline && (baseline.assessment || promotion) && baseline.load && weighted(move) && !lighter
        ? (converted(baseline, p.unit) ?? 0)
        : -1
    input.push(
      Number(isHold(move)),
      Number(weighted(move)),
      Number(perSide(move)),
      Number(move === 'hang'),
      trialAmount(move),
      capacity ?? 0,
      promotion ? (promotion.effort === 'limit' ? 2 : 1) : 0,
      baseline?.held ?? 0,
      baseline?.reps ?? 0,
      load,
      first ? 0 : before ? 2 : 1,
    )
    if (!last || first) return
    // A missed movement still inherits the lowest measured effort on the most recent day it was tried.
    const prior = measured?.plan.targets?.[measured.plan.exercises.indexOf(move)]
    let minimum = 0
    const timed = isTimed(move)
    for (const set of measured?.sets ?? []) {
      const amount = timed ? set.held : set.reps
      if (set.move === move && amount && (!minimum || amount < minimum)) minimum = amount
    }
    input.push(prior?.sets ?? 0, prior?.reps ?? prior?.seconds ?? 0, minimum)
    attempt(last, move, last)
    if (before) attempt(before, move, last)
  })
  const result = tryBatch(engine, 'strength', input)
  if (!result) return
  const reasons = ['start', 'add', 'repeat', 'ease', 'load', 'return'] as const
  return exercises.map((move, i): Target => {
    const offset = i * 4
    const sets = result[offset],
      amount = result[offset + 1],
      load = result[offset + 2],
      reason = reasons[result[offset + 3]]
    return {
      sets,
      unit: p.unit,
      reason,
      ...(isTimed(move) ? { seconds: amount } : { reps: amount }),
      ...(load >= 0 && { load: load || undefined }),
    }
  })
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
  engine: Analytics | null = analytics,
): Target {
  const context = journalContext(history)
  if (engine) {
    const result = batchTargets(engine, [move], sets, p, history, today, lighter, [baseline], context)
    if (result) return result[0]
  }
  return targetFromHistory(move, sets, p, history, today, lighter, baseline, context)
}

function targetFromHistory(
  move: Move,
  sets: number,
  p: Profile,
  history: Log[],
  today: string,
  lighter: boolean,
  baseline: Practice | undefined,
  context: JournalContext,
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
  const { last, before, measured } = recent(move, history, today, baseline, context.ordered)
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
  const comparable = usable(last, move, context.evidence)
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
  // Grow one dimension at a time. A missed target cannot add another set.
  if (capacity) {
    const met = (log: Log) => {
      const t = log.plan.targets?.[log.plan.exercises.indexOf(move)]
      return (
        t &&
        t.sets >= prior.sets &&
        daysBetween(log.day, today) <= 28 &&
        usable(log, move, context.evidence) &&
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
    usable(before, move, context.evidence) &&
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
    usable(before, move, context.evidence) &&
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
