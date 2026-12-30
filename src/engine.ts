import {
  patterns,
  rotations,
  standing,
  workouts,
  type Move,
  type Pattern,
  type Workout,
} from './catalog'
import { advanceStrength, strengthStages, targetsFor } from './strength'
import { daysBetween, localDay, shift, weekday } from './dates'
import {
  levels,
  setCount,
  weighted,
  hasSetEvidence,
  fullIntervals,
  intervalTime,
  type Data,
  type Plan,
  type Profile,
  type Rating,
  type Active,
  type Log,
  type PerformanceEntry,
} from './model'
import { substitutions } from './coaching'
import { skillChoices } from './progression'
import { analytics, tryBatch, type Analytics } from './analytics'
import { warmupStages, cooldownStages, supportMoves, type Stage, type Format } from './routine'
export type { Stage } from './routine'

export function scheduled(p: Profile, day: string): Workout {
  if (!p.days.includes(weekday(day))) return 'flow'
  const distance = daysBetween(p.anchor, day)
  const week = Math.floor(distance / 7)
  let index = week * p.days.length
  for (let i = 0; i < distance - 7 * week; i++) {
    if (p.days.includes((weekday(p.anchor) + i) % 7)) index++
  }
  const list = rotations[p.build]
  const cycle = (i: number, length: number) => ((i % length) + length) % length
  if (!p.priority) return list[cycle(index, list.length)]
  // Lead each group of three training days with the chosen focus. The other
  // two sessions follow the build, without repeating the same focused workout.
  if (index % 3 === 0) return p.priority
  const others = list.filter((id) => id !== p.priority)
  return others[cycle(index - 1 - Math.floor(index / 3), others.length)]
}

// A one-day rest choice leaves the user's recurring schedule intact.
export function scheduledFor(data: Data, day: string): Workout {
  return data.restDays?.[day] ? 'flow' : scheduled(data.profile, day)
}

function patternLimit(pattern: Pattern, p: Profile) {
  if (pattern === 'chest' || pattern === 'arms') return p.upper
  return ['legs', 'lateral', 'hips', 'speed'].includes(pattern) ? p.lower : 2
}

export function timedPlan(
  id: Workout,
  p: Profile,
  adjustment: number,
  choicesBySkill: ReturnType<typeof skillChoices> = {},
  engine: Analytics | null = analytics,
): Plan {
  const recovery = id === 'flow'
  const base = recovery ? 0 : levels.indexOf(p.level)
  const slots = workouts[id].patterns
  let selectedSlots
  if (engine) {
    const input = [base, adjustment, Number(recovery), Number(p.dumbbells)]
    for (const pattern of slots) {
      input.push(
        patternLimit(pattern, p),
        Number(pattern === 'arms' || pattern === 'back'),
        Number(patterns[pattern].length > 3),
        Number(!!choicesBySkill[pattern]),
      )
    }
    selectedSlots = tryBatch(engine, 'selection', input)
  }
  const rank = selectedSlots?.[0] ?? Math.max(0, base + (adjustment < 0 ? -1 : 0))
  const gentleMoves: Partial<Record<Move, Move>> = {
    squat: 'hinge',
    sit: 'lift',
    pulse: 'hinge',
    goblet: 'hinge',
    split: 'lift',
    skate: 'march',
    knee: 'wall',
    dog: 'reach',
  }
  const exercises: Move[] = []
  for (const [index, pattern] of slots.entries()) {
    const choices: readonly Move[] = patterns[pattern]
    let normal: Move
    if (selectedSlots) {
      const choice = selectedSlots[index + 2]
      normal = choice === -1 ? choicesBySkill[pattern]! : (choices[choice] ?? choices[0])
    } else {
      const limit = patternLimit(pattern, p)
      const lift =
        p.dumbbells &&
        limit === 2 &&
        (rank > 0 || pattern === 'arms' || pattern === 'back') &&
        adjustment >= 0 &&
        choices[3]
      normal = choicesBySkill[pattern] || lift || choices[Math.min(rank, limit)] || choices[0]
    }
    const selected = p.gentle ? (gentleMoves[normal] ?? normal) : normal
    const candidate = p.standing ? (standing[selected] ?? selected) : selected
    const move = p.easier?.includes(candidate) ? substitutions(candidate, p, exercises)[0] : candidate
    // Two patterns can converge after accessibility substitutions. The alternatives
    // all work standing, without weights, deep knee bends or floor transitions.
    const fallback: Move[] = ['posterior', 'hips', 'lateral'].includes(pattern)
      ? ['kick', 'balance', 'lift', 'calf', 'march']
      : ['slide', 'brace', 'reach', 'box', 'squeeze']
    exercises.push(
      exercises.includes(move)
        ? (fallback.find((m) => !exercises.includes(m) && !p.easier?.includes(m)) ??
            substitutions(move, p, exercises)[0])
        : move,
    )
  }
  const work =
    selectedSlots?.[1] ?? (recovery ? 20 : Math.max(15, Math.min(45, 25 + base * 5 + adjustment * 5)))
  const rounds = recovery ? 1 : (p.minutes - 10) / exercises.length
  return { id, work, exercises, rounds, level: levels[rank], build: p.build }
}

// Use the same saved skills for every preview and start. Existing sessions
// retain their original exercises, targets and cursor until they finish.
export function planForDay(
  data: Data,
  id: Workout,
  today: string,
  profile = data.profile,
  engine: Analytics | null = analytics,
) {
  return makePlan(id, profile, data.adjustment, data.history, today, false, { ...data, profile }, engine)
}

export function makePlan(
  id: Workout,
  p: Profile,
  adjustment: number,
  history: Log[] = [],
  today = localDay(),
  lighter = false,
  player?: Data,
  engine: Analytics | null = analytics,
): Plan {
  const choices = player ? skillChoices(player, id, today, lighter) : undefined
  const plan = timedPlan(id, p, adjustment, choices, engine)
  const timed = id === 'flow' || id === 'tempo' || id === 'rush'
  const straight = !timed && id !== 'core' && plan.exercises.some(weighted)
  const input = [
    Number(id === 'flow'),
    Number(timed),
    Number(straight),
    p.minutes,
    plan.exercises.length,
    plan.work,
  ]
  if ((id === 'rush' || id === 'tempo') && !lighter && adjustment >= 0 && !p.returning) {
    for (const move of plan.exercises) {
      const last = history.find(
        (l) =>
          l.day <= today &&
          (l.plan.id === 'rush' || l.plan.id === 'tempo') &&
          l.plan.exercises.includes(move),
      )
      const spans = last?.intervals?.filter((span) => span.move === move)
      // An invalid latest attempt must block carryover from an older success.
      if (
        !last?.complete ||
        spans?.length !== last.plan.rounds ||
        last.lighter ||
        last.swapped ||
        last.difficult ||
        daysBetween(last.day, today) > 28 ||
        !['right', 'easy'].includes(last.rating) ||
        !fullIntervals(last, last.seconds)
      ) {
        input.push(0, 0, 0)
      } else {
        input.push(
          last.plan.work,
          intervalTime(last.plan, last.plan.exercises.indexOf(move)),
          Math.min(...spans.map((span) => span.seconds)),
        )
      }
    }
  }
  const layout = engine && tryBatch(engine, 'layout', input)
  const format: Format = layout
    ? (['circuit', 'straight', 'mobility'] as const)[layout[0]]
    : id === 'flow'
      ? 'mobility'
      : straight
        ? 'straight'
        : 'circuit'
  if (layout) plan.rounds = layout[1]
  if (!timed && format === 'circuit') {
    // A short circuit repeats three movements rather than rushing five into each lap.
    if (layout ? layout[2] === 3 : p.minutes === 15) {
      const quick = {
        ignition: [0, 1, 3],
        forge: [0, 1, 3],
        core: [0, 2, 4],
        upper: [0, 1, 2],
        legs: [0, 1, 2],
      }
      plan.exercises = quick[id].map((i) => plan.exercises[i])
    }
    if (!layout) plan.rounds = p.minutes <= 20 ? 2 : 3
  }
  plan.layout = {
    format,
    minutes: id === 'flow' ? 15 : p.minutes,
    ...supportMoves(id, plan.exercises, p),
  }
  if (input.length > 6) {
    // Keep the shortest interval sustained in every round of this movement.
    const durations = layout
      ? Array.from(layout.subarray(3))
      : plan.exercises.map((_, i) => {
          const offset = 6 + 3 * i
          const [work, previous, sustained] = input.slice(offset, offset + 3)
          if (sustained <= previous && previous === work) return plan.work
          return Math.max(plan.work, Math.min(45, sustained))
        })
    if (durations.some((seconds) => seconds !== plan.work)) plan.durations = durations
  }
  if (!timed) {
    plan.targets = targetsFor(
      plan,
      p,
      history,
      today,
      lighter || adjustment < 0,
      player?.practice,
      engine,
    )
    if (format === 'circuit') plan.rounds = Math.max(...plan.targets.map((t) => t.sets))
  }
  return plan
}

// Base a lighter day on the actual session it replaces. One pass through five
// moves fits a short straight-set day. Longer workouts need at most two rounds.
export function lighterPlan(
  planned: Plan,
  profile: Profile,
  adjustment: number,
  history: Log[],
  today: string,
  player?: Data,
  engine: Analytics | null = analytics,
) {
  const single = planned.layout?.format === 'straight' && setCount(planned) < 10
  const minutes = planned.targets && (single || profile.minutes > 20) ? 20 : profile.minutes
  const easy = makePlan(
    planned.id,
    { ...profile, minutes, level: 'Beginner', dumbbells: false },
    Math.min(-1, adjustment),
    history,
    today,
    true,
    player,
    engine,
  )
  if (single) {
    easy.rounds = 1
    easy.layout!.minutes = 15
    for (const target of easy.targets!) target.sets = 1
  }
  if (easy.targets && planned.targets) {
    for (const [i, move] of easy.exercises.entries()) {
      // A simpler variation still inherits the original slot's set limit.
      const prior = planned.targets[planned.exercises.indexOf(move)]
      easy.targets[i].sets = Math.min(easy.targets[i].sets, planned.targets[i].sets, prior?.sets ?? 3)
    }
    easy.rounds = Math.max(...easy.targets.map((t) => t.sets))
  }
  return easy
}

export function sequence(plan: Plan): Stage[] {
  const list: Stage[] = warmupStages(plan)
  if (plan.targets) strengthStages(plan, list)
  else {
    for (let round = 1; round <= plan.rounds; round++) {
      plan.exercises.forEach((move, slot) => {
        const label =
          plan.layout?.format === 'mobility' ? 'Mobility' : 'Round ' + round + ' of ' + plan.rounds
        const seconds = intervalTime(plan, slot)
        list.push(
          { phase: 'main', move, slot, seconds, label },
          { phase: 'main', move: 'rest', seconds: 60 - seconds, label },
        )
      })
    }
  }
  return [...list, ...cooldownStages(plan)]
}
export const minutes = (plan: Plan) => plan.layout?.minutes ?? plan.rounds * plan.exercises.length + 10
export function begin(plan: Plan): Active {
  return {
    plan,
    ...(plan.targets ? { entries: [] } : plan.layout ? { intervals: [] } : {}),
    index: 0,
    left: sequence(plan)[0].seconds,
    elapsed: 0,
    workSeconds: 0,
    feedback: false,
    endedEarly: false,
  }
}
export function advance(state: Active, stages: Stage[], ticks: number, next = false): Active {
  if (state.feedback) return state
  if (state.plan.targets) return advanceStrength(state, stages, ticks, next)
  let { index, left, elapsed, extraSeconds } = state
  // Older saved sessions have no work counter. Credit elapsed work only if no time was skipped.
  const passed = stages.slice(0, index)
  const isWork = (i: number) => stages[i].phase === 'main' && stages[i].move !== 'rest'
  let workSeconds =
    state.workSeconds ??
    (elapsed === passed.reduce((n, s) => n + s.seconds, 0) + stages[index].seconds - left
      ? passed.reduce((n, s, i) => n + (isWork(i) ? s.seconds : 0), 0) +
        (isWork(index) ? stages[index].seconds - left : 0)
      : 0)
  const intervals = state.intervals?.slice()
  function record(seconds: number) {
    const move = stages[index].move
    if (!seconds || !isWork(index) || move === 'rest') return
    workSeconds += seconds
    if (!intervals) return
    const last = intervals.at(-1)
    if (last && last.index === index && last.move === move)
      intervals[intervals.length - 1] = { ...last, seconds: last.seconds + seconds }
    else intervals.push({ index, move, seconds })
  }
  if (next) left = 0
  while (ticks >= left) {
    record(left)
    elapsed += left
    ticks -= left
    if (index === stages.length - 1) {
      return {
        ...state,
        index,
        elapsed,
        workSeconds,
        intervals,
        extraSeconds: undefined,
        left: 0,
        feedback: true,
      }
    }
    extraSeconds = undefined
    left = stages[++index].seconds
  }
  record(ticks)
  return {
    ...state,
    index,
    elapsed: elapsed + ticks,
    workSeconds,
    intervals,
    extraSeconds,
    left: left - ticks,
  }
}
export function completedWork(active: Active) {
  const { plan, workSeconds, elapsed } = active
  if (plan.targets)
    return (
      active.feedback &&
      !active.endedEarly &&
      hasSetEvidence(plan, active.entries, !!active.swaps?.length)
    )
  return (
    active.feedback &&
    !active.endedEarly &&
    fullIntervals(active, elapsed) &&
    (workSeconds !== undefined || elapsed >= minutes(plan) * 60)
  )
}
export function nextAdjustment(current: number, rating: Rating, active: Active) {
  if (rating === 'pain') return -2
  // Strength changes are per exercise. A comfortable return can gradually clear a prior reduction.
  if (active.plan.targets) {
    if (
      current < 0 &&
      (rating === 'right' || rating === 'easy') &&
      completedWork(active) &&
      !active.lighter &&
      !active.swaps?.length
    )
      return current + 1
    return current
  }
  if (rating === 'hard') return Math.max(-2, current - 1)
  if (
    rating === 'easy' &&
    completedWork(active) &&
    !active.lighter &&
    !active.swaps?.length &&
    active.plan.id !== 'flow'
  )
    return Math.min(2, current + 1)
  return current
}
export function finish(
  data: Data,
  active: Active,
  today: string,
  rating: Rating,
  note: string,
  difficult?: Move,
  sets?: PerformanceEntry[],
  hardMoves?: Move[],
): Partial<Data> {
  const day = active.finishedOn ?? today
  const adjustment = prescription(data, active, day, rating, difficult)
  const selected = active.plan.exercises.filter((m) => hardMoves?.includes(m))
  const log: Log = {
    day,
    plan: active.plan,
    rating,
    seconds: active.elapsed,
    note: note.trim(),
    complete: completedWork(active) && rating !== 'pain',
    workSeconds: active.workSeconds,
    difficult,
    ...(selected.length && active.plan.targets && rating !== 'pain' ? { hardMoves: selected } : {}),
    sets: active.plan.targets ? active.entries : sets,
    intervals: active.intervals,
    lighter: active.lighter,
    swapped: !!active.swaps?.length,
    adjustment,
  }
  const profile = difficult
    ? { ...data.profile, easier: Array.from(new Set([...(data.profile.easier ?? []), difficult])) }
    : data.profile
  return {
    profile,
    adjustment,
    history: [log, ...data.history],
    hold: rating === 'pain' || data.hold,
    active: null,
  }
}

// Progress is earned on distinct training days. Missing a week never raises intensity.
export function program(data: Data, today: string) {
  const p = data.profile
  const start = p.started ?? p.anchor
  const weeks = p.weeks ?? 4
  const days = p.days.length
  const dates = new Set(
    data.history
      .filter(
        (l) =>
          l.day >= start &&
          l.day <= today &&
          l.complete &&
          l.plan.id !== 'flow' &&
          l.plan.build === p.build,
      )
      .map((l) => l.day),
  )
  const total = weeks * days
  const done = Math.min(total, dates.size)
  const week = Math.min(weeks, Math.floor(done / days) + 1)
  const phase = Math.floor(((week - 1) * 4) / weeks)
  const [title, focus] = [
    ['Learn the moves', 'Practice each movement slowly. Try a lighter option when needed.'],
    ['Build consistency', 'Keep a steady pace. Compare your last workout with today’s targets.'],
    ['Build endurance', 'Keep the same form through the last set. Pause when needed.'],
    ['Review your progress', 'Compare your first and latest sets. Finish at a pace you can repeat.'],
  ][phase]
  return { week, weeks, days, phase, title, focus, total, done, dates, finished: done === total }
}
export function prescription(data: Data, active: Active, day: string, rating: Rating, difficult?: Move) {
  const base = nextAdjustment(data.adjustment, rating, active)
  if (difficult || active.lighter || active.plan.build !== data.profile.build)
    return Math.min(data.adjustment, base)
  if (active.plan.targets) return base
  if (rating !== 'right' || !completedWork(active) || active.swaps?.length || active.plan.id === 'flow')
    return base
  const p = program(data, day)
  const block = p.total / 4
  const start = data.profile.started ?? data.profile.anchor
  const prior = data.history
    .filter(
      (l) =>
        l.day >= start && l.day <= day && l.plan.build === data.profile.build && l.plan.id !== 'flow',
    )
    .slice(0, block - 1)
  const ready = prior.every(
    (l) =>
      l.complete &&
      !l.difficult &&
      !l.swapped &&
      !l.lighter &&
      (l.rating === 'right' || l.rating === 'easy'),
  )
  if (ready && !p.dates.has(day) && (p.done + 1 === block || p.done + 1 === 2 * block))
    return Math.min(2, base + 1)
  return base
}
export function upcoming(data: Data, today: string) {
  const date = Array.from({ length: 7 }, (_, i) => shift(today, i + 1)).find((day) =>
    data.profile.days.includes(weekday(day)),
  )!
  return {
    date,
    plan: planForDay(data, scheduled(data.profile, date), today),
  }
}
export const recoveryMessage =
  'Stop training if you feel pain or unwell. Seek medical advice before returning if you have symptoms, an injury or concerns.'
export function adaptation(profile: Profile, next: number, rating: Rating) {
  if (rating === 'pain') return 'Your plan is on hold. ' + recoveryMessage
  const { work } = timedPlan('rush', profile, next)
  return 'Cardio intervals · ' + work + 's work / ' + (60 - work) + 's rest'
}
export function weeklyStreak(logs: Log[], today: string) {
  const weeks = new Set(logs.filter((l) => l.complete).map((l) => shift(l.day, -weekday(l.day))))
  let start = shift(today, -weekday(today))
  if (!weeks.has(start)) start = shift(start, -7)
  let count = 0
  while (weeks.has(start)) {
    count++
    start = shift(start, -7)
  }
  return count
}
export function mealTotals(meals: Data['meals'], day: string) {
  return meals
    .filter((m) => m.day === day)
    .reduce(
      (t, m) => ({
        kcal: t.kcal + m.kcal,
        protein: Math.round((t.protein + m.protein) * 10) / 10,
      }),
      { kcal: 0, protein: 0 },
    )
}
// Compare equal calendar windows, using only days the user actually logged.
export function weightWindows(weights: Data['weights'], today: string) {
  const windows = [
    { sum: 0, days: 0 },
    { sum: 0, days: 0 },
  ]
  for (const [key, value] of Object.entries(weights)) {
    const age = daysBetween(key, today)
    if (age < 0 || age >= 14) continue
    const week = windows[Math.floor(age / 7)]
    week.sum += value
    week.days++
  }
  return windows.map((w) => ({ average: w.days ? w.sum / w.days : null, days: w.days }))
}
