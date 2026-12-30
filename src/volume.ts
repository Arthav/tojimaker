import { moves, type Move, type Workout } from './catalog'
import { shift, weekday } from './dates'
import { planForDay, scheduledFor } from './engine'
import { eligible } from './experience'
import { analytics, movement, type Analytics } from './analytics'
import { intervalTime, kg, perSide, weighted, type Data, type Log, type PerformanceEntry } from './model'
import { targetText } from './strength'

export const periods = ['Today', 'This week', 'This month', 'All time'] as const
export type Period = (typeof periods)[number]
export function startOf(period: Period, today: string) {
  switch (period) {
    case 'Today':
      return today
    case 'This week':
      return shift(today, -weekday(today))
    case 'This month':
      return today.slice(0, 8) + '01'
    case 'All time':
      return ''
  }
}

export function blankTotals() {
  return { workouts: 0, seconds: 0, sets: 0, reps: 0, kg: 0, held: 0, timed: 0, walk: 0 }
}
export type Totals = ReturnType<typeof blankTotals>
export type Reading = Pick<
  PerformanceEntry,
  'move' | 'reps' | 'load' | 'held' | 'timed' | 'unit' | 'set'
>
export type Visit = {
  day: string
  source: 'Workout' | 'Partial' | 'Practice' | 'Challenge'
  entries: Reading[]
  totals: Totals
}

// Reps are individual movements. A pair of dumbbells adds load, not extra reps.
export function measured(entries: Reading[]) {
  const total = blankTotals()
  for (const e of entries) {
    const reps = (e.reps ?? 0) * (perSide(e.move) ? 2 : 1)
    total.reps += reps
    if (e.load && reps)
      total.kg += kg(e.load, e.unit) * reps * (weighted(e.move) && e.move !== 'goblet' ? 2 : 1)
    total.held += e.held ?? 0
    total.timed += e.timed ?? 0
    if (e.set || e.reps || e.held) total.sets++
  }
  return total
}

function workoutReadings(log: Log, complete: boolean) {
  const entries: Reading[] = []
  const used = new Set<string>()
  for (const e of log.sets ?? []) {
    if (!e.reps && !e.held && !e.timed) continue
    // One actual set per position. Timed feedback is one sample, never
    // multiplied by the number of rounds.
    const key = log.plan.targets ? e.slot + '-' + e.set : e.move
    if (used.has(key)) continue
    used.add(key)
    entries.push(e)
  }
  if (log.plan.targets) return entries
  if (log.intervals?.length) {
    for (const span of log.intervals) entries.push({ move: span.move, timed: span.seconds, unit: 'kg' })
  } else if (complete && !log.swapped) {
    // Old completed circuits prove every main timer ran. A partial or
    // swapped circuit without a breakdown cannot be attributed to a move.
    for (const move of log.plan.exercises)
      for (let i = 0; i < log.plan.rounds; i++)
        entries.push({
          move,
          timed: intervalTime(log.plan, log.plan.exercises.indexOf(move)),
          unit: 'kg',
        })
  }
  return entries
}

export function trainingVolume(
  data: Data,
  today: string,
  from = '',
  until = today,
  engine: Analytics | null = analytics,
) {
  const totals = blankTotals()
  const byMove = new Map<Move, Visit[]>()
  let count = 0
  const sources: Omit<Visit, 'totals'>[] = []
  const within = (day: string) => day >= from && day <= until && day <= today
  function visit(move: Move, item: Visit) {
    for (const k of ['reps', 'sets', 'held', 'timed', 'kg'] as const) totals[k] += item.totals[k]
    const visits = byMove.get(move) ?? []
    visits.push(item)
    byMove.set(move, visits)
  }
  function add(day: string, source: Visit['source'], entries: Reading[]) {
    if (engine) {
      sources.push({ day, source, entries })
      count += entries.length
      return
    }
    const groups = new Map<Move, Reading[]>()
    for (const entry of entries) {
      const group = groups.get(entry.move) ?? []
      group.push(entry)
      groups.set(entry.move, group)
    }
    for (const [move, list] of groups) {
      visit(move, { day, source, entries: list, totals: measured(list) })
    }
  }
  for (const log of data.history) {
    if (!within(log.day)) continue
    const complete = eligible(log, today)
    if (complete) totals.workouts++
    totals.seconds += log.seconds
    add(log.day, complete ? 'Workout' : 'Partial', workoutReadings(log, complete))
    if (!log.plan.targets && !log.intervals?.length && (!complete || log.swapped))
      totals.timed += log.workSeconds ?? 0
  }
  for (const e of data.practice ?? []) {
    if (!within(e.day) || e.assessment || (!e.held && !e.reps)) continue
    add(e.day, e.challenge ? 'Challenge' : 'Practice', [e])
  }
  if (engine && count) {
    let result: Float64Array
    try {
      result = engine('volume', {
        length: count * 7,
        write(input) {
          let i = 0
          for (let source = 0; source < sources.length; source++) {
            for (const entry of sources[source].entries) {
              const { id, volumeFlags } = movement[entry.move]
              input[i++] = source
              input[i++] = id
              input[i++] = entry.reps ?? 0
              input[i++] = entry.held ?? 0
              input[i++] = entry.timed ?? 0
              input[i++] = entry.load ?? 0
              input[i++] = volumeFlags | (entry.unit === 'lb' ? 2 : 0) | (entry.set ? 4 : 0)
            }
          }
        },
      })
    } catch (error) {
      if (!(error instanceof WebAssembly.RuntimeError || error instanceof RangeError)) throw error
      return trainingVolume(data, today, from, until, null)
    }
    const groups: Visit[] = []
    let row = 0
    for (const { day, source, entries } of sources) {
      for (const entry of entries) {
        const group = result[row++]
        if (!groups[group]) {
          const offset = count + group * 5
          const part = blankTotals()
          part.sets = result[offset]
          part.reps = result[offset + 1]
          part.held = result[offset + 2]
          part.timed = result[offset + 3]
          part.kg = result[offset + 4]
          groups[group] = { day, source, entries: [], totals: part }
          visit(entry.move, groups[group])
        }
        groups[group].entries.push(entry)
      }
    }
  }
  for (const [day, minutes] of Object.entries(data.walks ?? {}))
    if (within(day)) totals.walk += minutes * 60
  for (const visits of byMove.values()) visits.sort((a, b) => b.day.localeCompare(a.day))
  const activities = [...byMove.keys()].sort(
    (a, b) =>
      byMove.get(b)![0].day.localeCompare(byMove.get(a)![0].day) ||
      moves[a][0].localeCompare(moves[b][0]),
  )
  return { totals, byMove, activities }
}

export function weeklyChange(data: Data, today: string, move?: Move) {
  const start = shift(today, -weekday(today))
  function week(day: string) {
    const { totals, byMove } = trainingVolume(data, today, day, shift(day, weekday(today)))
    return move ? measured((byMove.get(move) ?? []).flatMap((v) => v.entries)) : totals
  }
  const now = week(start),
    last = week(shift(start, -7))
  return { now, last }
}

// Only report a scheduled dose. A different variation can take over after a
// retake, a change of equipment or a successful level challenge.
export function scheduledDose(data: Data, today: string, move: Move) {
  if (data.hold) return
  const seen = new Set<Workout>()
  const start = data.history.some((l) => l.day === today && l.complete) ? 1 : 0
  for (let i = start; i <= 28; i++) {
    const day = shift(today, i)
    const id = scheduledFor(data, day)
    if (
      seen.has(id) ||
      data.restDays?.[day] ||
      (id === 'flow' && !data.profile.days.includes(weekday(day)))
    )
      continue
    seen.add(id)
    const plan = planForDay(data, id, day)
    const slot = plan.exercises.indexOf(move)
    if (slot < 0) continue
    const t = plan.targets?.[slot]
    return { day, text: t ? targetText(move, t) : plan.rounds + ' × ' + intervalTime(plan, slot) + 's' }
  }
}
