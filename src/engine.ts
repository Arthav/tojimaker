import { patterns, rotations, standing, workouts, type Move, type Workout } from './catalog'
import { daysBetween, shift, weekday } from './dates'
import {
  levels,
  type Data,
  type Plan,
  type Profile,
  type Rating,
  type Active,
  type Log,
  type PerformanceEntry,
} from './model'
import { substitutions } from './coaching'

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

export function makePlan(id: Workout, p: Profile, adjustment: number): Plan {
  const recovery = id === 'flow'
  const base = recovery ? 0 : levels.indexOf(p.level)
  const rank = Math.max(0, base + (adjustment < 0 ? -1 : 0))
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
  for (const pattern of workouts[id].patterns) {
    const choices: readonly Move[] = patterns[pattern]
    const limit = ['chest', 'arms'].includes(pattern)
      ? p.upper
      : ['legs', 'lateral', 'hips', 'speed'].includes(pattern)
        ? p.lower
        : 2
    const weighted =
      p.dumbbells &&
      limit === 2 &&
      (rank > 0 || pattern === 'arms' || pattern === 'back') &&
      adjustment >= 0 &&
      choices[3]
    const normal = weighted || choices[Math.min(rank, limit)] || choices[0]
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
  const work = recovery ? 20 : Math.max(15, Math.min(45, 25 + base * 5 + adjustment * 5))
  const rounds = recovery ? 1 : (p.minutes - 10) / exercises.length
  return { id, work, exercises, rounds, level: levels[rank], build: p.build }
}

export type Stage = { move: Move | 'rest'; seconds: number; label: string }
export function sequence(plan: Plan): Stage[] {
  const list: Stage[] = [
    { move: 'march', seconds: 180, label: 'Warm-up' },
    { move: 'prep', seconds: 90, label: 'Warm-up' },
    { move: 'warm', seconds: 90, label: 'Warm-up' },
  ]
  for (let round = 1; round <= plan.rounds; round++) {
    for (const move of plan.exercises) {
      const label = 'Round ' + round + ' of ' + plan.rounds
      list.push({ move, seconds: plan.work, label }, { move: 'rest', seconds: 60 - plan.work, label })
    }
  }
  list.push({ move: 'cool', seconds: 240, label: 'Cool down' })
  return list
}
export const minutes = (plan: Plan) => plan.rounds * plan.exercises.length + 10
export function begin(plan: Plan): Active {
  return {
    plan,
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
  let { index, left, elapsed } = state
  // Older saved sessions have no work counter. Credit elapsed work only if no time was skipped.
  const passed = stages.slice(0, index)
  const isWork = (i: number) => i >= 3 && i < stages.length - 1 && stages[i].move !== 'rest'
  let workSeconds =
    state.workSeconds ??
    (elapsed === passed.reduce((n, s) => n + s.seconds, 0) + stages[index].seconds - left
      ? passed.reduce((n, s, i) => n + (isWork(i) ? s.seconds : 0), 0) +
        (isWork(index) ? stages[index].seconds - left : 0)
      : 0)
  if (next) left = 0
  while (ticks >= left) {
    if (isWork(index)) workSeconds += left
    elapsed += left
    ticks -= left
    if (index === stages.length - 1) {
      return { ...state, index, elapsed, workSeconds, left: 0, feedback: true }
    }
    left = stages[++index].seconds
  }
  if (isWork(index)) workSeconds += ticks
  return { ...state, index, elapsed: elapsed + ticks, workSeconds, left: left - ticks }
}
export function completedWork(active: Active) {
  const { plan, workSeconds, elapsed } = active
  const required = plan.work * plan.rounds * plan.exercises.length
  return (
    active.feedback &&
    !active.endedEarly &&
    elapsed >= required &&
    (workSeconds === undefined ? elapsed >= minutes(plan) * 60 : workSeconds >= required)
  )
}
export function nextAdjustment(current: number, rating: Rating, active: Active) {
  if (rating === 'pain') return -2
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
): Partial<Data> {
  const day = active.finishedOn ?? today
  const adjustment = prescription(data, active, day, rating, difficult)
  const log: Log = {
    day,
    plan: active.plan,
    rating,
    seconds: active.elapsed,
    note: note.trim(),
    complete: completedWork(active) && rating !== 'pain',
    workSeconds: active.workSeconds,
    difficult,
    sets,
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
    ['Build consistency', 'Keep a steady pace. Log a comfortable set to compare next time.'],
    ['Build endurance', 'Keep the same form through the last round. Pause when needed.'],
    ['Review your progress', 'Compare your first and latest sets. Finish at a pace you can repeat.'],
  ][phase]
  return { week, weeks, days, phase, title, focus, total, done, dates, finished: done === total }
}
export function prescription(data: Data, active: Active, day: string, rating: Rating, difficult?: Move) {
  const base = nextAdjustment(data.adjustment, rating, active)
  if (difficult || active.lighter || active.plan.build !== data.profile.build)
    return Math.min(data.adjustment, base)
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
  return { date, plan: makePlan(scheduled(data.profile, date), data.profile, data.adjustment) }
}
export const recoveryMessage =
  'Stop training if you feel pain or unwell. Seek medical advice before returning if you have symptoms, an injury or concerns.'
export function adaptation(profile: Profile, next: number, rating: Rating) {
  if (rating === 'pain') return 'Your plan is on hold. ' + recoveryMessage
  const { work } = makePlan('ignition', profile, next)
  return 'Next training intervals · ' + work + 's work / ' + (60 - work) + 's rest'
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
