import { patterns, rotations, standing, workouts, type Move, type Workout } from './catalog'
import { daysBetween, shift, weekday } from './dates'
import { levels, type Data, type Plan, type Profile, type Rating, type Active, type Log } from './model'

export function scheduled(p: Profile, day: string): Workout {
  if (!p.days.includes(weekday(day))) return 'flow'
  const distance = daysBetween(p.anchor, day)
  const week = Math.floor(distance / 7)
  let index = week * p.days.length
  for (let i = 0; i < distance - 7 * week; i++) {
    if (p.days.includes((weekday(p.anchor) + i) % 7)) index++
  }
  const list = rotations[p.build]
  return list[((index % list.length) + list.length) % list.length]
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
    const move = p.standing ? (standing[selected] ?? selected) : selected
    // Two patterns can converge after accessibility substitutions. The alternatives
    // all work standing, without weights, deep knee bends or floor transitions.
    const fallback: Move[] = ['posterior', 'hips', 'lateral'].includes(pattern)
      ? ['kick', 'balance', 'lift', 'calf', 'march']
      : ['slide', 'brace', 'reach', 'box', 'squeeze']
    exercises.push(exercises.includes(move) ? fallback.find((m) => !exercises.includes(m))! : move)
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
    feedback: false,
    endedEarly: false,
  }
}
export function advance(state: Active, stages: Stage[], ticks: number, next = false): Active {
  if (state.feedback) return state
  let { index, left, elapsed } = state
  if (next) left = 0
  while (ticks >= left) {
    elapsed += left
    ticks -= left
    if (index === stages.length - 1) {
      return { ...state, index, elapsed, left: 0, feedback: true }
    }
    left = stages[++index].seconds
  }
  return { ...state, index, elapsed: elapsed + ticks, left: left - ticks }
}
export function nextAdjustment(current: number, rating: Rating, active: Active) {
  if (rating === 'pain') return -2
  if (rating === 'hard') return Math.max(-2, current - 1)
  if (rating === 'easy' && !active.endedEarly && active.plan.id !== 'flow')
    return Math.min(2, current + 1)
  return current
}
export function finish(
  data: Data,
  active: Active,
  day: string,
  rating: Rating,
  note: string,
): Partial<Data> {
  const adjustment = nextAdjustment(data.adjustment, rating, active)
  const log: Log = {
    day,
    plan: active.plan,
    rating,
    seconds: active.elapsed,
    note: note.trim(),
    complete: !active.endedEarly && rating !== 'pain',
    adjustment,
  }
  return { adjustment, history: [log, ...data.history], hold: rating === 'pain', active: null }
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
