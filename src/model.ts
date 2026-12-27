import { z } from 'zod'
import { moves, workouts, builds, priorities, type Move } from './catalog'
import { localDay, weekday } from './dates'

export const storageKey = 'tojimaker.v1'
export const units = ['kg', 'lb'] as const
export const levels = ['Beginner', 'Intermediate', 'Advanced'] as const
export const suggestedMinutes = { Beginner: 15, Intermediate: 20, Advanced: 25 } as const
export const ratings = {
  easy: 'Too easy',
  right: 'Just right',
  hard: 'Too hard',
  pain: 'Pain or discomfort',
}
export type Rating = keyof typeof ratings
export const meals = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const
export const lengths = [15, 20, 25, 30] as const
export type Unit = (typeof units)[number]

const enumKeys = <T extends object>(o: T) =>
  z.enum(Object.keys(o) as [Extract<keyof T, string>, ...Extract<keyof T, string>[]])
const day = z.iso.date()
const move = enumKeys(moves)
export const programLengths = [4, 8, 12] as const
const weight = z.number().min(1).max(1000)
const profile = z.object({
  configured: z.boolean(),
  build: enumKeys(builds),
  playerName: z.string().max(18).optional(),
  priority: enumKeys(priorities).optional(),
  returning: z.literal(true).optional(),
  style: z.union([z.literal(0), z.literal(1)]),
  level: z.enum(levels),
  minutes: z.literal(lengths),
  standing: z.boolean(),
  gentle: z.boolean(),
  upper: z.literal([0, 1, 2]).default(2),
  lower: z.literal([0, 1, 2]).default(2),
  dumbbells: z.boolean(),
  unit: z.enum(units),
  goal: weight.nullable(),
  days: z
    .array(z.int().min(0).max(6))
    .min(1)
    .max(6)
    .refine((a) => new Set(a).size === a.length),
  anchor: day,
  weeks: z.literal(programLengths).optional(),
  started: day.optional(),
  easier: z.array(move).max(Object.keys(moves).length).optional(),
})
// Only persist non-measurement setup controls. A draft can have an unfinished week.
export const setupChoices = profile
  .pick({
    build: true,
    playerName: true,
    priority: true,
    returning: true,
    style: true,
    level: true,
    minutes: true,
    standing: true,
    gentle: true,
    upper: true,
    lower: true,
    dumbbells: true,
    unit: true,
    weeks: true,
  })
  .extend({
    days: z
      .array(z.int().min(0).max(6))
      .max(7)
      .refine((days) => new Set(days).size === days.length),
  })
const adjustment = z.int().min(-2).max(2)
const workout = enumKeys(workouts)
const plan = z.object({
  id: workout,
  work: z.int().min(10).max(50),
  rounds: z.int().min(1).max(4),
  exercises: z.array(move).length(5),
  level: z.enum(levels),
  build: enumKeys(builds),
})
const active = z
  .object({
    plan,
    index: z.int().nonnegative(),
    left: z.int().min(0).max(240),
    elapsed: z.int().min(0).max(86400),
    workSeconds: z.int().min(0).max(1000).optional(),
    prepare: z.int().min(0).max(5).optional(),
    lighter: z.boolean().optional(),
    swaps: z.array(move).max(5).optional(),
    feedback: z.boolean(),
    // Older backups did not store the date of the transition to feedback.
    finishedOn: day.optional(),
    endedEarly: z.boolean(),
  })
  .refine((s) => s.index < s.plan.rounds * 10 + 4)
const meal = z.object({
  id: z.string().min(1).max(80),
  day,
  type: z.enum(meals),
  name: z.string().trim().min(1).max(80),
  kcal: z.int().min(0).max(30000),
  protein: z.number().min(0).max(2000),
})
const performance = z.object({
  move,
  held: z.int().min(1).max(999).optional(),
  reps: z.int().positive().max(999).optional(),
  load: z.number().positive().max(999).optional(),
  unit: z.enum(units),
})
const practice = performance.extend({ day })
const entry = z.object({
  day,
  plan,
  rating: enumKeys(ratings),
  seconds: z.int().min(0).max(86400),
  note: z.string().max(500),
  complete: z.boolean(),
  adjustment,
  workSeconds: z.int().nonnegative().max(1000).optional(),
  difficult: move.optional(),
  lighter: z.boolean().optional(),
  swapped: z.boolean().optional(),
  sets: z.array(performance).max(5).optional(),
})
export const schema = z
  .object({
    version: z.literal(1),
    skippedIntro: z.literal(true).optional(),
    profile,
    adjustment,
    hold: z.boolean(),
    weights: z.record(day, weight),
    water: z.record(day, z.int().min(0).max(50000)),
    walkingGoal: z.int().min(0).max(1000).optional(),
    restDays: z.record(day, z.literal(true)).optional(),
    walks: z.record(day, z.int().min(0).max(1440)).optional(),
    meals: z.array(meal),
    history: z.array(entry),
    // Practice is separate from timed sessions and never awards workout credit.
    practice: z.array(practice).optional(),
    bar: z.boolean().optional(),
    outfit: z.enum(['E', 'D', 'C', 'B', 'A', 'S']).optional(),
    saved: z.array(workout),
    active: active.nullable(),
    read: z.string().max(100),
  })
  .transform((data) => {
    // Early v1 builds could credit a zero-second manual preview. Preserve the notes.
    for (const log of data.history) if (log.seconds === 0) log.complete = false
    if (data.history.length && data.history.every((log) => !log.complete) && data.adjustment > 0)
      data.adjustment = 0
    return data
  })
export type PerformanceEntry = z.infer<typeof performance>
export type Practice = z.infer<typeof practice>
export type Profile = z.infer<typeof profile>
export type Plan = z.infer<typeof plan>
export type Active = z.infer<typeof active>
export type Log = z.infer<typeof entry>
export type Meal = z.infer<typeof meal>
export type Data = z.infer<typeof schema>
export type Update = (patch: Partial<Data>) => void
export function fresh(today = localDay()): Data {
  return {
    version: 1,
    profile: {
      configured: false,
      build: 'athletic',
      style: 0,
      level: 'Beginner',
      minutes: suggestedMinutes.Beginner,
      standing: false,
      dumbbells: false,
      unit: 'kg',
      goal: null,
      gentle: false,
      upper: 2,
      lower: 2,
      days: [0, 2, 4].map((n) => (weekday(today) + n) % 7),
      anchor: today,
    },
    adjustment: 0,
    hold: false,
    weights: {},
    water: {},
    meals: [],
    history: [],
    saved: [],
    active: null,
    read: '',
  }
}
export function readData(): { data: Data; error: boolean } {
  try {
    const raw = localStorage.getItem(storageKey)
    return { data: raw ? schema.parse(JSON.parse(raw)) : fresh(), error: false }
  } catch {
    return { data: fresh(), error: true }
  }
}
export function saveData(data: Data): boolean {
  try {
    const encoded = JSON.stringify(data)
    if (localStorage.getItem(storageKey) !== encoded) localStorage.setItem(storageKey, encoded)
    return true
  } catch {
    return false
  }
}
export function kg(value: number, unit: Unit) {
  return unit === 'kg' ? value : value / 2.2046226218
}
export function formatWeight(value: number, unit: Unit) {
  return Number((unit === 'kg' ? value : value * 2.2046226218).toFixed(1))
}
export function latestWeight(weights: Data['weights'], day: string) {
  const date = Object.keys(weights)
    .filter((k) => k <= day)
    .sort()
    .at(-1)
  return date ? { day: date, value: weights[date] } : null
}
export const weighted = (move: Move) => ['press', 'goblet', 'deadlift', 'row', 'curl'].includes(move)
export const isHold = (move: Move) => ['brace', 'plank', 'kneel', 'hang'].includes(move)
export const movementLimits = (p: Profile) =>
  [
    p.standing && 'Standing only',
    p.gentle && 'No squats or lunges',
    !p.standing && p.upper < 2 && ['Wall push-ups', 'Knee push-ups'][p.upper],
    !p.gentle && p.lower < 2 && ['Chair stands', 'Squats'][p.lower],
  ]
    .filter(Boolean)
    .join(' · ')
export const equipment = (list: Move[]) =>
  [
    list.some(weighted) ? 'Light dumbbells' : 'Bodyweight',
    list.some((key) => ['hang', 'negative', 'pullup'].includes(key)) && 'fixed pull-up bar',
    list.includes('negative') && 'stable platform',
    list.includes('sit') && 'sturdy chair',
    list.some((key) => ['wall', 'brace', 'slide', 'sit'].includes(key)) && 'wall',
    list.some((key) => ['calf', 'balance', 'lift', 'kick'].includes(key)) && 'stable support',
    list.some((key) =>
      ['knee', 'push', 'press', 'bridge', 'bug', 'dog', 'plank', 'kneel', 'diamond'].includes(key),
    ) && 'floor space',
  ]
    .filter(Boolean)
    .join(' · ')
