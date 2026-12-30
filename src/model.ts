import { preparations, stretches, cooldownStages, setOrder } from './routine'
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
const performance = z.object({
  move,
  // Only set-based workouts have a slot and an ordinal. Older entries are examples.
  slot: z.int().min(0).max(4).optional(),
  set: z.int().min(1).max(3).optional(),
  timed: z.int().positive().max(60).optional(),
  plannedSeconds: z.int().min(10).max(45).optional(),
  extraSeconds: z.int().min(1).max(35).optional(),
  held: z.int().min(1).max(999).optional(),
  reps: z.int().positive().max(999).optional(),
  load: z.number().positive().max(999).optional(),
  unit: z.enum(units),
})
const target = z
  .object({
    sets: z.int().min(1).max(3),
    reps: z.int().min(1).max(20).optional(),
    seconds: z.int().min(10).max(45).optional(),
    unit: z.enum(units),
    load: z.number().positive().max(999).optional(),
    reason: z.enum(['start', 'add', 'repeat', 'ease', 'load', 'return']),
  })
  .refine((t) => !!t.reps !== !!t.seconds)
export type Target = z.infer<typeof target>
const plan = z
  .object({
    id: workout,
    // Absence preserves the exact timing of a saved v1 circuit, even for the same workout ID.
    targets: z.array(target).min(3).max(5).optional(),
    // Persist the format and guidance so a resumed workout keeps the same cursor.
    layout: z
      .object({
        format: z.enum(['circuit', 'straight', 'mobility']),
        minutes: z.literal(lengths),
        warmup: z.array(z.enum(preparations)).length(3),
        cooldown: z.array(z.enum(stretches)).length(3),
      })
      .optional(),
    work: z.int().min(10).max(50),
    // Optional per-movement times keep a minute per cardio station.
    durations: z.array(z.int().min(15).max(45)).length(5).optional(),
    rounds: z.int().min(1).max(4),
    exercises: z.array(move).min(3).max(5),
    level: z.enum(levels),
    build: enumKeys(builds),
  })
  .refine((p) => {
    if (p.targets && p.targets.length !== p.exercises.length) return false
    if (p.durations && (p.targets || !['rush', 'tempo'].includes(p.id))) return false
    const circuit = p.layout?.format === 'circuit' && !!p.targets
    const shortCircuit =
      circuit && p.layout?.minutes === 15 && (p.rounds === 2 || p.exercises.length === 3)
    if (p.exercises.length !== (shortCircuit ? 3 : 5)) return false
    if (!p.layout) return true
    if (p.layout.format === 'straight' && !p.targets) return false
    if ((p.layout.format === 'mobility') !== (p.id === 'flow')) return false
    if (!!p.targets === ['rush', 'tempo', 'flow'].includes(p.id)) return false
    if (!p.targets && p.layout.minutes !== 10 + p.rounds * p.exercises.length) return false
    if (p.layout.format === 'mobility' && p.rounds !== 1) return false
    if (circuit && p.layout.minutes === 15 && p.rounds > 2) return false
    // An exercise can finish early. Every round must still have work to do.
    if (circuit && Math.max(...p.targets!.map((t) => t.sets)) !== p.rounds) return false
    return new Set(p.layout.cooldown).size === 3 && new Set(p.layout.warmup).size === 3
  })
  .refine(
    (p) =>
      !p.targets ||
      p.targets.every(
        (t, i) => !!t.seconds === isTimed(p.exercises[i]) && (!t.load || weighted(p.exercises[i])),
      ),
  )
// Actual main intervals, including interrupted and swapped movements. Older
// journals have only a total work clock, so the breakdown remains optional.
const intervals = z
  .array(z.object({ index: z.int().nonnegative(), move, seconds: z.int().positive().max(60) }))
  .optional()
const active = z
  .object({
    plan,
    entries: z.array(performance).max(15).optional(),
    intervals,
    extraSeconds: z.int().min(1).max(35).optional(),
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
  .refine((s) => {
    const n = s.plan.targets ? setCount(s.plan) * 2 - 1 : s.plan.rounds * s.plan.exercises.length * 2
    const finish = cooldownStages(s.plan)
    const index = s.index - 3 - n
    return index < 0 || (index < finish.length && s.left <= finish[index].seconds)
  })
  .refine((s) => {
    if (!s.plan.targets) {
      if (s.entries?.length) return false
      if (!s.extraSeconds) return true
      const station = (s.index - 3) / 2
      const slot = station % s.plan.exercises.length
      const seconds = (s.plan.durations?.[slot] ?? s.plan.work) + s.extraSeconds
      return (
        !!s.intervals &&
        ['rush', 'tempo'].includes(s.plan.id) &&
        Number.isInteger(station) &&
        station >= 0 &&
        station < s.plan.rounds * s.plan.exercises.length &&
        seconds <= 45 &&
        s.left <= seconds
      )
    }
    // A paused backup may contain gaps, but cannot pre-log later sets or log a set twice.
    const slots = setOrder(s.plan.targets, s.plan.layout?.format)
    let last = -1
    for (const e of s.entries ?? []) {
      const index = slots.findIndex(({ slot, set }) => e.slot === slot && e.set === set)
      if (index <= last || index * 2 + 3 >= s.index) return false
      last = index
    }
    const current = slots[(s.index - 3) / 2]
    const limit = (current && s.plan.targets[current.slot]?.seconds) || 0
    const extended = limit + (s.extraSeconds ?? 0)
    if (s.extraSeconds && (!limit || extended > 45)) return false
    if (current && s.left > extended) return false
    return (s.workSeconds ?? 0) <= 45 * Math.max(0, Math.floor((s.index - 3) / 2) + 1)
  })
const meal = z.object({
  id: z.string().min(1).max(80),
  day,
  type: z.enum(meals),
  name: z.string().trim().min(1).max(80),
  kcal: z.int().min(0).max(30000),
  protein: z.number().min(0).max(2000),
})
const practice = performance.extend({
  day,
  challenge: z.literal(true).optional(),
  // Only actual reps/held are training evidence. An estimate is for planning.
  promotion: z
    .object({
      capacity: z.int().positive().max(999),
      effort: z.enum(['limit', 'comfortable', 'more']),
      workouts: z.int().nonnegative(),
    })
    .optional(),
  // The journal grows newest-first. A retake starts a fresh training baseline
  // even when a previous workout was logged earlier on the same day.
  assessment: z
    .object({
      workouts: z.int().nonnegative(),
      comfortable: z.boolean(),
      // Keep reported capacity separate from the trial that was actually performed.
      capacity: z.int().positive().max(999).optional(),
    })
    .optional(),
})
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
  // A one-session effort rating is independent of permanent replacements.
  hardMoves: z.array(move).min(1).max(5).optional(),
  lighter: z.boolean().optional(),
  swapped: z.boolean().optional(),
  sets: z.array(performance).max(15).optional(),
  intervals,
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
    // A missed challenge needs another training day before it is offered again.
    retryAfter: z.partialRecord(move, day).optional(),
    bar: z.boolean().optional(),
    outfit: z.enum(['E', 'D', 'C', 'B', 'A', 'S']).optional(),
    saved: z.array(workout),
    active: active.nullable(),
    read: z.string().max(100),
  })
  .transform((data) => {
    // Early v1 builds could credit a zero-second manual preview. Preserve the notes.
    for (const log of data.history) {
      if (
        log.plan.targets
          ? log.rating === 'pain' || !hasSetEvidence(log.plan, log.sets, log.swapped)
          : log.seconds === 0
      )
        log.complete = false
    }
    if (data.history.length && data.history.every((log) => !log.complete) && data.adjustment > 0)
      data.adjustment = 0
    return data
  })
export type PerformanceEntry = z.infer<typeof performance>
export type Practice = z.infer<typeof practice>
export type Promotion = NonNullable<Practice['promotion']>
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
// Timer updates are tied to the exact active session in the last full v1 save.
// A reset, restore or new stage cannot inherit a previous clock.
export const clockKey = storageKey + '.clock'
let persisted: Data | undefined
let anchor = ''
// React can flush an older storage event after the next one has arrived.
// Remember incoming snapshots by identity without retaining past journals.
// Local edits always create a new top-level object.
const incomingSnapshots = new WeakSet<Data>()

export function resumeClock(base: Active, saved: string | null, expected = JSON.stringify(base)) {
  if (!saved) return base
  try {
    const clock = JSON.parse(saved)
    if (clock.anchor !== expected) return base
    const { elapsed, left, prepare, workSeconds, intervals } = clock
    return active.parse({
      ...base,
      elapsed,
      left,
      ...(prepare !== undefined && { prepare }),
      ...(workSeconds !== undefined && { workSeconds }),
      ...(intervals !== undefined && { intervals }),
    })
  } catch {
    // A damaged checkpoint must never block access to the intact journal.
    return base
  }
}

export function readData(clockOnly = false): { data: Data; error: boolean } {
  try {
    if (clockOnly && persisted?.active) {
      const saved = localStorage.getItem(clockKey)
      if (saved) {
        const next = resumeClock(persisted.active, saved, anchor)
        if (next !== persisted.active) persisted = { ...persisted, active: next }
        incomingSnapshots.add(persisted)
        return { data: persisted, error: false }
      }
    }
    const raw = localStorage.getItem(storageKey)
    const parsed = raw ? JSON.parse(raw) : null
    const data = raw ? schema.parse(parsed) : fresh()
    anchor = data.active ? JSON.stringify(parsed.active) : ''
    if (data.active) data.active = resumeClock(data.active, localStorage.getItem(clockKey), anchor)
    persisted = raw ? data : undefined
    if (persisted) incomingSnapshots.add(persisted)
    return { data, error: false }
  } catch {
    persisted = undefined
    return { data: fresh(), error: true }
  }
}

function timerOnly(before: Data, after: Data) {
  const a = before.active,
    b = after.active
  return (
    a &&
    b &&
    a.plan === b.plan &&
    a.index === b.index &&
    !b.feedback &&
    a.entries === b.entries &&
    a.extraSeconds === b.extraSeconds &&
    (b.elapsed > a.elapsed || (b.prepare ?? 0) < (a.prepare ?? 0)) &&
    (Object.keys({ ...before, ...after }) as (keyof Data)[]).every(
      (key) => key === 'active' || before[key] === after[key],
    )
  )
}

export function saveData(data: Data): boolean {
  try {
    // Storage events already represent durable state. Do not echo them to other tabs.
    if (persisted === data || incomingSnapshots.has(data)) return true
    if (persisted && data.active && timerOnly(persisted, data)) {
      const { elapsed, left, prepare, workSeconds, intervals } = data.active
      try {
        localStorage.setItem(
          clockKey,
          JSON.stringify({ anchor, elapsed, left, prepare, workSeconds, intervals }),
        )
        persisted = data
        return true
      } catch {
        // A near-full store may still fit an in-place replacement of the v1 value.
      }
    }
    const encoded = JSON.stringify(data)
    if (localStorage.getItem(storageKey) !== encoded) localStorage.setItem(storageKey, encoded)
    localStorage.removeItem(clockKey)
    anchor = data.active ? JSON.stringify(data.active) : ''
    persisted = data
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
export const setCount = (plan: Plan) => plan.targets?.reduce((n, t) => n + t.sets, 0) ?? 0

export const intervalTime = (plan: Plan, slot: number) => plan.durations?.[slot] ?? plan.work
export function fullIntervals(
  session: Pick<Log, 'plan' | 'workSeconds' | 'intervals'>,
  elapsed: number,
) {
  const { plan, intervals, workSeconds } = session
  const required = plan.exercises.reduce((n, _, i) => n + intervalTime(plan, i), 0) * plan.rounds
  if (elapsed < required || (workSeconds ?? elapsed) < required) return false
  if (!intervals) return true
  // Swaps can split one interval between two movements. Extra work on one
  // station must never replace missing work on a different station.
  const spent = new Map<number, number>()
  for (const span of intervals) spent.set(span.index, (spent.get(span.index) ?? 0) + span.seconds)
  for (let i = 0; i < plan.rounds * plan.exercises.length; i++) {
    if ((spent.get(3 + i * 2) ?? 0) < intervalTime(plan, i % plan.exercises.length)) return false
  }
  return true
}

// Count each scheduled set exactly once. Reps can never be inferred from elapsed time.
export function hasSetEvidence(plan: Plan, entries: PerformanceEntry[] = [], swapped = false) {
  if (!plan.targets || entries.length !== setCount(plan)) return false
  const targets = plan.targets
  return setOrder(targets, plan.layout?.format).every(({ slot, set }, i) => {
    const t = targets[slot]
    const e = entries[i]
    if (e.slot !== slot || e.set !== set) return false
    // A mid-exercise swap can change the prescription for the remaining sets only.
    const earlier = swapped && set < t.sets
    if (!earlier && e.move !== plan.exercises[slot]) return false
    if (isTimed(e.move)) {
      const duration = isHold(e.move) ? e.held : e.timed
      if (!duration || e.reps || e.load || (e.held && e.timed)) return false
      // A player can swap back to the same move at a different duration. Older
      // journals only recorded the final target and the actual completed time.
      const extra = e.extraSeconds ?? 0
      if (extra && (!e.plannedSeconds || duration > 45)) return false
      if (e.plannedSeconds !== undefined && e.plannedSeconds + extra !== duration) return false
      if (!earlier || (!e.plannedSeconds && e.move === plan.exercises[slot])) {
        if (duration - extra !== t.seconds) return false
      }
    } else if (!e.reps || e.timed || e.held || (weighted(e.move) ? !e.load : !!e.load)) return false
    return true
  })
}
export const isTimed = (move: Move) =>
  isHold(move) ||
  move.endsWith('Stretch') ||
  ['march', 'taps', 'stride', 'skate', 'box', 'balance', 'roll', 'warm', 'prep', 'cool'].includes(move)
export const perSide = (move: Move) =>
  ['kick', 'lift', 'split', 'reach', 'crunch', 'bug', 'dog'].includes(move)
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
    list.some((key) => ['wall', 'brace', 'slide', 'sit', 'calfStretch', 'quadStretch'].includes(key)) &&
      'wall',
    list.some((key) => ['calf', 'balance', 'lift', 'kick'].includes(key)) && 'stable support',
    list.some((key) =>
      [
        'knee',
        'push',
        'press',
        'bridge',
        'bug',
        'dog',
        'plank',
        'kneel',
        'diamond',
        'hipStretch',
      ].includes(key),
    ) && 'floor space',
  ]
    .filter(Boolean)
    .join(' · ')
